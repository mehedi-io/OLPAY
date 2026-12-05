function parsePositiveAmount(value, max = 10000000) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0 || amount > max) return null;
  return Math.round(amount * 100) / 100;
}

function isBangladeshPhone(value) {
  return /^01\d{9}$/.test(String(value || "").trim());
}

function validateRedirectUrl(value) {
  if (!value) return { ok: true, value: null };
  let url;
  try {
    url = new URL(String(value).trim());
  } catch (_) {
    return { ok: false, message: "redirect_url সঠিক URL হতে হবে।" };
  }
  if (url.protocol !== "https:" && process.env.NODE_ENV === "production") {
    return { ok: false, message: "Production redirect_url অবশ্যই HTTPS হতে হবে।" };
  }
  const allowedOrigins = String(process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (process.env.NODE_ENV === "production" && allowedOrigins.length && !allowedOrigins.includes(url.origin)) {
    return { ok: false, message: "redirect_url অনুমোদিত domain-এর হতে হবে।" };
  }
  return { ok: true, value: url.toString() };
}

function boundedInteger(value, fallback, min, max) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed)) return fallback;
  return Math.min(Math.max(parsed, min), max);
}

module.exports = { parsePositiveAmount, isBangladeshPhone, validateRedirectUrl, boundedInteger };
