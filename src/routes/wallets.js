const express = require("express");
const { nanoid } = require("nanoid");
const db = require("../db");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();
const WALLET_TYPES = ["bKash", "Nagad", "Rocket", "Upay", "Pocket"];
const ACCOUNT_TYPES = ["personal", "agent", "merchant"];
const { isBangladeshPhone } = require("../utils/validation");

router.get("/", requireAuth, async (req, res) => {
  const [rows] = await db.query("SELECT * FROM wallet_numbers WHERE user_id = ? ORDER BY created_at DESC", [req.user.id]);
  res.json({ wallets: rows });
});

router.post("/", requireAuth, async (req, res) => {
  const { wallet_type, account_type, number, label, custom_qr_url } = req.body || {};
  if (!WALLET_TYPES.includes(wallet_type)) {
    return res.status(400).json({ error: "validation", message: `wallet_type হতে হবে: ${WALLET_TYPES.join(", ")}` });
  }
  if (!ACCOUNT_TYPES.includes(account_type)) {
    return res.status(400).json({ error: "validation", message: `account_type হতে হবে: ${ACCOUNT_TYPES.join(", ")}` });
  }
  if (!isBangladeshPhone(number)) {
    return res.status(400).json({ error: "validation", message: "সঠিক ১১ ডিজিটের বাংলাদেশি নাম্বার দিন (যেমন 01712345678)।" });
  }
  if (label !== undefined && label !== null && (typeof label !== "string" || label.length > 50)) {
    return res.status(400).json({ error: "validation", message: "label সর্বোচ্চ ৫০ character হতে পারবে।" });
  }
  if (custom_qr_url && (typeof custom_qr_url !== "string" || !/^data:image\/(png|jpeg|jpg|webp);base64,/.test(custom_qr_url) || custom_qr_url.length > 2_000_000)) {
    return res.status(400).json({ error: "validation", message: "QR image format বা size সঠিক নয়।" });
  }
  // Duplicate guard: same number + type already registered by this merchant
  const [dup_rows] = await db.query("SELECT id FROM wallet_numbers WHERE user_id = ? AND wallet_type = ? AND number = ?", [req.user.id, wallet_type, number]);
  const dup = dup_rows[0];
  if (dup) {
    return res.status(409).json({ error: "duplicate_wallet", message: "এই নাম্বারটি ইতিমধ্যে যোগ করা আছে।" });
  }
  const id = nanoid();
  await db.query(`INSERT INTO wallet_numbers (id, user_id, wallet_type, account_type, number, label, custom_qr_url) VALUES (?, ?, ?, ?, ?, ?, ?)`, [id, req.user.id, wallet_type, account_type, number, label ? label.trim() : null, custom_qr_url || null]);
  const [row_rows] = await db.query("SELECT * FROM wallet_numbers WHERE id = ?", [id]);
  const row = row_rows[0];
  res.status(201).json({ wallet: row });
});

router.patch("/:id", requireAuth, async (req, res) => {
  const [row_rows] = await db.query("SELECT * FROM wallet_numbers WHERE id = ? AND user_id = ?", [req.params.id, req.user.id]);
  const row = row_rows[0];
  if (!row) return res.status(404).json({ error: "not_found", message: "নাম্বার পাওয়া যায়নি।" });
  const { status, label, custom_qr_url } = req.body || {};
  if (status !== undefined && !["active", "disabled"].includes(status)) {
    return res.status(400).json({ error: "validation", message: "status হতে হবে active অথবা disabled।" });
  }
  if (status !== undefined) {
    await db.query("UPDATE wallet_numbers SET status = ? WHERE id = ?", [status, row.id]);
  }
  if (label !== undefined) {
    if (label !== null && (typeof label !== "string" || label.length > 50)) {
      return res.status(400).json({ error: "validation", message: "label সর্বোচ্চ ৫০ character হতে পারবে।" });
    }
    await db.query("UPDATE wallet_numbers SET label = ? WHERE id = ?", [label ? label.trim() : null, row.id]);
  }
  if (custom_qr_url !== undefined) {
    if (custom_qr_url && (typeof custom_qr_url !== "string" || !/^data:image\/(png|jpeg|jpg|webp);base64,/.test(custom_qr_url) || custom_qr_url.length > 2_000_000)) {
      return res.status(400).json({ error: "validation", message: "QR image format বা size সঠিক নয়।" });
    }
    await db.query("UPDATE wallet_numbers SET custom_qr_url = ? WHERE id = ?", [custom_qr_url || null, row.id]);
  }
  const [wallet_rows] = await db.query("SELECT * FROM wallet_numbers WHERE id = ?", [row.id]);
  res.json({ wallet: wallet_rows[0] });
});

router.delete("/:id", requireAuth, async (req, res) => {
  const [row_rows] = await db.query("SELECT * FROM wallet_numbers WHERE id = ? AND user_id = ?", [req.params.id, req.user.id]);
  const row = row_rows[0];
  if (!row) return res.status(404).json({ error: "not_found", message: "নাম্বার পাওয়া যায়নি।" });
  await db.query("DELETE FROM wallet_numbers WHERE id = ?", [row.id]);
  res.json({ ok: true });
});

module.exports = router;
