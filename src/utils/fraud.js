const db = require("../db");

/**
 * Runs the OLPAY fraud-prevention checks (FR-8 to FR-11 of the SRS) against
 * an incoming TrxID submission for a given payment session.
 *
 * Checks, in order:
 *  1. Session must exist.
 *  2. Session must not already be verified/failed (no re-verifying a closed session).
 *  3. Session must not be expired (time-bound window).
 *  4. TrxID must not have been used before, on ANY session (duplicate / reuse block).
 *  5. Submitted amount must exactly match the session's required amount.
 *
 * Returns { ok: true } or { ok: false, reason, code }.
 */
function checkSession(session) {
  if (!session) return { ok: false, code: "not_found", reason: "সেশন খুঁজে পাওয়া যায়নি।" };
  if (session.status === "verified") {
    return { ok: false, code: "already_verified", reason: "এই সেশন ইতিমধ্যে ভেরিফাইড।" };
  }
  if (session.status === "failed") {
    return { ok: false, code: "closed", reason: "এই সেশন বন্ধ হয়ে গেছে।" };
  }
  if (new Date(session.expires_at).getTime() < Date.now()) {
    return { ok: false, code: "expired", reason: "সেশনের সময়সীমা শেষ হয়ে গেছে।" };
  }
  return { ok: true };
}

async function checkDuplicateTrxId(trxId) {
  const [existing_rows] = await db.query("SELECT id FROM payment_sessions WHERE trx_id = ? AND status = 'verified'", [trxId]);
  const existing = existing_rows[0];
  if (existing) {
    return { ok: false, code: "duplicate_trx", reason: "এই Transaction ID আগেই ব্যবহার হয়েছে (duplicate)।" };
  }
  return { ok: true };
}

function checkAmount(session, submittedAmount) {
  const required = Number(session.amount);
  const given = Number(submittedAmount);
  if (Math.abs(required - given) > 0.009) {
    return {
      ok: false,
      code: "amount_mismatch",
      reason: `Amount মিলছে না। প্রয়োজন ৳${required}, পাঠানো হয়েছে ৳${given}।`,
    };
  }
  return { ok: true };
}

/**
 * Full pipeline used by the /verify endpoint. Returns { ok, code, reason }.
 */
async function runFraudPipeline(session, { trxId, amount }) {
  const s1 = checkSession(session);
  if (!s1.ok) return s1;

  const s2 = checkAmount(session, amount);
  if (!s2.ok) return s2;

  const s3 = await checkDuplicateTrxId(trxId);
  if (!s3.ok) return s3;

  return { ok: true };
}

module.exports = { checkSession, checkDuplicateTrxId, checkAmount, runFraudPipeline };
