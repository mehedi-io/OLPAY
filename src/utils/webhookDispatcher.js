/**
 * OLPAY Webhook Dispatcher (src/utils/webhookDispatcher.js)
 *
 * Fires a signed webhook to the merchant's configured URL when a session is
 * verified (FR-14). Uses global fetch (Node 18+), logs every attempt to
 * webhook_logs, and retries once on network failure.
 *
 * Security: signs the payload with HMAC-SHA256 using WEBHOOK_SECRET (or falls
 * back to JWT_SECRET) so receivers can verify authenticity.
 */
const crypto = require("crypto");
const dns = require("dns").promises;
const net = require("net");
const { nanoid } = require("nanoid");
const db = require("../db");

const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET;
if (!WEBHOOK_SECRET) {
  throw new Error("WEBHOOK_SECRET is required.");
}

/**
 * Compute HMAC-SHA256 signature for the given payload string.
 * @param {string} body - Raw JSON string of the payload.
 * @returns {string} Hex-encoded HMAC signature.
 */
function sign(body) {
  return crypto.createHmac("sha256", WEBHOOK_SECRET).update(body).digest("hex");
}

function isPrivateAddress(address) {
  if (net.isIPv4(address)) {
    const [a, b] = address.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168);
  }
  if (net.isIPv6(address)) {
    const normalized = address.toLowerCase();
    return normalized === "::1" || normalized === "::"
      || normalized.startsWith("fc") || normalized.startsWith("fd")
      || normalized.startsWith("fe8") || normalized.startsWith("fe9")
      || normalized.startsWith("fea") || normalized.startsWith("feb");
  }
  return true;
}

async function validateWebhookUrl(value) {
  const raw = String(value || "").trim();
  if (!raw) return { ok: true, url: null };
  let url;
  try {
    url = new URL(raw);
  } catch (_) {
    return { ok: false, reason: "Webhook URL অবৈধ।" };
  }
  if (url.username || url.password || url.pathname.length > 2048 || url.search.length > 2048) {
    return { ok: false, reason: "Webhook URL-এ credentials বা অতিরিক্ত data গ্রহণযোগ্য নয়।" };
  }
  if (!["http:", "https:"].includes(url.protocol)) {
    return { ok: false, reason: "Webhook URL অবশ্যই HTTP বা HTTPS হতে হবে।" };
  }
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:") {
    return { ok: false, reason: "Production webhook URL অবশ্যই HTTPS হতে হবে।" };
  }
  const addresses = net.isIP(url.hostname)
    ? [url.hostname]
    : await dns.lookup(url.hostname, { all: true }).then((rows) => rows.map((row) => row.address)).catch(() => []);
  if (!addresses.length || addresses.some(isPrivateAddress)) {
    return { ok: false, reason: "Webhook URL-এর host public internet address হতে হবে।" };
  }
  return { ok: true, url: url.toString() };
}

/**
 * Fires a webhook to the merchant's configured URL when a session is verified.
 * @param {Object} user - User row from DB (must have webhook_url, id).
 * @param {Object} session - Verified payment_session row.
 */
async function dispatchVerifiedWebhook(user, session) {
  if (!user.webhook_url) return { skipped: true };
  const urlCheck = await validateWebhookUrl(user.webhook_url);
  if (!urlCheck.ok) {
    console.error(`[Webhook] Rejected URL for user ${user.id}: ${urlCheck.reason}`);
    return { rejected: true, reason: urlCheck.reason };
  }

  const eventId = `evt_${nanoid(24)}`;
  const payload = {
    event_id: eventId,
    event: "payment.verified",
    session_id: session.id,
    amount: session.amount,
    trx_id: session.trx_id,
    sender_number: session.sender_number,
    product_name: session.product_name,
    verified_at: session.verified_at,
  };

  const body = JSON.stringify(payload);
  const signature = sign(body);

  const attempt = async (attemptNo) => {
    let responseStatus = null;
    try {
      const res = await fetch(urlCheck.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-OLPAY-Event": "payment.verified",
          "X-OLPAY-Event-ID": eventId,
          "X-OLPAY-Signature": `sha256=${signature}`,
        },
        body,
        redirect: "manual",
        signal: AbortSignal.timeout(8000), // 8-second timeout
      });
      responseStatus = res.status;
    } catch (_err) {
      responseStatus = null;
    }

    await db.query(`INSERT INTO webhook_logs (id, user_id, session_id, url, payload, response_status, attempt)
       VALUES (?, ?, ?, ?, ?, ?, ?)`, [nanoid(), user.id, session.id, urlCheck.url, body, responseStatus, attemptNo]);

    return responseStatus;
  };

  let status = await attempt(1);
  // Retry once for network failures or non-success responses.
  if (status === null || status < 200 || status >= 300) status = await attempt(2);
  if (status === null || status < 200 || status >= 300) {
    await db.query(
      `INSERT INTO webhook_queue
       (id, event_id, user_id, session_id, url, payload, signature, attempts, next_attempt_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 1 MINUTE))
       ON DUPLICATE KEY UPDATE next_attempt_at = VALUES(next_attempt_at), status = 'pending'`,
      [nanoid(), eventId, user.id, session.id, urlCheck.url, body, signature, 2]
    );
  }
  return { status, delivered: status >= 200 && status < 300, event_id: eventId };
}

async function processWebhookQueue() {
  await db.query(
    `UPDATE webhook_queue
     SET status = 'pending', next_attempt_at = NOW(), last_error = 'Recovered after worker interruption'
     WHERE status = 'processing' AND updated_at < DATE_SUB(NOW(), INTERVAL 15 MINUTE)`
  );

  const [rows] = await db.query(
    `SELECT * FROM webhook_queue
     WHERE status = 'pending' AND next_attempt_at <= NOW()
     ORDER BY created_at ASC LIMIT 10`
  );

  for (const row of rows) {
    const [claimed] = await db.query(
      "UPDATE webhook_queue SET status = 'processing', attempts = attempts + 1 WHERE id = ? AND status = 'pending'",
      [row.id]
    );
    if (!claimed.affectedRows) continue;

    let responseStatus = null;
    let lastError = null;
    try {
      const response = await fetch(row.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-OLPAY-Event": "payment.verified",
          "X-OLPAY-Event-ID": row.event_id,
          "X-OLPAY-Signature": `sha256=${row.signature}`,
        },
        body: row.payload,
        redirect: "manual",
        signal: AbortSignal.timeout(8000),
      });
      responseStatus = response.status;
    } catch (error) {
      lastError = error.message;
    }

    await db.query(
      `INSERT INTO webhook_logs (id, user_id, session_id, url, payload, response_status, attempt)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [nanoid(), row.user_id, row.session_id, row.url, row.payload, responseStatus, row.attempts + 1]
    );

    const delivered = responseStatus >= 200 && responseStatus < 300;
    if (delivered) {
      await db.query("UPDATE webhook_queue SET status = 'delivered', last_error = NULL WHERE id = ?", [row.id]);
    } else if (row.attempts + 1 >= 10) {
      await db.query("UPDATE webhook_queue SET status = 'dead', last_error = ? WHERE id = ?", [lastError || `HTTP ${responseStatus}`, row.id]);
    } else {
      const delayMinutes = Math.min(60, 2 ** Math.min(row.attempts, 5));
      await db.query(
        "UPDATE webhook_queue SET status = 'pending', next_attempt_at = DATE_ADD(NOW(), INTERVAL ? MINUTE), last_error = ? WHERE id = ?",
        [delayMinutes, lastError || `HTTP ${responseStatus}`, row.id]
      );
    }
  }
}

module.exports = { dispatchVerifiedWebhook, processWebhookQueue, sign, validateWebhookUrl };
