const mongoose = require('mongoose');

/**
 * Connects the Express application to MongoDB using Mongoose.
 * Reads the connection string from process.env.MONGODB_URI.
 */
const connectDB = async () => {
  const mongoUri = process.env.MONGODB_URI;

  if (!mongoUri) {
    throw new Error('MONGODB_URI is not defined in environment variables.');
  }

  try {
    const conn = await mongoose.connect(mongoUri, {
      // Explicit database name ensures "webscraper" is used even if omitted in Atlas URI
      dbName: 'webscraper',
      serverSelectionTimeoutMS: 10000,
    });

    console.log(
      `MongoDB Connected: ${conn.connection.host} (DB: ${conn.connection.name})`
    );
    return conn;
  } catch (error) {
    console.error(`MongoDB Connection Error: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
