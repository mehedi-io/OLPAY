/**
 * Admin authentication middleware + setup utility.
 * Separate from merchant JWT — uses its own ADMIN_SECRET.
 */
const jwt = require("jsonwebtoken");
const db = require("../db");

const ADMIN_SECRET = process.env.ADMIN_SECRET;
if (!ADMIN_SECRET) {
  throw new Error("ADMIN_SECRET is required.");
}

/** Protect admin API routes: expects "Authorization: Bearer <admin_jwt>" */
async function requireAdmin(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: "unauthorized", message: "Admin token প্রয়োজন।" });
  }
  try {
    const payload = jwt.verify(token, ADMIN_SECRET);
    const [admin_rows] = await db.query(
      "SELECT id, username, email, full_name, role, permissions FROM admins WHERE id = ?",
      [payload.aid]
    );
    const admin = admin_rows[0];
    if (!admin) return res.status(401).json({ error: "unauthorized", message: "Admin পাওয়া যায়নি।" });
    if (!["admin", "superadmin"].includes(admin.role || "admin")) {
      return res.status(403).json({ error: "forbidden", message: "এই admin account নিষ্ক্রিয়।" });
    }
    try {
      admin.permissions = admin.permissions ? JSON.parse(admin.permissions) : [];
    } catch (_) {
      admin.permissions = [];
    }
    req.admin = admin;
    next();
  } catch (e) {
    return res.status(401).json({ error: "unauthorized", message: "Token অবৈধ বা মেয়াদোত্তীর্ণ।" });
  }
}

function signAdminToken(adminId) {
  return jwt.sign({ aid: adminId }, ADMIN_SECRET, { expiresIn: "12h" });
}

function requirePermission(permission) {
  return (req, res, next) => {
    if (req.admin?.role === "superadmin" || req.admin?.permissions?.includes("*")
      || req.admin?.permissions?.includes(permission)) {
      return next();
    }
    return res.status(403).json({
      error: "forbidden",
      message: "এই admin action-এর অনুমতি আপনার নেই।",
    });
  };
}

module.exports = { requireAdmin, requirePermission, signAdminToken, ADMIN_SECRET };
