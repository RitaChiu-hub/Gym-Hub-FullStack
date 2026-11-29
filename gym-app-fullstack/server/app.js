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
app.use(cors({ origin: "http://localhost:5173" }));
app.use(express.json());

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/classes", classRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/users", userRoutes);
app.use("/api/notifications", notificationRoutes);

module.exports = app;