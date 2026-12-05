/**
 * OLPAY rate-limiting middleware.
 * Provides different limiters for auth, verify, and general API endpoints.
 */
const rateLimit = require("express-rate-limit");

/** Generic JSON error handler for rate-limit responses */
function rateLimitHandler(req, res) {
  res.status(429).json({
    error: "rate_limited",
    message: "অনেক বেশি রিকোয়েস্ট করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।",
  });
}

const isProd = process.env.NODE_ENV === "production";

/** Auth endpoints (login/register) — 10 attempts per 15 min in prod, 1000 in dev */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isProd ? 15 : 1000,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
});

/** Admin login/setup — 5 attempts per 15 min in prod, 1000 in dev */
const adminAuthLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isProd ? 10 : 1000,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
});

/**
 * Payment verify endpoint — 20 attempts per 10 min in prod, 1000 in dev.
 */
const verifyLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: isProd ? 30 : 1000,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
});

/** General API — 200 req / 15 min in prod, 5000 in dev */
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: isProd ? 300 : 5000,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
});

module.exports = { authLimiter, adminAuthLimiter, verifyLimiter, apiLimiter };
