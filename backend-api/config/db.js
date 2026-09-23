const mongoose = require("mongoose");

const connectDB = async () => {
  const configuredMongoURI = process.env.MONGODB_URI?.trim();
  const mongoURI = configuredMongoURI || "mongodb://127.0.0.1:27017/forcivic";
  let mongoTarget = "local MongoDB";
  try {
    mongoTarget = new URL(mongoURI).host || mongoTarget;
  } catch {
    // The connection error below provides the useful detail for malformed URIs.
  }

  try {
    console.log(`Connecting to MongoDB at ${mongoTarget}...`);
    await mongoose.connect(mongoURI, {
      serverSelectionTimeoutMS: 3000,
    });
    console.log("MongoDB Connected successfully!");
  } catch (err) {
    console.warn(`Local MongoDB connection failed (${err.message}).`);

    // Never hide a configured database failure behind a temporary in-memory
    // database. Opt into the fallback explicitly when it is needed.
    if (configuredMongoURI && process.env.ENABLE_MONGO_MEMORY_SERVER !== "1") {
      throw new Error(
        "Configured MongoDB is unavailable. Check MONGODB_URI, credentials, and network access.",
      );
    }

    console.log("Starting MongoMemoryServer fallback for seamless development...");

    try {
      const { MongoMemoryServer } = require("mongodb-memory-server");
      const mongod = await MongoMemoryServer.create();
      const memoryUri = mongod.getUri();
      await mongoose.connect(memoryUri);
      console.log(`MongoMemoryServer connected successfully at: ${memoryUri}`);
    } catch (memErr) {
      console.error("MongoMemoryServer error:", memErr.message);
      throw new Error(
        "MongoDB is unavailable. Start MongoDB or allow mongodb-memory-server to download its binary.",
      );
    }
  }
};

module.exports = connectDB;
