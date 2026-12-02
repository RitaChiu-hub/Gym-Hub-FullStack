const bcrypt = require("bcryptjs");
const jwt    = require("jsonwebtoken");
const pool   = require("../db");
const crypto = require("crypto");
const { sendMail } = require("../utils/mailer");

// Same reply whether or not the email is registered,
// so this endpoint cannot be used to discover accounts
const RESET_REQUESTED_MESSAGE = "If that email is registered, a reset link has been sent.";

// Only a SHA-256 hash of each reset token is stored, like passwords
function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

const MIN_PASSWORD_LENGTH = 8;

// Emails are stored and compared in lowercase,
// so "Alex@Gmail.com" and "alex@gmail.com" are the same account
function normalizeEmail(email) {
  return String(email).trim().toLowerCase();
}

/* ── Register ── */
async function register(req, res) {
  const { username, email, password } = req.body;

  if (!username || !email || !password ) {
    return res.status(400).json({ error: "All fields are required" });
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({ error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` });
  }
  const normalizedEmail = normalizeEmail(email);

  try {
    // Check if email already exists, if so return 409 Conflict
    const existing = await pool.query(
      "SELECT id FROM users WHERE email = $1", [normalizedEmail]
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: "This email is already registered" });
    }

    // Hash password
    const hash = await bcrypt.hash(password, 10);

    // Insert user
    const result = await pool.query(
      `INSERT INTO users (username, email, password_hash, role)
       VALUES ($1, $2, $3, $4)
       RETURNING id, username, email, role`,
      [username, normalizedEmail, hash, "member"]
    );

    res.status(201).json({ message: "Account created successfully", user: result.rows[0] });
  } catch (err) {
    console.error("Register error:", err.message);
    res.status(500).json({ error: "Server error" });
  }
}

/* ── Login ── */
async function login(req, res) {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: "Email and password are required" });
  }

   const normalizedEmail = normalizeEmail(email);

  try {
    const result = await pool.query(
      "SELECT * FROM users WHERE email = $1", [normalizedEmail]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: "Incorrect email or password" });
    }

    const user = result.rows[0];
    const match = await bcrypt.compare(password, user.password_hash);

    if (!match) {
      return res.status(401).json({ error: "Incorrect email or password" });
    }

    // Generate JWT
    const token = jwt.sign(
      { id: user.id, username: user.username, email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "7d" }
    );

        res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
        created_at: user.created_at,
      },
    });
  } catch (err) {
    console.error("Login error:", err.message);
    res.status(500).json({ error: "Server error" });
  }
}

/* ── Update Email ── */
async function updateEmail(req, res) {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: "Email is required" });
  const normalizedEmail = normalizeEmail(email);
  try {
    const existing = await pool.query(
      "SELECT id FROM users WHERE email=$1 AND id!=$2", [normalizedEmail, req.user.id]
    );
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: "This email is already registered" });
    }
    await pool.query("UPDATE users SET email=$1 WHERE id=$2", [normalizedEmail, req.user.id]);
    res.json({ message: "Email updated" });
  } catch (err) {
    console.error("updateEmail error:", err.message);
    res.status(500).json({ error: "Server error" });
  }
}

/* ── Update Password ── */
async function updatePassword(req, res) {
  const { current, next } = req.body;

  if (!current || !next) return res.status(400).json({ error: "Both fields required" });
  if (next.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({ error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` });
  }

  try {
    const result = await pool.query("SELECT password_hash FROM users WHERE id=$1", [req.user.id]);
    const match  = await bcrypt.compare(current, result.rows[0].password_hash);
    if (!match) return res.status(401).json({ error: "Current password is incorrect" });

    const hash = await bcrypt.hash(next, 10);
    await pool.query("UPDATE users SET password_hash=$1 WHERE id=$2", [hash, req.user.id]);
    res.json({ message: "Password updated" });
  } catch (err) {
    console.error("updatePassword error:", err.message);
    res.status(500).json({ error: "Server error" });
  }
}

/* ── Forgot password: email a one-time reset link ── */
async function forgotPassword(req, res) {
  const { email } = req.body;
    if (!email) {
    return res.status(400).json({ error: "Email is required" });
  }
  const normalizedEmail = normalizeEmail(email);

  try {
    const result = await pool.query("SELECT id, username FROM users WHERE email = $1", [normalizedEmail]);
    if (result.rows.length === 0) {
      return res.json({ message: RESET_REQUESTED_MESSAGE });
    }
    const user = result.rows[0];

    // Only the newest link should work: cancel any earlier unused ones
    await pool.query(
      "UPDATE password_resets SET used_at = now() WHERE user_id = $1 AND used_at IS NULL",
      [user.id]
    );

    const token = crypto.randomBytes(32).toString("hex");
    await pool.query(
      `INSERT INTO password_resets (user_id, token_hash, expires_at)
       VALUES ($1, $2, now() + interval '1 hour')`,
      [user.id, hashToken(token)]
    );

    const link = `${process.env.FRONTEND_URL || "http://localhost:5173"}/?reset=${token}`;
    await sendMail({
      to: normalizedEmail,
      subject: "Reset your IronPeak Gym password",
      text: `Hi ${user.username},\n\nOpen this link to choose a new password:\n${link}\n\nThe link expires in 1 hour and can be used once. If you did not ask for this, you can ignore this email.`,
      html: `<p>Hi ${user.username},</p>
             <p><a href="${link}">Choose a new password</a></p>
             <p>The link expires in 1 hour and can be used once. If you did not ask for this, you can ignore this email.</p>`,
    });

    res.json({ message: RESET_REQUESTED_MESSAGE });
  } catch (err) {
    console.error("forgotPassword error:", err.message);
    res.status(500).json({ error: "Server error" });
  }
}

/* ── Reset password with a valid, unused, unexpired token ── */
async function resetPassword(req, res) {
  const { token, password } = req.body;
  if (!token || !password) {
    return res.status(400).json({ error: "Token and new password are required" });
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    return res.status(400).json({ error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // FOR UPDATE: two requests with the same link cannot both use it
    const result = await client.query(
      `SELECT id, user_id FROM password_resets
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
       FOR UPDATE`,
      [hashToken(token)]
    );
    if (result.rows.length === 0) {
      await client.query("ROLLBACK");
      return res.status(400).json({ error: "This reset link is invalid or has expired" });
    }
    const reset = result.rows[0];

    const hash = await bcrypt.hash(password, 10);
    await client.query("UPDATE users SET password_hash = $1 WHERE id = $2", [hash, reset.user_id]);
    await client.query("UPDATE password_resets SET used_at = now() WHERE id = $1", [reset.id]);

    await client.query("COMMIT");
    res.json({ message: "Your password has been reset. You can now sign in." });
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("resetPassword error:", err.message);
    res.status(500).json({ error: "Server error" });
  } finally {
    client.release();
  }
}

module.exports = { register, login, updateEmail, updatePassword, forgotPassword, resetPassword };