const express = require("express");
const http = require("http");
const path = require("path");
const cors = require("cors");
const dotenv = require("dotenv");
const { Server } = require("socket.io");
const connectDB = require("./config/db");
const { errorHandler } = require("./middleware/errorMiddleware");
const { requestId } = require("./middleware/requestId");

// Load env vars from backend-api/.env first, then atlas-credentials.env as fallback
dotenv.config({ path: path.join(__dirname, ".env") });

// Fail fast when production media storage is requested but Cloudinary is not
// configured — a missing CLOUDINARY_URL must never silently degrade to local
// filesystem uploads.
require("./utils/mediaStorage").assertConfigured();
require("./utils/indiaLocations").warmUp();

const app = express();
const server = http.createServer(app);

// Socket.io for real-time status updates & alert notifications
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST", "PATCH", "DELETE"],
  },
});

app.set("socketio", io);

// Middleware
app.use(requestId);
app.use(cors());
app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ extended: true, limit: "15mb" }));

// Locally-stored media (used when CLOUDINARY_URL is not configured)
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// Routes
app.use("/api/v1/auth", require("./routes/authRoutes"));
app.use("/api/v1/issues", require("./routes/issueRoutes"));
app.use("/api/v1/users", require("./routes/userRoutes"));
app.use("/api/v1/location", require("./routes/locationRoutes"));
app.use("/api/v1/notifications", require("./routes/notificationRoutes"));
app.use("/api/v1/media", require("./routes/mediaRoutes"));
app.use("/api/v1/workers", require("./routes/workerRoutes"));
app.use("/api/v1/admins", require("./routes/adminRoutes"));
app.use("/api/v1/analytics", require("./routes/analyticsRoutes"));
app.use("/api/v1/profile", require("./routes/profileRoutes"));
app.use("/api/v1/settings", require("./routes/settingsRoutes"));
app.use("/api/v1/ai", require("./routes/aiRoutes"));

// Health check endpoint
app.get("/health", (req, res) => {
  const mongoose = require("mongoose");
  const databaseReady = mongoose.connection.readyState === 1;
  res.status(databaseReady ? 200 : 503).json({
    status: databaseReady ? "ok" : "degraded",
    database: databaseReady ? "connected" : "disconnected",
    service: "ForLok Backend API",
    timestamp: new Date(),
  });
});

// JSON 404 for unmatched routes. Any unknown path (including typo'd API routes)
// returns the standard { error: { code, message, requestId } } shape instead of
// Express's default HTML 404, which would break both clients' response parsing.
app.use((req, res) => {
  res.status(404).json({
    error: {
      code: "NOT_FOUND",
      message: "Endpoint not found",
      requestId: req.requestId || null,
    },
  });
});

// Error handling middleware
app.use(errorHandler);

// Socket.io connection handling — real-time events go to scope rooms, never the
// global namespace. Each client authenticates with its JWT and is joined to the
// rooms matching its role/scope (see utils/socketRooms.js), so a citizen hears
// their own issue/notification events and every admin hears only their scope.
io.on("connection", (socket) => {
  console.log(`[Socket.io] Client connected: ${socket.id}`);
  const { attachSocketAuth } = require("./utils/socketRooms");
  attachSocketAuth(socket, io);
  socket.on("disconnect", () => {
    console.log(`[Socket.io] Client disconnected: ${socket.id}`);
  });
});

const PORT = process.env.PORT || 5000;

// Start server & connect DB. NOTE: no seeding here — the app uses real MongoDB
// data only. `npm run seed` is the explicit, manual opt-in for demo data.
const startServer = async () => {
  await connectDB();

  // Start background jobs
  const { startSlaChecker } = require("./cron/slaChecker");
  startSlaChecker(io);

  server.listen(PORT, () => {
    console.log(`=======================================================`);
    console.log(`  ForLok REST API Server running on port ${PORT}`);
    console.log(`  Health Check: http://localhost:${PORT}/health`);
    console.log(`  API Base URL: http://localhost:${PORT}/api/v1`);
    console.log(`=======================================================`);
  });
};

startServer().catch((error) => {
  console.error(`[Startup] ${error.message}`);
  process.exitCode = 1;
});
