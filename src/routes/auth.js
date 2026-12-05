const { sendEmail } = require('../utils/mailer');
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { nanoid } = require("nanoid");
const crypto = require("crypto");
const db = require("../db");
const { requireAuth, JWT_SECRET } = require("../middleware/auth");
const { validateWebhookUrl } = require("../utils/webhookDispatcher");

const router = express.Router();

function makeApiKey() {
  return "olpay_live_" + nanoid(32);
}

router.post("/register", async (req, res) => {
  const { business_name, email, password } = req.body || {};
  if (!business_name || !email || !password) {
    return res.status(400).json({ error: "validation", message: "business_name, email, password আবশ্যক।" });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: "validation", message: "পাসওয়ার্ড কমপক্ষে ৬ ক্যারেক্টার হতে হবে।" });
  }
  const [existing_rows] = await db.query("SELECT id FROM users WHERE email = ?", [email.toLowerCase()]);
  const existing = existing_rows[0];
  if (existing) {
    return res.status(409).json({ error: "email_taken", message: "এই ইমেইল দিয়ে অ্যাকাউন্ট আগে থেকেই আছে।" });
  }
  const id = nanoid();
  const password_hash = bcrypt.hashSync(password, 10);
  const api_key = makeApiKey();
  await db.query(`INSERT INTO users (id, business_name, email, password_hash, api_key) VALUES (?, ?, ?, ?, ?)`, [id, business_name, email.toLowerCase(), password_hash, api_key]);

  const token = jwt.sign({ uid: id }, JWT_SECRET, { expiresIn: "7d" });
  res.status(201).json({
    token,
    user: { id, business_name, email: email.toLowerCase(), api_key, webhook_url: null },
  });
});

router.post("/login", async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) {
    return res.status(400).json({ error: "validation", message: "email ও password আবশ্যক।" });
  }
  const [user_rows] = await db.query("SELECT * FROM users WHERE email = ?", [email.toLowerCase()]);
  const user = user_rows[0];
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: "invalid_credentials", message: "ইমেইল বা পাসওয়ার্ড ভুল।" });
  }
  const token = jwt.sign({ uid: user.id }, JWT_SECRET, { expiresIn: "7d" });
  res.json({
    token,
    user: {
      id: user.id,
      business_name: user.business_name,
      email: user.email,
      api_key: user.api_key,
      webhook_url: user.webhook_url,
    },
  });
});

router.get("/me", requireAuth, async (req, res) => {
  res.json({ user: req.user });
});

router.post("/webhook-url", requireAuth, async (req, res) => {
  const webhookUrl = String(req.body?.webhook_url || "").trim();
  const validation = await validateWebhookUrl(webhookUrl);
  if (!validation.ok) {
    return res.status(400).json({ error: "invalid_webhook_url", message: validation.reason });
  }
  await db.query("UPDATE users SET webhook_url = ? WHERE id = ?", [validation.url, req.user.id]);
  res.json({ ok: true, webhook_url: validation.url });
});

router.post("/rotate-api-key", requireAuth, async (req, res) => {
  const newKey = makeApiKey();
  await db.query("UPDATE users SET api_key = ? WHERE id = ?", [newKey, req.user.id]);
  res.json({ ok: true, api_key: newKey });
});

// ─── UPDATE PROFILE ────────────────────────────────────────────────────────
router.patch("/me", requireAuth, async (req, res) => {
  const { business_name } = req.body || {};
  if (!business_name || !business_name.trim()) {
    return res.status(400).json({ error: "validation", message: "Business name আবশ্যক।" });
  }
  await db.query("UPDATE users SET business_name = ? WHERE id = ?", [business_name.trim(), req.user.id]);
  const [updatedUser_rows] = await db.query("SELECT id, business_name, email, api_key, webhook_url FROM users WHERE id = ?", [req.user.id]);
  const updatedUser = updatedUser_rows[0];
  res.json({ message: "প্রোফাইল আপডেট হয়েছে।", user: updatedUser });
});

// ─── CHANGE PASSWORD ───────────────────────────────────────────────────────
router.post("/change-password", requireAuth, async (req, res) => {
  const { current_password, new_password } = req.body || {};
  if (!current_password || !new_password) {
    return res.status(400).json({ error: "validation", message: "বর্তমান এবং নতুন পাসওয়ার্ড দিন।" });
  }
  if (new_password.length < 6) {
    return res.status(400).json({ error: "validation", message: "নতুন পাসওয়ার্ড অন্তত ৬ ক্যারেক্টার হতে হবে।" });
  }
  const [user_rows] = await db.query("SELECT password_hash FROM users WHERE id = ?", [req.user.id]);
  const user = user_rows[0];
  if (!bcrypt.compareSync(current_password, user.password_hash)) {
    return res.status(401).json({ error: "invalid", message: "বর্তমান পাসওয়ার্ড ভুল।" });
  }
  await db.query("UPDATE users SET password_hash = ? WHERE id = ?", [bcrypt.hashSync(new_password, 10), req.user.id]);
  res.json({ message: "পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে।" });
});

// --- Forgot Password ---
router.post("/forgot-password", async (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  if (!email) return res.status(400).json({ error: "validation", message: "ইমেইল আবশ্যক।" });

  const [rows] = await db.query("SELECT id FROM users WHERE email = ?", [email]);
  if (rows.length === 0) {
    // Return success anyway for security (don't leak user existence)
    return res.json({ ok: true, message: "যদি অ্যাকাউন্ট থাকে, রিসেট লিংক পাঠানো হবে।" });
  }

  const resetToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(resetToken).digest("hex");
  await db.query(`
    INSERT INTO password_resets (email, token, token_hash, expires_at, used_at)
    VALUES (?, NULL, ?, DATE_ADD(NOW(), INTERVAL 30 MINUTE), NULL)
    ON DUPLICATE KEY UPDATE
      token = NULL,
      token_hash = VALUES(token_hash),
      expires_at = DATE_ADD(NOW(), INTERVAL 30 MINUTE),
      used_at = NULL,
      created_at = CURRENT_TIMESTAMP
  `, [email, tokenHash]);

  const baseUrl = process.env.PUBLIC_BASE_URL || `${req.protocol}://${req.get("host")}`;
  const resetLink = `${baseUrl.replace(/\/$/, "")}/reset-password.html?token=${encodeURIComponent(resetToken)}`;
  await sendEmail(email, "Password Reset - OLPAY", `
    <h3>Password Reset</h3>
    <p>You requested a password reset. Click the link below to reset it:</p>
    <a href="${resetLink}">${resetLink}</a>
    <p>If you didn't request this, please ignore this email.</p>
  `);
  
  res.json({ ok: true, message: "যদি অ্যাকাউন্ট থাকে, রিসেট লিংক পাঠানো হবে।" });
});

router.post("/reset-password", async (req, res) => {
  const token = String(req.body?.token || "").trim();
  const newPassword = String(req.body?.new_password || "");
  if (!token || !newPassword) {
    return res.status(400).json({ error: "validation", message: "রিসেট টোকেন ও নতুন পাসওয়ার্ড আবশ্যক।" });
  }
  if (newPassword.length < 8) {
    return res.status(400).json({ error: "validation", message: "নতুন পাসওয়ার্ড কমপক্ষে ৮ ক্যারেক্টার হতে হবে।" });
  }

  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const [resetRows] = await db.query(`
    SELECT email FROM password_resets
    WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW()
    LIMIT 1
  `, [tokenHash]);
  const reset = resetRows[0];
  if (!reset) {
    return res.status(400).json({ error: "invalid_token", message: "রিসেট লিংকটি অবৈধ বা মেয়াদোত্তীর্ণ।" });
  }

  const passwordHash = bcrypt.hashSync(newPassword, 12);
  const [updateResult] = await db.query(
    "UPDATE users SET password_hash = ? WHERE email = ?",
    [passwordHash, reset.email]
  );
  if (!updateResult.affectedRows) {
    return res.status(400).json({ error: "invalid_token", message: "অ্যাকাউন্ট পাওয়া যায়নি।" });
  }

  await db.query(
    "UPDATE password_resets SET used_at = NOW(), token_hash = NULL WHERE email = ?",
    [reset.email]
  );
  res.json({ success: true, message: "পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে।" });
});

module.exports = router;
