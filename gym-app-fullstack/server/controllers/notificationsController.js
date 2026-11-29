const pool = require("../db");

/* ── Get my notifications ──
   Lists the waitlist promotions of the logged-in user, newest first.
   The user comes from the token, so nobody can read someone else's notifications. */
async function getMyNotifications(req, res) {
  try {
    const result = await pool.query(
      `SELECT p.id, p.promoted_at, p.seen,
              c.id AS class_id, c.title, c.date, c.start_time
       FROM promotions p
       JOIN classes c ON c.id = p.class_id
       WHERE p.user_id = $1
       ORDER BY p.promoted_at DESC
       LIMIT 20`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error("getMyNotifications error:", err.message);
    res.status(500).json({ error: "Server error" });
  }
}

/* ── Mark all my notifications as read ── */
async function markNotificationsRead(req, res) {
  try {
    await pool.query(
      "UPDATE promotions SET seen = true WHERE user_id = $1 AND seen = false",
      [req.user.id]
    );
    res.json({ message: "Notifications marked as read" });
  } catch (err) {
    console.error("markNotificationsRead error:", err.message);
    res.status(500).json({ error: "Server error" });
  }
}

module.exports = { getMyNotifications, markNotificationsRead };