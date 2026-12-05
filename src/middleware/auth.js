const jwt = require("jsonwebtoken");
const db = require("../db");

const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  throw new Error("JWT_SECRET is required.");
}

// Dashboard auth: expects "Authorization: Bearer <jwt>"
async function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: "unauthorized", message: "লগইন টোকেন পাওয়া যায়নি।" });
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const [user_rows] = await db.query(
      `SELECT id, business_name, email, api_key, webhook_url,
              account_status, plan_type, sms_credits, kyc_status,
              kyc_rejection_reason,
              referral_code, commission_balance, brand_color, brand_logo,
              email_verified, created_at
       FROM users WHERE id = ?`,
      [payload.uid]
    );
    const user = user_rows[0];
    if (!user) return res.status(401).json({ error: "unauthorized", message: "ইউজার পাওয়া যায়নি।" });
    if (user.account_status === "suspended") {
      return res.status(403).json({ error: "suspended", message: "আপনার অ্যাকাউন্ট সাসপেন্ড করা হয়েছে। সাপোর্টে যোগাযোগ করুন।" });
    }
    const allowedBeforeKyc = (
      (req.baseUrl === "/api/auth" && req.path === "/me" && req.method === "GET") ||
      (req.baseUrl === "/api/dashboard" && req.path === "/kyc" && req.method === "POST")
    );
    if (user.kyc_status !== "verified" && !allowedBeforeKyc) {
      return res.status(403).json({
        error: "kyc_required",
        message: "Please complete KYC verification before using merchant dashboard features.",
      });
    }
    req.user = user;
    next();
  } catch (e) {
    return res.status(401).json({ error: "unauthorized", message: "টোকেন অবৈধ বা মেয়াদোত্তীর্ণ।" });
  }
}

// Public API auth: expects "x-api-key: <key>"
async function requireApiKey(req, res, next) {
  const key = req.headers["x-api-key"];
  if (!key) {
    return res.status(401).json({ error: "missing_api_key", message: "x-api-key header প্রয়োজন।" });
  }
  const [user_rows] = await db.query(
    "SELECT id, business_name, email, api_key, webhook_url, account_status, plan_type, kyc_status FROM users WHERE api_key = ?",
    [key]
  );
  const user = user_rows[0];
  if (!user) {
    return res.status(401).json({ error: "invalid_api_key", message: "API key সঠিক নয়।" });
  }
  if (user.account_status === "suspended") {
    return res.status(403).json({ error: "suspended", message: "এই অ্যাকাউন্ট সাসপেন্ড করা হয়েছে।" });
  }
  if (user.kyc_status !== "verified") {
    return res.status(403).json({
      error: "kyc_required",
      message: "Please complete KYC verification before using merchant API features.",
    });
  }
  req.user = user;
  next();
}

module.exports = { requireAuth, requireApiKey, JWT_SECRET };
