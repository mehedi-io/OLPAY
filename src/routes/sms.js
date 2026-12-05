const express = require("express");
const router = express.Router();
const db = require("../db");
const { requireApiKey } = require("../middleware/auth");
const { nanoid } = require("nanoid");
const crypto = require("crypto");
const { dispatchVerifiedWebhook } = require("../utils/webhookDispatcher");

// Helper to parse SMS
function parseSms(sender, message) {
  let amount = null, senderNumber = null, trxId = null, provider = "unknown";

  sender = (sender || "").toLowerCase();
  
  if (sender.includes("bkash")) {
    provider = "bKash";
    // You have received Tk 500.00 from 017XXXXXX. Ref: x. Fee Tk 0.00. Balance Tk 1000.00. TrxID 9AXXXXXX
    const amtMatch = message.match(/Tk ([\d.,]+)/i);
    const numMatch = message.match(/from (01\d{9})/i);
    const trxMatch = message.match(/TrxID ([A-Z0-9]+)/i);
    if (amtMatch) amount = amtMatch[1].replace(/,/g, '');
    if (numMatch) senderNumber = numMatch[1];
    if (trxMatch) trxId = trxMatch[1];
  } else if (sender.includes("nagad")) {
    provider = "Nagad";
    // Received Money from 017XXXXXX. Amount: Tk 500.00. TxnId: XXXXXXX
    const amtMatch = message.match(/Tk ([\d.,]+)/i);
    const numMatch = message.match(/from (01\d{9})/i);
    const trxMatch = message.match(/TxnId: ([A-Z0-9]+)/i);
    if (amtMatch) amount = amtMatch[1].replace(/,/g, '');
    if (numMatch) senderNumber = numMatch[1];
    if (trxMatch) trxId = trxMatch[1];
  } else {
    provider = "unknown";
    // Generic fallback
    const amtMatch = message.match(/Tk\s?([\d.,]+)/i);
    const numMatch = message.match(/(01\d{9})/i);
    const trxMatch = message.match(/(?:TrxID|TxnId|Txn ID)[:\s]*([A-Z0-9]+)/i);
    if (amtMatch) amount = amtMatch[1].replace(/,/g, '');
    if (numMatch) senderNumber = numMatch[1];
    if (trxMatch) trxId = trxMatch[1];
  }

  return { amount: Number(amount), senderNumber, trxId, provider };
}

// POST /api/v1/sms-sync
router.post("/sms-sync", requireApiKey, async (req, res) => {
  const { sender, message } = req.body;
  
  if (!message) return res.status(400).json({ error: "Missing message" });

  const timestamp = String(req.headers["x-olpay-timestamp"] || "");
  const signature = String(req.headers["x-olpay-signature"] || "");
  const timestampNumber = Number(timestamp);
  const signedContent = `${timestamp}.${sender || ""}.${message}`;
  const expectedSignature = crypto
    .createHmac("sha256", req.user.api_key)
    .update(signedContent)
    .digest("hex");
  const signaturesMatch = /^[a-f0-9]{64}$/i.test(signature)
    && crypto.timingSafeEqual(
      Buffer.from(signature.toLowerCase(), "utf8"),
      Buffer.from(expectedSignature, "utf8")
    );
  const requestIsFresh = Number.isInteger(timestampNumber)
    && Math.abs(Math.floor(Date.now() / 1000) - timestampNumber) <= 300;

  if (process.env.NODE_ENV === "production" && (!signaturesMatch || !requestIsFresh)) {
    return res.status(401).json({ error: "invalid_signature", message: "SMS request signature invalid or expired." });
  }

  const { amount, senderNumber, trxId, provider } = parseSms(sender, message);

  if (!Number.isFinite(amount) || amount <= 0 || !/^01\d{9}$/.test(senderNumber || "") || !/^[A-Z0-9]{6,40}$/i.test(trxId || "")) {
    return res.status(400).json({ error: "Could not parse SMS", parsed: { amount, senderNumber, trxId, provider } });
  }

  const connection = await db.getConnection();
  let session;
  let val_id;
  try {
    await connection.beginTransaction();
    const [sessions] = await connection.query(`
      SELECT ps.*, wn.wallet_type
      FROM payment_sessions ps
      LEFT JOIN wallet_numbers wn ON wn.id = ps.wallet_number_id
      WHERE ps.user_id = ? AND ps.status = 'processing'
        AND ps.amount = ? AND ps.sender_number = ?
        AND ps.expires_at > NOW()
      LIMIT 1
      FOR UPDATE
    `, [req.user.id, amount, senderNumber]);
    session = sessions[0];
    if (!session) {
      await connection.rollback();
      return res.json({ success: false, message: "No matching active session found." });
    }
    const requestId = crypto.createHash("sha256")
      .update(`${req.user.id}.${timestamp}.${sender}.${message}`)
      .digest("hex");
    try {
      await connection.query(
        "INSERT INTO sms_receipts (id, user_id, request_hash, received_at) VALUES (?, ?, ?, NOW())",
        [nanoid(), req.user.id, requestId]
      );
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") {
        await connection.rollback();
        return res.json({ success: true, duplicate: true, message: "SMS already processed." });
      }
      throw error;
    }
    const [usedRows] = await connection.query(
      "SELECT id FROM payment_sessions WHERE trx_id = ? LIMIT 1 FOR UPDATE",
      [trxId.toUpperCase()]
    );
    if (usedRows.length) {
      await connection.rollback();
      return res.status(422).json({ error: "duplicate_trx", message: "এই Transaction ID আগেই ব্যবহার হয়েছে।" });
    }
    if (provider !== "unknown" && session.wallet_type && provider.toLowerCase() !== session.wallet_type.toLowerCase()) {
      await connection.rollback();
      return res.status(422).json({ error: "provider_mismatch", message: "Payment provider session wallet-এর সাথে মেলেনি।" });
    }
    val_id = "VAL_" + nanoid(24);
    await connection.query(`
      UPDATE payment_sessions
      SET status = 'verified', trx_id = ?, verified_at = NOW(), val_id = ?
      WHERE id = ? AND status = 'processing'
    `, [trxId.toUpperCase(), val_id, session.id]);
    await connection.query(
      `INSERT INTO transactions_log (id, session_id, trx_id, amount, sender_number, result)
       VALUES (?, ?, ?, ?, ?, 'verified')`,
      [nanoid(), session.id, trxId.toUpperCase(), amount, senderNumber]
    );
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

  const [userRows] = await db.query("SELECT * FROM users WHERE id = ?", [req.user.id]);
  const updatedSession = { ...session, status: "verified", trx_id: trxId.toUpperCase(), val_id };
  if (userRows[0]) {
    dispatchVerifiedWebhook(userRows[0], updatedSession).catch((err) => {
      console.error("[SMS] Webhook dispatch failed:", err.message);
    });
  }

  return res.json({ success: true, message: "Payment verified!", session_id: session.id });
});

module.exports = router;
