const express = require("express");
const db = require("../db");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

router.get("/sessions", requireAuth, async (req, res) => {
  await db.query(`UPDATE payment_sessions SET status = 'expired' WHERE status = 'pending' AND expires_at < NOW() AND user_id = ?`, [req.user.id]);

  const status = req.query.status;
  let rows;
  if (status && ["pending", "verified", "expired", "failed"].includes(status)) {
    const [t_rows] = await db.query(`SELECT ps.*, wn.wallet_type, wn.account_type FROM payment_sessions ps
         LEFT JOIN wallet_numbers wn ON wn.id = ps.wallet_number_id
         WHERE ps.user_id = ? AND ps.status = ? ORDER BY ps.created_at DESC LIMIT 200`, [req.user.id, status]);
    rows = t_rows;
  } else {
    const [t_rows] = await db.query(`SELECT ps.*, wn.wallet_type, wn.account_type FROM payment_sessions ps
         LEFT JOIN wallet_numbers wn ON wn.id = ps.wallet_number_id
         WHERE ps.user_id = ? ORDER BY ps.created_at DESC LIMIT 200`, [req.user.id]);
    rows = t_rows;
  }
  res.json({
    user: req.user, sessions: rows });
});


router.get("/stats", requireAuth, async (req, res) => {
  const uid = req.user.id;
  await db.query(`UPDATE payment_sessions SET status = 'expired' WHERE status = 'pending' AND expires_at < NOW() AND user_id = ?`, [uid]);

  const [totals_rows] = await db.query(`SELECT
         COUNT(*) AS total_sessions,
         COALESCE(SUM(CASE WHEN status = 'verified' THEN 1 ELSE 0 END), 0) AS verified_count,
         COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pending_count,
         COALESCE(SUM(CASE WHEN status = 'expired' THEN 1 ELSE 0 END), 0) AS expired_count,
         COALESCE(SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END), 0) AS failed_count,
         COALESCE(SUM(CASE WHEN status = 'verified' THEN amount ELSE 0 END), 0) AS verified_amount
       FROM payment_sessions WHERE user_id = ?`, [uid]);
  const totals = totals_rows[0];

  const [today_rows] = await db.query(`SELECT
         COUNT(*) AS session_count,
         COALESCE(SUM(CASE WHEN status = 'verified' THEN 1 ELSE 0 END), 0) AS verified_count,
         COALESCE(SUM(CASE WHEN status = 'verified' THEN amount ELSE 0 END), 0) AS verified_amount
       FROM payment_sessions
       WHERE user_id = ? AND created_at >= CURDATE()`, [uid]);
  const today = today_rows[0];

  const [fraudBlocked_rows] = await db.query(`SELECT COUNT(*) AS n FROM transactions_log tl
       JOIN payment_sessions ps ON ps.id = tl.session_id
       WHERE ps.user_id = ? AND tl.result IN ('duplicate','expired','mismatch')`, [uid]);
  const fraudBlocked = fraudBlocked_rows[0];

  const [last7days] = await db.query(`SELECT date(created_at) AS day, COUNT(*) AS count,
              COALESCE(SUM(CASE WHEN status='verified' THEN amount ELSE 0 END),0) AS amount
       FROM payment_sessions
       WHERE user_id = ? AND created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)
       GROUP BY date(created_at) ORDER BY day ASC`, [uid]);

  const [walletCount_rows] = await db.query("SELECT COUNT(*) AS n FROM wallet_numbers WHERE user_id = ? AND status='active'", [uid]);
  const walletCount = walletCount_rows[0];

  res.json({
    user: req.user,
    totals,
    today,
    fraud_blocked: fraudBlocked.n,
    last7days,
    active_wallets: walletCount.n,
  });
});

router.get("/webhook-logs", requireAuth, async (req, res) => {
  const [rows] = await db.query(`
    SELECT wl.* 
    FROM webhook_logs wl
    JOIN payment_sessions ps ON ps.id = wl.session_id
    WHERE ps.user_id = ?
    ORDER BY wl.created_at DESC LIMIT 100
  `, [req.user.id]);
  res.json({
    user: req.user, logs: rows });
});


router.post("/kyc", requireAuth, async (req, res) => {
  const savedUrls = [];
  let connection;
  try {
    const fs = require('fs');
    const path = require('path');
    const { document_type, front_image, back_image, single_image, trade_license_image } = req.body || {};
    const docType = document_type || 'NID Card';
    if (!['NID Card', 'Passport'].includes(docType)) {
      return res.status(400).json({ error: 'invalid_document_type', message: 'NID Card অথবা Passport সিলেক্ট করুন।' });
    }

    if (['pending', 'verified'].includes(req.user.kyc_status)) {
      return res.status(409).json({
        error: 'kyc_already_submitted',
        message: req.user.kyc_status === 'pending'
          ? 'আপনার KYC ইতোমধ্যে রিভিউয়ের জন্য জমা হয়েছে।'
          : 'আপনার KYC ইতোমধ্যে ভেরিফাই করা হয়েছে।',
      });
    }

    const isValidImage = (base64OrUrl) => {
      if (typeof base64OrUrl !== "string") return false;
      const matches = base64OrUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
      if (!matches) return false;
      const size = Buffer.from(matches[2], "base64").length;
      return size > 0 && size <= 5 * 1024 * 1024;
    };

    const saveImage = (base64OrUrl, suffix) => {
      if (!base64OrUrl) return null;
      const matches = base64OrUrl.match(/^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
      const buffer = Buffer.from(matches[2], "base64");
      const ext = matches[1] === "jpeg" ? "jpg" : matches[1];
      const fileName = `kyc_${req.user.id}_${suffix}_${Date.now()}.${ext}`;
      const uploadsDir = path.join(__dirname, "../../public/uploads/kyc");
      if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
      }
      fs.writeFileSync(path.join(uploadsDir, fileName), buffer, { flag: "wx" });
      return `/uploads/kyc/${fileName}`;
    };

    if (trade_license_image && !isValidImage(trade_license_image)) {
      return res.status(400).json({ error: 'invalid_trade_license', message: 'ট্রেড লাইসেন্সের ছবিটি সঠিক নয়। JPG, PNG অথবা WebP ছবি দিন।' });
    }

    if (docType === 'NID Card') {
      if (!isValidImage(front_image) || !isValidImage(back_image)) {
        return res.status(400).json({ error: 'nid_required', message: 'NID-এর সামনের এবং পেছনের উভয় অংশের ছবি আবশ্যক।' });
      }
      const front = saveImage(front_image, 'front');
      savedUrls.push(front);
      const back = saveImage(back_image, 'back');
      savedUrls.push(back);
    } else {
      if (!isValidImage(single_image)) {
        return res.status(400).json({ error: 'doc_required', message: 'পাসপোর্টের তথ্য পাতার ছবি আবশ্যক।' });
      }
      const single = saveImage(single_image, "passport");
      savedUrls.push(single);
    }

    if (trade_license_image) {
      const tradeLicense = saveImage(trade_license_image, 'trade-license');
      savedUrls.push(tradeLicense);
    }

    const docPayload = JSON.stringify({ type: docType, files: savedUrls });

    connection = await db.getConnection();
    await connection.beginTransaction();
    await connection.query(
      "UPDATE users SET kyc_status = 'pending', kyc_document_url = ?, kyc_submitted_at = NOW(), kyc_rejection_reason = NULL WHERE id = ?",
      [docPayload, req.user.id]
    );
    await connection.query(
      "INSERT INTO kyc_submissions (user_id, document_type, status, document_url, rejection_reason) VALUES (?, ?, 'pending', ?, NULL)",
      [req.user.id, docType, docPayload]
    );
    await connection.commit();

    res.json({ ok: true, message: "KYC সফলভাবে জমা হয়েছে।" });
  } catch (err) {
    if (connection) await connection.rollback();
    const fs = require('fs');
    const path = require('path');
    for (const url of savedUrls) {
      fs.rmSync(path.join(__dirname, "../../public", url), { force: true });
    }
    console.error("KYC Upload Error:", err);
    res.status(500).json({ error: "server_error", message: "ডকুমেন্ট জমা দিতে সমস্যা হয়েছে।" });
  } finally {
    if (connection) connection.release();
  }
});


// --- WITHDRAWALS ---
router.post("/withdraw", requireAuth, async (req, res) => {
  const { amount, method, account_info } = req.body || {};
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount < 500 || numericAmount > 10000000) {
    return res.status(400).json({ error: "validation", message: "Withdrawal amount 500 থেকে ১০,০০,০০০-এর মধ্যে হতে হবে।" });
  }
  if (typeof method !== "string" || !["bKash", "Nagad", "Rocket", "Upay", "Bank"].includes(method)) {
    return res.status(400).json({ error: "validation", message: "Withdrawal method সঠিক নয়।" });
  }
  if (typeof account_info !== "string" || account_info.trim().length < 5 || account_info.length > 255) {
    return res.status(400).json({ error: "validation", message: "Account information সঠিকভাবে দিন।" });
  }
  await db.query("INSERT INTO withdrawals (user_id, amount, method, account_info) VALUES (?, ?, ?, ?)", 
    [req.user.id, Math.round(numericAmount * 100) / 100, method, account_info.trim()]);
  res.json({
    user: req.user, ok: true, message: "Withdrawal requested successfully" });
});
router.get("/withdrawals", requireAuth, async (req, res) => {
  const [rows] = await db.query("SELECT * FROM withdrawals WHERE user_id = ? ORDER BY created_at DESC LIMIT 20", [req.user.id]);
  res.json({
    user: req.user, withdrawals: rows });
});


// ─── CSV EXPORT TRANSACTIONS ───────────────────────────────────────────────
router.get("/export-transactions", requireAuth, async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT ps.id as session_id, ps.product_name, ps.amount, ps.status, 
              ps.trx_id, ps.sender_number, ps.created_at, ps.verified_at,
              wn.wallet_type, wn.number as wallet_number
       FROM payment_sessions ps
       LEFT JOIN wallet_numbers wn ON wn.id = ps.wallet_number_id
       WHERE ps.user_id = ?
       ORDER BY ps.created_at DESC`,
      [req.user.id]
    );

    let csv = "Session ID,Product,Amount (BDT),Status,TrxID,Sender Number,Wallet Type,Wallet Number,Created At,Verified At\n";
    rows.forEach(r => {
      const line = [
        `"${r.session_id}"`,
        `"${(r.product_name || '').replace(/"/g, '""')}"`,
        r.amount,
        r.status,
        `"${r.trx_id || ''}"`,
        `"${r.sender_number || ''}"`,
        `"${r.wallet_type || ''}"`,
        `"${r.wallet_number || ''}"`,
        `"${r.created_at ? new Date(r.created_at).toISOString() : ''}"`,
        `"${r.verified_at ? new Date(r.verified_at).toISOString() : ''}"`
      ].join(",");
      csv += line + "\n";
    });

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename=transactions_${new Date().toISOString().slice(0,10)}.csv`);
    res.send("\uFEFF" + csv); // BOM for Excel UTF-8 support
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "server_error" });
  }
});


// ─── DASHBOARD NOTICES / ANNOUNCEMENTS ─────────────────────────────────────
router.get("/notices", requireAuth, async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT id, title, message, type, created_at FROM notices WHERE is_active = 1 AND show_on_dashboard = 1 ORDER BY created_at DESC LIMIT 5"
    );
    res.json({ notices: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "server_error" });
  }
});

module.exports = router;
