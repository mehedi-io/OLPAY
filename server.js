require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");

const NODE_ENV = process.env.NODE_ENV || "development";
const isProduction = NODE_ENV === "production";
const placeholderSecrets = new Set([
  "change-this-to-a-long-random-string",
  "change-this-admin-secret-separately",
  "change-this-webhook-secret-too",
  "olpay-dev-secret-change-me",
  "olpay-admin-secret-change-me",
]);

function requireProductionConfig() {
  if (!isProduction) return;
  const required = ["JWT_SECRET", "ADMIN_SECRET", "WEBHOOK_SECRET", "DB_HOST", "DB_USER", "DB_NAME", "PUBLIC_BASE_URL"];
  const missing = required.filter((key) => !String(process.env[key] || "").trim());
  const weak = ["JWT_SECRET", "ADMIN_SECRET", "WEBHOOK_SECRET"]
    .filter((key) => placeholderSecrets.has(process.env[key]) || String(process.env[key] || "").length < 32);
  if (missing.length || weak.length) {
    throw new Error(`Invalid production configuration. Missing: ${missing.join(", ") || "none"}; weak secrets: ${weak.join(", ") || "none"}`);
  }
  let publicUrl;
  try {
    publicUrl = new URL(process.env.PUBLIC_BASE_URL);
  } catch (_) {
    throw new Error("PUBLIC_BASE_URL must be a valid URL in production.");
  }
  if (publicUrl.protocol !== "https:") {
    throw new Error("PUBLIC_BASE_URL must use HTTPS in production.");
  }
  if (!String(process.env.ALLOWED_ORIGINS || "").trim()) {
    throw new Error("ALLOWED_ORIGINS must be configured in production.");
  }
}

requireProductionConfig();

// ---- Security middleware ----
let helmet;
try {
  helmet = require("helmet");
} catch (_) {
  helmet = null; // optional — installed by npm install helmet
}

const authRoutes = require("./src/routes/auth");
const walletRoutes = require("./src/routes/wallets");
const sessionRoutes = require("./src/routes/sessions");
const dashboardRoutes = require("./src/routes/dashboard");
const demoRoutes = require("./src/routes/demo");
const adminRoutes = require("./src/routes/admin");
const shopDemoRoutes = require("./src/routes/shopDemo");

let authLimiter, adminAuthLimiter, verifyLimiter, apiLimiter;
try {
  ({ authLimiter, adminAuthLimiter, verifyLimiter, apiLimiter } = require("./src/middleware/rateLimit"));
} catch (_) {
  // If express-rate-limit is not yet installed, use a passthrough
  const passthrough = (_req, _res, next) => next();
  authLimiter = adminAuthLimiter = verifyLimiter = apiLimiter = passthrough;
}

const app = express();
const PORT = process.env.PORT || 4000;

// ---- Global middleware ----
if (helmet) {
  app.use(
    helmet({
      contentSecurityPolicy: false, // Allow inline scripts in dev; tighten in prod
    })
  );
}
const allowedOrigins = new Set(
  String(process.env.ALLOWED_ORIGINS || (isProduction ? "" : "http://localhost:4000,http://127.0.0.1:4000,http://10.0.2.2:4000"))
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
);
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (!origin || !req.path.startsWith("/api/")) return next();
  const requestOrigin = `${req.protocol}://${req.get("host")}`;
  if (origin !== requestOrigin && !allowedOrigins.has(origin)) {
    return res.status(403).json({
      error: "origin_not_allowed",
      message: "এই ঠিকানা থেকে অনুরোধ অনুমোদিত নয়। অ্যাপটি সঠিক ডোমেইন থেকে খুলুন।",
    });
  }
  next();
});
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.has(origin)) return callback(null, true);
    return callback(null, false);
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "X-API-Key", "X-OLPAY-Timestamp", "X-OLPAY-Signature"],
  maxAge: 86400,
}));
app.use((req, res, next) => {
  const limit = req.path === "/api/dashboard/kyc" ? "16mb" : "64kb";
  express.json({ limit })(req, res, next);
});

// ---- Request ID for tracing ----
app.use((req, _res, next) => {
  req.requestId = Math.random().toString(36).slice(2, 10);
  next();
});

// ---- API routes ----
app.use("/api/auth", authLimiter, authRoutes);
app.use("/api/wallets", walletRoutes);
app.use("/api/dashboard", dashboardRoutes);
// Mount all auxiliary dashboard routes built in Phase 1
const fs = require('fs');

const routeFiles = fs.readdirSync(path.join(__dirname, 'src', 'routes')).filter(f => f.startsWith('dashboard-') && f.endsWith('.js'));
for (const file of routeFiles) {
  try {
     app.use("/api/dashboard", require(`./src/routes/${file}`));
  } catch(e) {
     console.error("Failed to load route:", file, e.message);
  }
}

// sessions: /api/v1/invoice, /api/v1/transaction/:id, /api/v1/session/:id/...
// Apply the verification limiter before the broader /api router handles these paths.
app.use("/api/v1/session", verifyLimiter);
app.use("/api", apiLimiter, sessionRoutes);
app.use("/api/demo", demoRoutes);
app.use("/api/admin/login", adminAuthLimiter);
app.use("/api/admin/setup", adminAuthLimiter);
app.use("/api/admin", apiLimiter, adminRoutes);
app.use("/api/sms", require("./src/routes/sms-webhook"));
// Android SMS forwarder endpoint: /api/v1/sms-sync
app.use("/api/v1", verifyLimiter, require("./src/routes/sms"));

app.use("/shop", shopDemoRoutes); // Added Shop Demo Route

app.get("/api/health", (_req, res) =>
  res.json({ ok: true, service: "OLPAY", time: new Date().toISOString() })
);

// ---- Static frontend ----
app.use(express.static(path.join(__dirname, "public")));

// ---- 404 fallback ----
app.use((req, res) => {
  if (req.path.startsWith("/api/")) {
    return res
      .status(404)
      .json({ error: "not_found", message: "এই এন্ডপয়েন্ট পাওয়া যায়নি।" });
  }
  res.status(404).sendFile(path.join(__dirname, "public", "404.html"));
});

// ---- Global error handler ----
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, _next) => {
  console.error(`[${req.requestId}] Unhandled error:`, err);
  if (err.type === "entity.too.large") {
    return res.status(413).json({
      error: "payload_too_large",
      message: "ডকুমেন্টের ফাইলের আকার অনেক বড়। ছোট ছবি দিয়ে আবার চেষ্টা করুন।",
    });
  }
  res.status(500).json({
    error: "server_error",
    message: "সার্ভারে একটি সমস্যা হয়েছে। আবার চেষ্টা করুন।",
  });
});

// ---- Auto-expire stale sessions (Background Task) ----
const db = require("./src/db");
const { processWebhookQueue } = require("./src/utils/webhookDispatcher");
setInterval(async () => {
  try {
    const [info] = await db.query("UPDATE payment_sessions SET status = 'expired' WHERE status IN ('pending', 'processing') AND expires_at < NOW()");
    if (info.affectedRows > 0) {
      console.log(`[System] Auto-expired ${info.affectedRows} stale sessions.`);
    }
  } catch (err) {
    console.error("[System] Error expiring sessions:", err.message);
  }
}, 60 * 1000); // Run every 1 minute

setInterval(async () => {
  try {
    await processWebhookQueue();
  } catch (err) {
    console.error("[System] Error processing webhook queue:", err.message);
  }
}, 30 * 1000);

// ---- Start ----
const server = app.listen(PORT, () => {
  console.log(`\n  OLPAY server চলছে → http://localhost:${PORT}\n`);
});

// ---- Graceful shutdown ----
function shutdown(signal) {
  console.log(`\n  [${signal}] OLPAY server বন্ধ হচ্ছে…`);
  server.close(() => {
    console.log("  সব সংযোগ বন্ধ হয়েছে।");
    process.exit(0);
  });
  // Force-exit after 10 s if connections hang
  setTimeout(() => process.exit(1), 10_000);
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
