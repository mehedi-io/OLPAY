const express = require("express");
const bcrypt = require("bcryptjs");
const { nanoid } = require("nanoid");
const db = require("../db");

const router = express.Router();

const DEMO_EMAIL = "demo@olpay.local";

async function ensureDemoMerchant() {
  const [user_rows] = await db.query("SELECT * FROM users WHERE email = ?", [DEMO_EMAIL]);
  let user = user_rows[0];
  if (!user) {
    const id = nanoid();
    await db.query(
      `INSERT INTO users (id, business_name, email, password_hash, api_key)
       VALUES (?, ?, ?, ?, ?)`, [id, "OLPAY Demo Shop", DEMO_EMAIL, bcrypt.hashSync("demo-only", 10), "olpay_demo_" + nanoid(24)]
    );
    const [new_user_rows] = await db.query("SELECT * FROM users WHERE id = ?", [id]);
    user = new_user_rows[0];
  }
  const types = [
    { type: 'bKash', label: 'bKash Personal' },
    { type: 'Nagad', label: 'Nagad Personal' },
    { type: 'Rocket', label: 'Rocket Personal' },
    { type: 'Upay', label: 'Upay Personal' },
    { type: 'Pocket', label: 'Pocket Personal' }
  ];
  for (const t of types) {
    const [existing] = await db.query("SELECT * FROM wallet_numbers WHERE user_id = ? AND wallet_type = ?", [user.id, t.type]);
    if (existing.length === 0) {
      await db.query(
        "INSERT INTO wallet_numbers (id, user_id, wallet_type, account_type, number, label, status) VALUES (?, ?, ?, 'personal', '01312304166', ?, 'active')",
        [nanoid(), user.id, t.type, t.label]
      );
    } else {
      await db.query("UPDATE wallet_numbers SET number = '01312304166', status = 'active' WHERE id = ?", [existing[0].id]);
    }
  }

  const [wallet_rows] = await db.query("SELECT * FROM wallet_numbers WHERE user_id = ? AND wallet_type = 'bKash' LIMIT 1", [user.id]);
  const wallet = wallet_rows[0];
  return { user, wallet };
}

// Spins up a fresh demo checkout session so visitors can try the full
// verify -> fraud-check -> webhook flow without creating an account.
router.post("/session", async (req, res) => {
  try {
    const { user, wallet } = await ensureDemoMerchant();
    const amount = [149, 350, 699, 1250, 2100][Math.floor(Math.random() * 5)];
    const id = nanoid();

    await db.query(`INSERT INTO payment_sessions (id, user_id, wallet_number_id, product_name, amount, redirect_url, expires_at)
       VALUES (?, ?, ?, 'OLPAY স্যান্ডবক্স অর্ডার', ?, '/pay?demo=1&success=1', DATE_ADD(NOW(), INTERVAL 15 MINUTE))`, [id, user.id, wallet.id, amount]);

    res.status(201).json({ session_id: id });
  } catch(err) {
    console.error("Demo session error:", err);
    res.status(500).json({ error: "server_error", message: err.message });
  }
});

module.exports = router;
