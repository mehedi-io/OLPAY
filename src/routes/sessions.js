const express = require("express");
const { nanoid } = require("nanoid");
const db = require("../db");
const { requireApiKey } = require("../middleware/auth");
const { runFraudPipeline } = require("../utils/fraud");
const { dispatchVerifiedWebhook } = require("../utils/webhookDispatcher");
const { executeAutomation } = require("../utils/automationExecutor");
const { parsePositiveAmount, validateRedirectUrl, isBangladeshPhone } = require("../utils/validation");

const router = express.Router();

async function expireStaleSessions(userId) {
  await db.query(`UPDATE payment_sessions SET status = 'expired'
     WHERE status IN ('pending', 'processing') AND expires_at < NOW() AND (user_id = ? OR ? IS NULL)`, [userId || null, userId || null]);
}

// ---- FR-16 / FR-4: create an invoice + payment session (merchant API, x-api-key) ----
router.post("/v1/invoice", requireApiKey, async (req, res) => {
  const { product_name, amount, redirect_url, wallet_number_id, ttl_minutes } = req.body || {};
  const amt = parsePositiveAmount(amount);
  if (typeof product_name !== "string" || !product_name.trim() || product_name.length > 255 || !amt) {
    return res.status(400).json({ error: "validation", message: "product_name ও amount (> 0) আবশ্যক।" });
  }
  const redirect = validateRedirectUrl(redirect_url);
  if (!redirect.ok) return res.status(400).json({ error: "validation", message: redirect.message });

  let wallet = null;
  if (wallet_number_id) {
    const [w_rows] = await db.query("SELECT * FROM wallet_numbers WHERE id = ? AND user_id = ? AND status = 'active'", [wallet_number_id, req.user.id]);
    wallet = w_rows[0];
    if (!wallet) return res.status(400).json({ error: "invalid_wallet", message: "নির্দিষ্ট wallet_number_id সক্রিয় নয় বা পাওয়া যায়নি।" });
  } else {
    const [w_rows] = await db.query("SELECT * FROM wallet_numbers WHERE user_id = ? AND status = 'active' ORDER BY created_at", [req.user.id]);
    if (w_rows.length === 0) return res.status(400).json({ error: "no_wallet", message: "কোনো সক্রিয় wallet নাম্বার যুক্ত নেই। প্রথমে একটি নাম্বার যুক্ত করুন।" });
  }

  const ttl = Math.min(Math.max(Number(ttl_minutes) || 15, 5), 60);
  const id = nanoid();

  await db.query(`INSERT INTO payment_sessions (id, user_id, wallet_number_id, product_name, amount, redirect_url, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE))`, [id, req.user.id, wallet ? wallet.id : null, product_name.trim(), amt, redirect.value, ttl]);

  // fetch the calculated expires_at to return in the JSON
  const [created] = await db.query("SELECT expires_at FROM payment_sessions WHERE id = ?", [id]);
  
  res.status(201).json({
    session_id: id,
    status: "pending",
    amount: amt,
    expires_at: created[0].expires_at,
    payment_url: `/pay/?session=${id}`,
  });
});

// ---- FR-13: transaction/session status check (merchant API) ----
router.get("/v1/transaction/:id", requireApiKey, async (req, res) => {
  await expireStaleSessions(req.user.id);
  const [r_rows] = await db.query("SELECT * FROM payment_sessions WHERE id = ? AND user_id = ?", [req.params.id, req.user.id]);
  const row = r_rows[0];
  if (!row) return res.status(404).json({ error: "not_found", message: "সেশন পাওয়া যায়নি।" });
  res.json({ session: row });
});

const QRCode = require("qrcode");
const { getMfsQRPayload } = require("../utils/banglaQR");

// ---- public: fetch minimal session info for the checkout page (no auth) ----
router.get("/v1/session/:id/public", async (req, res) => {
  expireStaleSessions(null);
  const [row_rows] = await db.query(`SELECT ps.id, ps.user_id, ps.wallet_number_id, ps.product_name, ps.amount, ps.status, ps.expires_at, ps.created_at, ps.redirect_url, ps.val_id, ps.trx_id,
              wn.wallet_type, wn.account_type, wn.number, wn.custom_qr_url, u.business_name
       FROM payment_sessions ps
       LEFT JOIN wallet_numbers wn ON wn.id = ps.wallet_number_id
       JOIN users u ON u.id = ps.user_id
       WHERE ps.id = ?`, [req.params.id]);
  const row = row_rows[0];
  if (!row) return res.status(404).json({ error: "not_found", message: "পেমেন্ট সেশন পাওয়া যায়নি বা মেয়াদোত্তীর্ণ।" });
  
  // If merchant has an uploaded custom QR code image, use it directly
  if (row.custom_qr_url) {
    row.qr_data_url = row.custom_qr_url;
  } else if (row.number) {
    // Generate authentic payload recognized by bKash/Nagad
    try {
      const qrPayload = getMfsQRPayload({
        walletType: row.wallet_type,
        number: row.number,
        accountType: row.account_type,
        merchantName: row.business_name,
        amount: row.amount
      });

      row.qr_data_url = await QRCode.toDataURL(qrPayload, {
        margin: 1,
        width: 320,
        errorCorrectionLevel: 'M',
        color: { dark: '#111827', light: '#FFFFFF' }
      });
    } catch (err) {
      row.qr_data_url = null;
    }
  }

  // Always provide all active merchant wallets for multi-wallet selection
  const [allWallets] = await db.query(
    "SELECT id, wallet_type, account_type, number, custom_qr_url FROM wallet_numbers WHERE user_id = ? AND status = 'active' ORDER BY FIELD(wallet_type, 'bKash', 'Nagad', 'Rocket', 'Upay', 'Pocket')",
    [row.user_id]
  );
  row.available_wallets = allWallets;
  
  res.json({ session: row });
});

// ---- public: dynamic QR code image endpoint ----
router.get("/v1/session/:id/qr", async (req, res) => {
  try {
    const [row_rows] = await db.query(`SELECT ps.amount, wn.wallet_type, wn.account_type, wn.number, wn.custom_qr_url, u.business_name
         FROM payment_sessions ps
         LEFT JOIN wallet_numbers wn ON wn.id = ps.wallet_number_id
         JOIN users u ON u.id = ps.user_id
         WHERE ps.id = ?`, [req.params.id]);
    const row = row_rows[0];
    if (!row || !row.number) return res.status(404).send("QR Not Available");

    if (row.custom_qr_url && row.custom_qr_url.startsWith("data:image/")) {
      const base64Data = row.custom_qr_url.split(",")[1];
      const imgBuffer = Buffer.from(base64Data, "base64");
      res.type("png").send(imgBuffer);
      return;
    }
    
    const qrPayload = getMfsQRPayload({
      walletType: row.wallet_type,
      number: row.number,
      accountType: row.account_type,
      merchantName: row.business_name,
      amount: row.amount
    });

    res.type("png");
    const buffer = await QRCode.toBuffer(qrPayload, {
      margin: 1,
      width: 320,
      errorCorrectionLevel: 'M',
      color: { dark: '#111827', light: '#FFFFFF' }
    });
    res.send(buffer);
  } catch (err) {
    res.status(500).send("Failed to generate QR");
  }
});

// ---- public: customer submits TrxID to verify (FR-5 .. FR-11) ----
router.post("/v1/session/:id/verify", async (req, res) => {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_MANUAL_VERIFICATION !== "true") {
    return res.status(403).json({
      error: "manual_verification_disabled",
      message: "Production payment must be verified through the trusted SMS/provider flow.",
    });
  }

  expireStaleSessions(null);
  const [session_rows] = await db.query("SELECT * FROM payment_sessions WHERE id = ?", [req.params.id]);
  const session = session_rows[0];
  const trxId = String(req.body?.trx_id || "").trim().toUpperCase();
  const amount = Number(req.body?.amount);
  const senderNumber = String(req.body?.sender_number || "").trim();

  if (!/^[A-Z0-9]{6,40}$/.test(trxId) || !Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: "validation", message: "trx_id ও amount আবশ্যক।" });
  }

  const result = await runFraudPipeline(session, { trxId, amount });

  if (!result.ok) {
    if (session) {
      await db.query(`INSERT INTO transactions_log (id, session_id, trx_id, amount, sender_number, result)
         VALUES (?, ?, ?, ?, ?, ?)`, [
        nanoid(),
        session.id,
        trxId,
        Number(amount),
        senderNumber || null,
        result.code === "duplicate_trx" ? "duplicate" : result.code === "expired" ? "expired" : "mismatch"
      ]);
      if (result.code === "expired" && session.status === "pending") {
        await db.query("UPDATE payment_sessions SET status = 'expired' WHERE id = ?", [session.id]);
      }
    }
    return res.status(422).json({ error: result.code, message: result.reason });
  }

  const verifiedAt = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [lockedRows] = await connection.query(
      "SELECT status, expires_at FROM payment_sessions WHERE id = ? FOR UPDATE",
      [session.id]
    );
    if (!lockedRows[0] || lockedRows[0].status === "verified" || new Date(lockedRows[0].expires_at).getTime() < Date.now()) {
      await connection.rollback();
      return res.status(409).json({ error: "session_closed", message: "এই payment session আর active নেই।" });
    }
    const [duplicateRows] = await connection.query(
      "SELECT id FROM payment_sessions WHERE trx_id = ? AND status = 'verified' LIMIT 1",
      [trxId]
    );
    if (duplicateRows.length) {
      await connection.rollback();
      return res.status(422).json({ error: "duplicate_trx", message: "এই Transaction ID আগেই ব্যবহার হয়েছে।" });
    }
    await connection.query(`UPDATE payment_sessions
       SET status = 'verified', trx_id = ?, sender_number = ?, verified_at = ?
       WHERE id = ?`, [trxId, senderNumber || null, verifiedAt, session.id]);

    await connection.query(`INSERT INTO transactions_log (id, session_id, trx_id, amount, sender_number, result)
       VALUES (?, ?, ?, ?, ?, 'verified')`, [nanoid(), session.id, trxId, amount, senderNumber || null]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(422).json({ error: "duplicate_trx", message: "এই Transaction ID আগেই ব্যবহার হয়েছে।" });
    }
    throw error;
  } finally {
    connection.release();
  }

  const [updated_rows] = await db.query("SELECT * FROM payment_sessions WHERE id = ?", [session.id]);
  const updated = updated_rows[0];
  const [user_rows] = await db.query("SELECT * FROM users WHERE id = ?", [session.user_id]);
  const user = user_rows[0];

  dispatchVerifiedWebhook(user, updated).catch(() => {});

  // SaaS Billing Auto-Upgrade / Credits Handler
  try {
    const prodName = updated.product_name || "";
    if (prodName.includes("BUYER:")) {
      const matchBuyer = prodName.match(/BUYER:([a-zA-Z0-9_-]+)/);
      const buyerId = matchBuyer ? matchBuyer[1] : null;

      if (buyerId) {
        if (prodName.includes("PLAN:")) {
          const matchPlan = prodName.match(/PLAN:([a-zA-Z0-9_-]+)/);
          const planName = matchPlan ? matchPlan[1] : "starter";
          await db.query("UPDATE users SET plan_type = ? WHERE id = ?", [planName, buyerId]);
          console.log(`[Billing Auto-Apply] Updated user ${buyerId} plan to ${planName}`);
        } else if (prodName.includes("SMS:")) {
          const matchSms = prodName.match(/SMS:([0-9]+)/);
          const smsCredits = matchSms ? parseInt(matchSms[1]) : 0;
          if (smsCredits > 0) {
            await db.query("UPDATE users SET sms_credits = sms_credits + ? WHERE id = ?", [smsCredits, buyerId]);
            console.log(`[Billing Auto-Apply] Added ${smsCredits} SMS credits to user ${buyerId}`);
          }
        }
      }
    }
  } catch (err) {
    console.error("[Billing Auto-Apply Error]:", err.message);
  }
  executeAutomation("payment_success", user, updated).catch(() => {});

  res.json({
    ok: true,
    status: "verified",
    session: updated,
    redirect_url: updated.redirect_url || null,
  });
});


// ---- public: start SMS-backed payment verification ----
router.post("/v1/session/:id/pgw-pay", async (req, res) => {
  // This endpoint never verifies a payment. It only records the sender number
  // so the trusted Android SMS flow can match the incoming payment.
  const [session_rows] = await db.query("SELECT * FROM payment_sessions WHERE id = ?", [req.params.id]);
  const session = session_rows[0];
  
  if (!session) return res.status(404).json({ error: "not_found", message: "সেশন পাওয়া যায়নি।" });
  if (session.status === 'verified') return res.json({ status: 'verified', session });
  if (session.status !== 'pending') return res.status(400).json({ error: "expired", message: "এই সেশনটি আর সক্রিয় নয়।" });

  const { customer_number } = req.body;
  if (!isBangladeshPhone(customer_number)) {
    return res.status(400).json({ error: "validation", message: "Valid customer number required" });
  }

  await db.query("UPDATE payment_sessions SET status = 'processing', sender_number = ? WHERE id = ?", [customer_number, session.id]);
  
  res.json({ status: 'processing', session_id: session.id });
});

// ---- public: validation API for merchants (like SSLCommerz) ----
router.post("/v1/validate", async (req, res) => {
  const val_id = req.body?.val_id || req.query?.val_id;
  if (!val_id) {
    return res.status(400).json({ status: "FAILED", error: "Missing val_id" });
  }

  const [rows] = await db.query("SELECT * FROM payment_sessions WHERE val_id = ?", [val_id]);
  const session = rows[0];

  if (!session) {
    return res.status(404).json({ status: "FAILED", error: "Invalid val_id" });
  }

  // To perfectly mimic SSLCommerz validation response:
  res.json({
    status: session.status === 'verified' ? 'VALID' : session.status.toUpperCase(),
    val_id: session.val_id,
    tran_id: session.id, // The merchant's order id could be mapped, but session.id works
    amount: session.amount,
    currency: "BDT",
    bank_tran_id: session.trx_id,
    card_type: "OLPAY_WALLET",
    tran_date: session.created_at,
    store_amount: session.amount
  });
});


router.patch("/v1/session/:id/wallet", async (req, res) => {
  const { wallet_id } = req.body || {};
  const [session_rows] = await db.query("SELECT * FROM payment_sessions WHERE id = ?", [req.params.id]);
  const session = session_rows[0];
  if (!session) return res.status(404).json({ error: "not_found" });
  if (session.status !== 'pending') return res.status(400).json({ error: "invalid_status" });
  
  // Validate wallet belongs to user
  const [wallet_rows] = await db.query("SELECT * FROM wallet_numbers WHERE id = ? AND user_id = ? AND status = 'active'", [wallet_id, session.user_id]);
  if (!wallet_rows.length) return res.status(400).json({ error: "invalid_wallet" });
  
  await db.query("UPDATE payment_sessions SET wallet_number_id = ? WHERE id = ?", [wallet_id, session.id]);
  res.json({ ok: true });
});

module.exports = router;
module.exports.dispatchVerifiedWebhook = dispatchVerifiedWebhook;
