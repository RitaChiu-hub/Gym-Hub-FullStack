const express = require("express");
const cors    = require("cors");
require("dotenv").config();

const authRoutes    = require("./routes/auth");
const classRoutes   = require("./routes/classes");
const messageRoutes = require("./routes/messages");
const userRoutes    = require("./routes/users");
const notificationRoutes = require("./routes/notifications");

// The app is assembled here and started in server.js,
// so tests can import it without opening a real port.
const app = express();

// Middleware
// Which websites may call this API. In production, set CORS_ORIGIN to the
// frontend address; several addresses can be separated with commas.
const allowedOrigins = (process.env.CORS_ORIGIN || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim());

app.use(cors({ origin: allowedOrigins }));
app.use(express.json());

// Health check: lets Docker, AWS and monitoring tools see that the server is up
app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/classes", classRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/users", userRoutes);
app.use("/api/notifications", notificationRoutes);

module.exports = app;