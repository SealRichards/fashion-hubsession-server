// config/dbConfig.js
const mongoose = require("mongoose");

const connectDB = () => {
  if (!process.env.MONGO_URL) {
    console.error("Database connection error: MONGO_URL is not set.");
    return;
  }

  mongoose
    .connect(process.env.MONGO_URL, {
      serverSelectionTimeoutMS: 10000,
    })
    .catch((err) => {
      console.error(
        "Database connection failed (will retry in 10s):",
        err?.message || err
      );
      if (
        err?.name === "MongooseServerSelectionError" ||
        String(err?.message || "").includes("tlsv1 alert internal error")
      ) {
        console.error(
          "Hint: Ensure your current IP is whitelisted in MongoDB Atlas Network Access (or 0.0.0.0/0 for dev) and that the cluster is active."
        );
      }
      setTimeout(connectDB, 10000);
    });
};

connectDB();

const connection = mongoose.connection;

connection.on("connected", () => {
  console.log("Database connected successfully");
});

connection.on("error", (err) => {
  console.log("Database connection error: ", err);
});

module.exports = mongoose;
