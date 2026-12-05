/**
 * Admin API routes — /api/admin/*
 * Only accessible with a valid admin JWT (role: "admin").
 *
 * Endpoints:
 *  POST /api/admin/login           — Admin login (username + password)
 *  GET  /api/admin/me              — Current admin info
 *  GET  /api/admin/stats           — System-wide stats
 *  GET  /api/admin/merchants       — All merchant accounts
 *  GET  /api/admin/merchant/:id    — Single merchant detail + sessions
 *  DELETE /api/admin/merchant/:id  — Delete a merchant account
 *  PATCH /api/admin/merchant/:id/suspend — Suspend/unsuspend (disable all wallets)
 *  GET  /api/admin/sessions        — All payment sessions (paginated)
 *  GET  /api/admin/setup           — First-time admin account creation (only if no admins exist)
 */
const express = require("express");
const bcrypt = require("bcryptjs");
const { nanoid } = require("nanoid");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFile } = require("child_process");
const { promisify } = require("util");
const jwt = require("jsonwebtoken");
const db = require("../db");
const { requireAdmin, requirePermission, signAdminToken } = require("../middleware/adminAuth");
const { boundedInteger, parsePositiveAmount } = require("../utils/validation");
const { DEFAULT_HOMEPAGE_CONFIG, validateHomepageConfig, MAX_HOMEPAGE_CONFIG_BYTES } = require("../utils/homepageConfig");

const router = express.Router();
const execFileAsync = promisify(execFile);

async function logAdminAction(admin, eventType, details, userId = null) {
  await db.query(
    "INSERT INTO system_logs (level, event_type, details, user_id) VALUES (?, ?, ?, ?)",
    ["info", eventType, details, userId]
  );
}

// ─── DB BACKUP ────────────────────────────────────────────────────────────────
router.get("/backup", requireAdmin, requirePermission("backup:read"), async (req, res) => {
  const date = new Date().toISOString().slice(0, 10);
  const backupPath = path.join(os.tmpdir(), `olpay_backup_${date}_${nanoid(10)}.sql`);
  const database = process.env.DB_NAME;
  const host = process.env.DB_HOST;
  const user = process.env.DB_USER;
  const password = process.env.DB_PASSWORD;

  if (!database || !host || !user) {
    return res.status(503).json({ error: "backup_unavailable", message: "Database backup configuration is incomplete." });
  }

  try {
    await execFileAsync("mysqldump", [
      "--host", host,
      "--user", user,
      "--single-transaction",
      "--quick",
      "--routines",
      "--triggers",
      "--no-tablespaces",
      database,
      "--result-file", backupPath,
    ], {
      env: { ...process.env, MYSQL_PWD: password || "" },
      timeout: 120000,
      maxBuffer: 1024 * 1024,
    });

    await new Promise((resolve, reject) => {
      res.download(backupPath, `olpay_backup_${date}.sql`, (error) => {
        fs.rm(backupPath, { force: true }, (cleanupError) => {
          if (error) reject(error);
          else if (cleanupError) reject(cleanupError);
          else resolve();
        });
      });
    });
  } catch (error) {
    await fs.promises.rm(backupPath, { force: true }).catch(() => {});
    if (error.code === "ENOENT") {
      return res.status(503).json({ error: "backup_unavailable", message: "mysqldump is not installed on the server." });
    }
    console.error("[ADMIN BACKUP] MySQL dump failed:", error.message);
    if (!res.headersSent) {
      return res.status(500).json({ error: "backup_failed", message: "Database backup failed." });
    }
  }
});

// ─── SETUP (one-time, only when no admin exists) ──────────────────────────────

// --- NOTICES ---
router.get("/notices", requireAdmin, async (req, res) => {
  const [rows] = await db.query("SELECT * FROM notices ORDER BY created_at DESC LIMIT 10");
  res.json({ notices: rows });
});

router.post("/notices", requireAdmin, requirePermission("notices:write"), async (req, res) => {
  const { title, message } = req.body;
  if(!title || !message) return res.status(400).json({ error: "Missing fields" });
  await db.query("INSERT INTO notices (title, message) VALUES (?, ?)", [title, message]);
  res.json({ ok: true });
});


router.post("/setup", async (req, res) => {
  const [existing_rows] = await db.query("SELECT id FROM admins LIMIT 1", []);
  const existing = existing_rows[0];
  if (existing) {
    return res.status(403).json({ error: "already_setup", message: "Admin account আগে থেকেই তৈরি আছে।" });
  }
  const { username, email, password, full_name } = req.body || {};
  const normalizedUsername = String(username || "").trim().toLowerCase();
  const normalizedEmail = String(email || "").trim().toLowerCase();
  if (!username || !email || !password) {
    return res.status(400).json({ error: "validation", message: "username, email, password আবশ্যক।" });
  }
  if (!/^[a-z0-9._-]{3,50}$/.test(normalizedUsername) || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalizedEmail)) {
    return res.status(400).json({ error: "validation", message: "সঠিক username ও email দিন।" });
  }
  if (password.length < 12) {
    return res.status(400).json({ error: "validation", message: "Admin password কমপক্ষে ১২ ক্যারেক্টার হতে হবে।" });
  }
  const id = nanoid();
  const hash = bcrypt.hashSync(password, 12);
  await db.query(`INSERT INTO admins (id, username, email, password_hash, full_name, role, permissions) VALUES (?, ?, ?, ?, ?, 'superadmin', '["*"]')`, [id, normalizedUsername, normalizedEmail, hash, String(full_name || "").trim() || null]);

  const token = signAdminToken(id);
  res.status(201).json({
    ok: true,
    message: "Admin account তৈরি হয়েছে।",
    token,
    admin: { id, username: normalizedUsername, email: normalizedEmail, full_name },
  });
});

// ─── LOGIN ────────────────────────────────────────────────────────────────────
router.post("/login", async (req, res) => {
  const username = String(req.body?.username || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  if (!username || !password) {
    return res.status(400).json({ error: "validation", message: "username ও password আবশ্যক।" });
  }
  const [admin_rows] = await db.query("SELECT * FROM admins WHERE username = ? OR email = ?", [username.trim().toLowerCase(), username.trim().toLowerCase()]);
  const admin = admin_rows[0];

  if (!admin || !bcrypt.compareSync(password, admin.password_hash)) {
    return res.status(401).json({ error: "invalid_credentials", message: "Username বা password ভুল।" });
  }
  // Update last login
  await db.query("UPDATE admins SET last_login = ? WHERE id = ?", [new Date().toISOString().slice(0, 19).replace('T', ' '), admin.id]);

  const token = signAdminToken(admin.id);
  res.json({
    token,
    admin: { id: admin.id, username: admin.username, email: admin.email, full_name: admin.full_name },
  });
});

// ─── ME ───────────────────────────────────────────────────────────────────────
router.get("/me", requireAdmin, async (req, res) => {
  res.json({ admin: req.admin });
});

// ─── SYSTEM STATS ─────────────────────────────────────────────────────────────
router.get("/stats", requireAdmin, async (req, res) => {
  const [merchants_rows] = await db.query("SELECT COUNT(*) AS n FROM users", []);
  const merchants = merchants_rows[0];
  const [sessions_rows] = await db.query("SELECT COUNT(*) AS n FROM payment_sessions", []);
  const sessions = sessions_rows[0];
  const [verified_rows] = await db.query("SELECT COUNT(*) AS n, COALESCE(SUM(amount),0) AS total FROM payment_sessions WHERE status='verified'", []);
  const verified = verified_rows[0];
  const [pending_rows] = await db.query("SELECT COUNT(*) AS n FROM payment_sessions WHERE status='pending'", []);
  const pending = pending_rows[0];
  const [expired_rows] = await db.query("SELECT COUNT(*) AS n FROM payment_sessions WHERE status='expired'", []);
  const expired = expired_rows[0];
  const [wallets_rows] = await db.query("SELECT COUNT(*) AS n FROM wallet_numbers WHERE status='active'", []);
  const wallets = wallets_rows[0];
  const [fraud_rows] = await db.query("SELECT COUNT(*) AS n FROM transactions_log WHERE result IN ('duplicate','expired','mismatch')", []);
  const fraud = fraud_rows[0];
  const [webhooks_rows] = await db.query("SELECT COUNT(*) AS n FROM webhook_logs", []);
  const webhooks = webhooks_rows[0];
  const [last7] = await db.query(`
    SELECT date(created_at) AS day, COUNT(*) AS count,
           COALESCE(SUM(CASE WHEN status='verified' THEN amount ELSE 0 END),0) AS amount
    FROM payment_sessions
    WHERE created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
    GROUP BY date(created_at) ORDER BY day ASC
  `, []);
  const [topMerchants] = await db.query(`
    SELECT u.business_name, u.email,
           COUNT(ps.id) AS total_sessions,
           COALESCE(SUM(CASE WHEN ps.status='verified' THEN ps.amount ELSE 0 END),0) AS revenue
    FROM users u
    LEFT JOIN payment_sessions ps ON ps.user_id = u.id
    GROUP BY u.id ORDER BY revenue DESC LIMIT 5
  `, []);

  res.json({
    merchants: merchants.n,
    sessions: sessions.n,
    verified_count: verified.n,
    verified_amount: verified.total,
    pending_count: pending.n,
    expired_count: expired.n,
    active_wallets: wallets.n,
    fraud_blocked: fraud.n,
    webhook_fires: webhooks.n,
    last7days: last7,
    top_merchants: topMerchants,
  });
});

// ─── ALL MERCHANTS ────────────────────────────────────────────────────────────
router.get("/merchants", requireAdmin, async (req, res) => {
  const [rows] = await db.query(`
    SELECT u.id, u.business_name, u.email, u.webhook_url, u.created_at, u.account_status,
           (SELECT COUNT(*) FROM payment_sessions ps WHERE ps.user_id = u.id) AS total_sessions,
           (SELECT COALESCE(SUM(ps.amount), 0) FROM payment_sessions ps
            WHERE ps.user_id = u.id AND ps.status = 'verified') AS revenue,
           (SELECT COUNT(*) FROM wallet_numbers wn
            WHERE wn.user_id = u.id AND wn.status = 'active') AS wallet_count
    FROM users u
    ORDER BY u.created_at DESC
  `, []);
  res.json({ merchants: rows });
});

// ─── SINGLE MERCHANT ─────────────────────────────────────────────────────────
router.get("/merchant/:id", requireAdmin, async (req, res) => {
  const [user_rows] = await db.query("SELECT id, business_name, email, api_key, webhook_url, created_at FROM users WHERE id = ?", [req.params.id]);
  const user = user_rows[0];
  if (!user) return res.status(404).json({ error: "not_found", message: "Merchant পাওয়া যায়নি।" });
  const [wallets] = await db.query("SELECT * FROM wallet_numbers WHERE user_id = ? ORDER BY created_at DESC", [req.params.id]);
  const [sessions] = await db.query(`
    SELECT ps.*, wn.wallet_type FROM payment_sessions ps
    LEFT JOIN wallet_numbers wn ON wn.id = ps.wallet_number_id
    WHERE ps.user_id = ? ORDER BY ps.created_at DESC LIMIT 50
  `, [req.params.id]);
  const [stats_rows] = await db.query(`
    SELECT COUNT(*) AS total,
      SUM(CASE WHEN status='verified' THEN 1 ELSE 0 END) AS verified,
      COALESCE(SUM(CASE WHEN status='verified' THEN amount ELSE 0 END),0) AS revenue
    FROM payment_sessions WHERE user_id = ?
  `, [req.params.id]);
  const stats = stats_rows[0];
  res.json({ merchant: user, wallets, sessions, stats });
});

// ─── DELETE MERCHANT ──────────────────────────────────────────────────────────
router.delete("/merchant/:id", requireAdmin, requirePermission("merchants:delete"), async (req, res) => {
  const [user_rows] = await db.query("SELECT id, business_name FROM users WHERE id = ?", [req.params.id]);
  const user = user_rows[0];
  if (!user) return res.status(404).json({ error: "not_found", message: "Merchant পাওয়া যায়নি।" });
  await db.query("DELETE FROM users WHERE id = ?", [req.params.id]);
  res.json({ ok: true, message: `${user.business_name} মুছে দেওয়া হয়েছে।` });
});

// ─── SUSPEND / UNSUSPEND MERCHANT (disable/enable all wallets) ────────────────
router.patch("/merchant/:id/suspend", requireAdmin, requirePermission("merchants:suspend"), async (req, res) => {
  const [user_rows] = await db.query("SELECT id FROM users WHERE id = ?", [req.params.id]);
  const user = user_rows[0];
  if (!user) return res.status(404).json({ error: "not_found", message: "Merchant পাওয়া যায়নি।" });
  const { suspend } = req.body || {};
  const newStatus = suspend ? "disabled" : "active";
  await db.query("UPDATE wallet_numbers SET status = ? WHERE user_id = ?", [newStatus, req.params.id]);
  res.json({ ok: true, status: newStatus });
});

// ─── ALL SESSIONS ─────────────────────────────────────────────────────────────
router.get("/sessions", requireAdmin, async (req, res) => {
  const status = ["pending", "processing", "verified", "expired", "failed"].includes(req.query.status) ? req.query.status : null;
  const page = boundedInteger(req.query.page, 1, 1, 100000);
  const limit = boundedInteger(req.query.limit, 50, 1, 100);
  const offset = (page - 1) * limit;
  let rows;
  if (status) {
    const [t_rows] = await db.query(`
      SELECT ps.*, u.business_name, wn.wallet_type FROM payment_sessions ps
      JOIN users u ON u.id = ps.user_id
      LEFT JOIN wallet_numbers wn ON wn.id = ps.wallet_number_id
      WHERE ps.status = ? ORDER BY ps.created_at DESC LIMIT ? OFFSET ?
    `, [status, Number(limit), offset]);
    rows = t_rows;
  } else {
    const [t_rows] = await db.query(`
      SELECT ps.*, u.business_name, wn.wallet_type FROM payment_sessions ps
      JOIN users u ON u.id = ps.user_id
      LEFT JOIN wallet_numbers wn ON wn.id = ps.wallet_number_id
      ORDER BY ps.created_at DESC LIMIT ? OFFSET ?
    `, [Number(limit), offset]);
    rows = t_rows;
  }
  const [total_rows] = await db.query("SELECT COUNT(*) AS n FROM payment_sessions" + (status ? " WHERE status=?" : ""), [...(status ? [status] : [])]);
  const total = total_rows[0];
  res.json({ sessions: rows, total: total.n, page: Number(page), limit: Number(limit) });
});

// ─── CHANGE ADMIN PASSWORD ────────────────────────────────────────────────────
router.post("/change-password", requireAdmin, requirePermission("admin:password"), async (req, res) => {
  const { current_password, new_password } = req.body || {};
  if (!current_password || !new_password) {
    return res.status(400).json({ error: "validation", message: "current_password ও new_password আবশ্যক।" });
  }
  if (new_password.length < 12) {
    return res.status(400).json({ error: "validation", message: "নতুন password কমপক্ষে ১২ ক্যারেক্টার হতে হবে।" });
  }
  const [admin_rows] = await db.query("SELECT * FROM admins WHERE id = ?", [req.admin.id]);
  const admin = admin_rows[0];
  if (!admin) {
    return res.status(404).json({ error: "admin_not_found", message: "Admin account পাওয়া যায়নি।" });
  }
  if (!bcrypt.compareSync(current_password, admin.password_hash)) {
    return res.status(401).json({ error: "wrong_password", message: "বর্তমান password ভুল।" });
  }
  await db.query("UPDATE admins SET password_hash = ? WHERE id = ?", [bcrypt.hashSync(new_password, 12), req.admin.id]);
  res.json({ ok: true, message: "Password পরিবর্তন হয়েছে।" });
});


// Change merchant status
router.patch("/merchant/:id/status", requireAdmin, requirePermission("merchants:write"), async (req, res) => {
  try {
    const { status } = req.body;
    if (!["active", "pending", "suspended", "disabled"].includes(status)) return res.status(400).json({ error: "invalid_status" });
    const [rows] = await db.query("SELECT id, account_status FROM users WHERE id = ?", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "not_found" });
    await db.query("UPDATE users SET account_status = ? WHERE id = ?", [status, req.params.id]);
    await logAdminAction(req.admin, "merchant_status_changed", `Merchant status changed to ${status}`, req.params.id);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "server_error" });
  }
});


// ─── IMPERSONATE MERCHANT ────────────────────────────────────────────────────
router.post('/impersonate/:id', requireAdmin, requirePermission("merchants:impersonate"), async (req, res) => {
  try {
    const [rows] = await db.query('SELECT id, email FROM users WHERE id = ?', [req.params.id]);
    if (rows.length === 0) return res.status(404).json({ error: 'Merchant not found' });
    
    const user = rows[0];
    const token = jwt.sign(
      { uid: user.id, email: user.email, role: 'merchant' },
      process.env.JWT_SECRET,
      { expiresIn: '1h' }
    );
    res.json({ success: true, token });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'server_error' });
  }
});

// ─── GLOBAL SEARCH (TrxID / Phone) ──────────────────────────────────────────
router.get('/search', requireAdmin, async (req, res) => {
  try {
    const q = req.query.q || '';
    if (!q) return res.json({ results: [] });
    
    // Search in payment_sessions by trx_id or customer_number
    const [sessions] = await db.query(`
      SELECT p.*, u.business_name 
      FROM payment_sessions p 
      JOIN users u ON p.user_id = u.id 
      WHERE p.trx_id = ? OR p.sender_number = ? OR p.id = ?
      LIMIT 10
    `, [q, q, q]);
    
    res.json({ sessions });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'server_error' });
  }
});

// ─── SYSTEM WALLETS & DEVICES ───────────────────────────────────────────────
router.get('/system-assets', requireAdmin, async (req, res) => {
  try {
    const [wallets] = await db.query(`
      SELECT w.*, u.business_name 
      FROM wallet_numbers w 
      JOIN users u ON w.user_id = u.id 
      ORDER BY w.created_at DESC LIMIT 50
    `);
    
    const [devices] = await db.query(`
      SELECT d.*, u.business_name 
      FROM devices d 
      JOIN users u ON d.user_id = u.id 
      ORDER BY d.created_at DESC LIMIT 50
    `);
    
    res.json({ wallets, devices });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'server_error' });
  }
});

// ─── STAFF MANAGEMENT ───────────────────────────────────────────────────────
router.get('/staff', requireAdmin, async (req, res) => {
  try {
    const [admins] = await db.query('SELECT id, username, email, last_login, permissions FROM admins');
    res.json({ admins });
  } catch (err) {
    res.status(500).json({ error: 'server_error' });
  }
});

router.post('/staff', requireAdmin, requirePermission("staff:write"), async (req, res) => {
  try {
    const { username, email, password, permissions } = req.body;
    if (!username || !email || !password || password.length < 12) {
      return res.status(400).json({ error: "validation", message: "Valid username, email and 12+ character password required." });
    }
    const bcrypt = require('bcryptjs');
    const { nanoid } = require('nanoid');
    
    const hash = bcrypt.hashSync(password, 10);
    const permsJson = JSON.stringify(permissions || []);
    
    await db.query('INSERT INTO admins (id, username, email, password_hash, permissions) VALUES (?, ?, ?, ?, ?)', 
      [nanoid(), username, email, hash, permsJson]);
      
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'server_error' });
  }
});

// --- SUBSCRIPTION PLANS ---
router.get("/plans", requireAdmin, async (req, res) => {
  try {
    const [plans] = await db.query("SELECT * FROM pricing_plans ORDER BY price ASC");
    res.json({ plans });
  } catch (err) { res.status(500).json({error: 'server_error'}); }
});

router.post("/plans", requireAdmin, requirePermission("plans:write"), async (req, res) => {
  try {
    const { name, price, discount_price, monthly_trx_limit, wallet_limit } = req.body;
    const planPrice = parsePositiveAmount(price, 100000000);
    const discountPrice = discount_price === undefined || discount_price === null || discount_price === "" ? null : parsePositiveAmount(discount_price, 100000000);
    if (typeof name !== "string" || !name.trim() || name.length > 100 || !planPrice || (discountPrice === null && discount_price) || (discountPrice !== null && discountPrice > planPrice)) {
      return res.status(400).json({ error: "validation", message: "Plan name ও price সঠিকভাবে দিন।" });
    }
    await db.query("INSERT INTO pricing_plans (name, price, discount_price, monthly_trx_limit, wallet_limit) VALUES (?, ?, ?, ?, ?)",
      [name.trim(), planPrice, discountPrice, boundedInteger(monthly_trx_limit, -1, -1, 100000000), boundedInteger(wallet_limit, 1, 1, 100)]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({error: 'server_error'}); }
});

router.delete("/plans/:id", requireAdmin, requirePermission("plans:write"), async (req, res) => {
  try {
    await db.query("DELETE FROM pricing_plans WHERE id = ?", [req.params.id]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({error: 'server_error'}); }
});

// --- SMS PACKAGES ---
router.get("/sms-packages", requireAdmin, async (req, res) => {
  try {
    const [packages] = await db.query("SELECT * FROM sms_packages ORDER BY price ASC");
    res.json({ packages });
  } catch (err) { res.status(500).json({error: 'server_error'}); }
});

router.post("/sms-packages", requireAdmin, requirePermission("plans:write"), async (req, res) => {
  try {
    const { name, credits, price, discount_price } = req.body;
    await db.query("INSERT INTO sms_packages (name, credits, price, discount_price) VALUES (?, ?, ?, ?)",
      [name, credits, price, discount_price || null]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({error: 'server_error'}); }
});

router.delete("/sms-packages/:id", requireAdmin, requirePermission("plans:write"), async (req, res) => {
  try {
    await db.query("DELETE FROM sms_packages WHERE id = ?", [req.params.id]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({error: 'server_error'}); }
});


// --- SUPPORT TICKETS (ADMIN) ---
router.get("/tickets", requireAdmin, async (req, res) => {
  try {
    const [tickets] = await db.query("SELECT t.*, u.business_name FROM support_tickets t JOIN users u ON t.user_id = u.id ORDER BY t.created_at DESC");
    res.json({ tickets });
  } catch (err) { res.status(500).json({ error: 'server_error' }); }
});

router.post("/tickets/:id/reply", requireAdmin, requirePermission("tickets:write"), async (req, res) => {
  try {
    const { reply, status } = req.body;
    await db.query("UPDATE support_tickets SET admin_reply = ?, status = ? WHERE id = ?", [reply, status || 'closed', req.params.id]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ error: 'server_error' }); }
});

// --- KYC DOCUMENTS ---
// KYC endpoint that pulls from users table directly
router.get("/kyc-requests", requireAdmin, async (req, res) => {
  try {
    const [requests] = await db.query("SELECT id, business_name, email, kyc_status, kyc_document_url, kyc_submitted_at, kyc_rejection_reason FROM users WHERE kyc_status != 'unverified' ORDER BY kyc_submitted_at DESC");
    res.json({ requests });
  } catch (err) { res.status(500).json({ error: 'server_error' }); }
});

router.post("/kyc-requests/:id/status", requireAdmin, requirePermission("kyc:write"), async (req, res) => {
  let connection;
  try {
    const { status } = req.body;
    const rejectionReason = String(req.body?.rejection_reason || "").trim();
    if (!["pending", "verified", "rejected"].includes(status)) {
      return res.status(400).json({ error: "invalid_status" });
    }
    if (status === "rejected" && !rejectionReason) {
      return res.status(400).json({ error: "rejection_reason_required", message: "A rejection reason is required." });
    }
    const [rows] = await db.query("SELECT id, kyc_status FROM users WHERE id = ?", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "not_found" });
    if (rows[0].kyc_status === status && status !== "rejected") return res.json({ success: true, unchanged: true });
    connection = await db.getConnection();
    await connection.beginTransaction();
    await connection.query(
      "UPDATE users SET kyc_status = ?, kyc_rejection_reason = ? WHERE id = ?",
      [status, status === "rejected" ? rejectionReason : null, req.params.id]
    );
    const [submissions] = await connection.query(
      "SELECT id FROM kyc_submissions WHERE user_id = ? ORDER BY submitted_at DESC, id DESC LIMIT 1",
      [req.params.id]
    );
    if (submissions.length) {
      await connection.query(
        "UPDATE kyc_submissions SET status = ?, rejection_reason = ? WHERE id = ?",
        [status, status === "rejected" ? rejectionReason : null, submissions[0].id]
      );
    }
    await connection.commit();
    await logAdminAction(req.admin, "kyc_status_changed", `KYC status changed to ${status}`, req.params.id);
    res.json({ success: true });
  } catch (err) {
    if (connection) await connection.rollback();
    res.status(500).json({ error: 'server_error' });
  } finally {
    if (connection) connection.release();
  }
});

// ─── WITHDRAWALS (PAYOUT REQUESTS) ─────────────────────────────────────────────
router.get("/withdrawals", requireAdmin, async (req, res) => {
  try {
    const [rows] = await db.query("SELECT w.*, u.business_name FROM withdrawals w LEFT JOIN users u ON w.user_id = u.id ORDER BY w.created_at DESC");
    res.json({ withdrawals: rows });
  } catch (error) {
    res.status(500).json({ error: "server_error" });
  }
});

router.patch("/withdrawals/:id/status", requireAdmin, requirePermission("withdrawals:write"), async (req, res) => {
  try {
    const { status } = req.body;
    if (!['pending', 'completed', 'rejected'].includes(status)) {
       return res.status(400).json({ error: "invalid_status" });
    }
    const [rows] = await db.query("SELECT id, user_id, status FROM withdrawals WHERE id = ?", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "not_found" });
    if (rows[0].status !== "pending" && rows[0].status !== status) {
      return res.status(409).json({ error: "status_locked", message: "Completed বা rejected withdrawal পরিবর্তন করা যাবে না।" });
    }
    await db.query("UPDATE withdrawals SET status = ? WHERE id = ?", [status, req.params.id]);
    await logAdminAction(req.admin, "withdrawal_status_changed", `Withdrawal #${req.params.id} changed to ${status}`, rows[0].user_id);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: "server_error" });
  }
});

// ─── SYSTEM LOGS ───────────────────────────────────────────────────────────────
router.get("/logs", requireAdmin, async (req, res) => {
  try {
    const [webhookRows] = await db.query("SELECT * FROM webhook_logs ORDER BY created_at DESC LIMIT 100");
    const [systemRows] = await db.query("SELECT * FROM system_logs ORDER BY created_at DESC LIMIT 100");
    const webhookLogs = webhookRows.map(r => ({
       created_at: r.created_at,
       level: (r.response_status >= 200 && r.response_status < 300) ? 'info' : 'error',
       event_type: 'webhook_delivery',
       details: `Webhook to ${r.url} for session ${r.session_id} returned HTTP ${r.response_status}`
    }));
    const logs = systemRows.concat(webhookLogs)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, 100);
    res.json({ logs });
  } catch (error) {
    res.status(500).json({ error: "server_error" });
  }
});

// ─── GLOBAL PLATFORM SETTINGS ──────────────────────────────────────────────────
router.get("/settings", requireAdmin, async (req, res) => {
  try {
    const [rows] = await db.query("SELECT * FROM global_settings ORDER BY setting_key");
    res.json({ settings: rows });
  } catch (error) {
    res.status(500).json({ error: "server_error" });
  }
});

router.post("/settings", requireAdmin, requirePermission("settings:write"), async (req, res) => {
  try {
    const { settings } = req.body;
    if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
      return res.status(400).json({ error: "validation", message: "settings object আবশ্যক।" });
    }
    for (const [key, val] of Object.entries(settings)) {
       if (key === "homepage_config") {
         const config = validateHomepageConfig(val);
         const serialized = JSON.stringify(config);
         if (Buffer.byteLength(serialized, "utf8") > MAX_HOMEPAGE_CONFIG_BYTES) return res.status(400).json({ error: "validation", message: "Homepage configuration খুব বড়।" });
         await db.query("INSERT INTO global_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = ?", [key, serialized, serialized]);
         continue;
       }
       if (!/^[a-z0-9_.-]{1,100}$/i.test(key) || typeof val !== "string" || val.length > 5000) {
         return res.status(400).json({ error: "validation", message: "সেটিংসের key/value সঠিক নয়।" });
       }
       await db.query("INSERT INTO global_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = ?", [key, val, val]);
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: "server_error" });
  }
});

router.post("/settings/homepage/reset", requireAdmin, requirePermission("settings:write"), async (req, res) => {
  const serialized = JSON.stringify(DEFAULT_HOMEPAGE_CONFIG);
  await db.query("INSERT INTO global_settings (setting_key, setting_value) VALUES (?, ?) ON DUPLICATE KEY UPDATE setting_value = ?", ["homepage_config", serialized, serialized]);
  res.json({ success: true, homepage: DEFAULT_HOMEPAGE_CONFIG });
});

// ─── PUBLIC SETTINGS (Homepage/Landing — no auth needed) ───────────────────────
router.get("/public-settings", async (req, res) => {
  try {
    const [settings] = await db.query("SELECT setting_key, setting_value FROM global_settings");
    const settingMap = Object.fromEntries(settings.map((s) => [s.setting_key, s.setting_value]));
    let homepage;
    try { homepage = validateHomepageConfig(settingMap.homepage_config || DEFAULT_HOMEPAGE_CONFIG); }
    catch (_) { homepage = DEFAULT_HOMEPAGE_CONFIG; }
    const [plans] = await db.query("SELECT * FROM pricing_plans WHERE is_active = 1 ORDER BY sort_order ASC, price ASC");
    const [notices] = await db.query("SELECT * FROM notices WHERE is_active = 1 AND show_on_homepage = 1 ORDER BY created_at DESC LIMIT 1");
    const [stats] = await db.query(`
      SELECT
        (SELECT COUNT(*) FROM users) as total_merchants,
        (SELECT COUNT(*) FROM payment_sessions WHERE status='verified') as total_transactions,
        (SELECT COALESCE(SUM(amount),0) FROM payment_sessions WHERE status='verified') as total_revenue
    `);
    res.json({ homepage, plans, popup: notices[0] || null, stats: stats[0] });
  } catch (error) {
    res.status(500).json({ error: "server_error" });
  }
});

// ─── UPDATE MERCHANT (Admin Balance Manager) ────────────────────────────────────
router.patch("/merchant/:id", requireAdmin, requirePermission("merchants:write"), async (req, res) => {
  try {
    const { plan_type, sms_credits, account_status } = req.body;
    if (typeof plan_type !== "string" || !/^[a-z0-9_-]{1,50}$/i.test(plan_type)) {
      return res.status(400).json({ error: "validation", message: "plan_type সঠিক নয়।" });
    }
    if (!Number.isInteger(Number(sms_credits)) || Number(sms_credits) < 0 || Number(sms_credits) > 100000000) {
      return res.status(400).json({ error: "validation", message: "sms_credits সঠিক নয়।" });
    }
    if (!["active", "pending", "suspended", "disabled"].includes(account_status)) {
      return res.status(400).json({ error: "validation", message: "account_status সঠিক নয়।" });
    }
    const [rows] = await db.query("SELECT id FROM users WHERE id = ?", [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: "not_found" });
    await db.query(
      "UPDATE users SET plan_type = ?, sms_credits = ?, account_status = ? WHERE id = ?",
      [plan_type.trim(), Number(sms_credits), account_status, req.params.id]
    );
    await logAdminAction(req.admin, "merchant_updated", `Merchant account updated: ${account_status}`, req.params.id);
    res.json({ success: true, message: "Merchant updated successfully" });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "server_error" });
  }
});

module.exports = router;