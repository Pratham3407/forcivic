const express = require("express");
const http = require("http");
const path = require("path");
const cors = require("cors");
const dotenv = require("dotenv");
const { Server } = require("socket.io");
const connectDB = require("./config/db");
const { errorHandler } = require("./middleware/errorMiddleware");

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
app.use(cors());
app.use(express.json());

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

// Error handling middleware
app.use(errorHandler);

// Socket.io connection handling
io.on("connection", (socket) => {
  console.log(`[Socket.io] Client connected: ${socket.id}`);
  // Clients join a per-user room so notifications can be delivered to exactly
  // the right citizen (room name: user:<userId>). The app emits its JWT here.
  socket.on("authenticate", (token) => {
    try {
      const jwt = require("jsonwebtoken");
      const { JWT_SECRET } = require("./middleware/authMiddleware");
      const decoded = jwt.verify(String(token || ""), JWT_SECRET);
      socket.join(`user:${String(decoded.id)}`);
      console.log(`[Socket.io] ${socket.id} joined room user:${decoded.id}`);
    } catch (err) {
      // ignore invalid tokens — the client just won't get push-style events
    }
  });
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
