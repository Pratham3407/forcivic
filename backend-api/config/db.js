const mongoose = require("mongoose");

const connectDB = async () => {
  const mongoURI = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/forcivic";

  try {
    console.log(`Connecting to MongoDB at: ${mongoURI}...`);
    await mongoose.connect(mongoURI, {
      serverSelectionTimeoutMS: 3000,
    });
    console.log("MongoDB Connected successfully!");
  } catch (err) {
    console.warn(`Local MongoDB connection failed (${err.message}).`);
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
