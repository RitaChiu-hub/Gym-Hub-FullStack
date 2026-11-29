const express = require("express");
const router  = express.Router();
const { verifyToken } = require("../middleware/auth");
const {
  getMyNotifications,
  markNotificationsRead,
} = require("../controllers/notificationsController");

router.get("/", verifyToken, getMyNotifications);
router.put("/read", verifyToken, markNotificationsRead);

module.exports = router;