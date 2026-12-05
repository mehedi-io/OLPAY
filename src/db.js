const mysql = require("mysql2/promise");
require("dotenv").config();
const { DEFAULT_HOMEPAGE_CONFIG } = require("./utils/homepageConfig");

const pool = mysql.createPool({
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "root",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "olpay_new",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

async function initDB() {
  let connection;
  try {
    connection = await pool.getConnection();
    console.log("[DB] Connected to MySQL successfully.");
    const addColumnIfMissing = async (table, column, definition) => {
      const [columns] = await connection.query(
        `SELECT 1 FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?
         LIMIT 1`,
        [table, column]
      );
      if (!columns.length) {
        await connection.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
      }
    };

    // ── 1. USERS ──────────────────────────────────────────────────────────────
    await connection.query(`
      CREATE TABLE IF NOT EXISTS users (
        id VARCHAR(50) PRIMARY KEY,
        business_name VARCHAR(100) NOT NULL,
        email VARCHAR(100) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        api_key VARCHAR(100) UNIQUE NOT NULL,
        webhook_url VARCHAR(255),
        account_status VARCHAR(20) DEFAULT 'active',
        plan_type VARCHAR(50) DEFAULT 'free',
        sms_credits INT DEFAULT 0,
        referral_code VARCHAR(50) UNIQUE,
        referred_by VARCHAR(50),
        commission_balance DECIMAL(10,2) DEFAULT 0.00,
        brand_color VARCHAR(20) DEFAULT '#0ea5e9',
        brand_logo TEXT,
        kyc_status ENUM('unverified','pending','verified','rejected') DEFAULT 'unverified',
        kyc_document_url VARCHAR(500),
        kyc_submitted_at DATETIME,
        email_verified BOOLEAN DEFAULT false,
        email_verify_token VARCHAR(100),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // ── 2. WALLET NUMBERS ──────────────────────────────────────────────────────
    await connection.query(`
      CREATE TABLE IF NOT EXISTS wallet_numbers (
        id VARCHAR(50) PRIMARY KEY,
        user_id VARCHAR(50) NOT NULL,
        wallet_type VARCHAR(20) NOT NULL,
        account_type VARCHAR(20) NOT NULL,
        number VARCHAR(20) NOT NULL,
        label VARCHAR(50),
        status VARCHAR(20) DEFAULT 'active',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    // ── 3. PAYMENT SESSIONS ────────────────────────────────────────────────────
    await connection.query(`
      CREATE TABLE IF NOT EXISTS payment_sessions (
        id VARCHAR(50) PRIMARY KEY,
        user_id VARCHAR(50) NOT NULL,
        wallet_number_id VARCHAR(50),
        product_name VARCHAR(255) NOT NULL,
        amount DECIMAL(10,2) NOT NULL,
        redirect_url VARCHAR(255),
        status VARCHAR(20) DEFAULT 'pending',
        trx_id VARCHAR(50) UNIQUE,
        sender_number VARCHAR(20),
        fail_reason TEXT,
        val_id VARCHAR(100),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        expires_at DATETIME NOT NULL,
        verified_at DATETIME,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (wallet_number_id) REFERENCES wallet_numbers(id) ON DELETE SET NULL
      )
    `);

    // ── 4. TRANSACTIONS LOG ────────────────────────────────────────────────────
    await connection.query(`
      CREATE TABLE IF NOT EXISTS transactions_log (
        id VARCHAR(50) PRIMARY KEY,
        session_id VARCHAR(50),
        trx_id VARCHAR(50),
        amount DECIMAL(10,2),
        sender_number VARCHAR(20),
        result VARCHAR(30) NOT NULL,
        reason TEXT,
        raw_sms TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // ── 5. WEBHOOK LOGS ────────────────────────────────────────────────────────
    await connection.query(`
      CREATE TABLE IF NOT EXISTS webhook_logs (
        id VARCHAR(50) PRIMARY KEY,
        user_id VARCHAR(50),
        session_id VARCHAR(50),
        url VARCHAR(500),
        payload TEXT,
        response TEXT,
        response_status INT,
        attempt INT DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await addColumnIfMissing("webhook_logs", "response", "TEXT NULL");
    await connection.query(`
      CREATE TABLE IF NOT EXISTS webhook_queue (
        id VARCHAR(50) PRIMARY KEY,
        event_id VARCHAR(100) UNIQUE NOT NULL,
        user_id VARCHAR(50),
        session_id VARCHAR(50),
        url VARCHAR(500) NOT NULL,
        payload TEXT NOT NULL,
        signature VARCHAR(128) NOT NULL,
        attempts INT DEFAULT 0,
        status ENUM('pending','processing','delivered','dead') DEFAULT 'pending',
        next_attempt_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        last_error TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_webhook_queue_due (status, next_attempt_at)
      )
    `);

    // ── 6. ADMINS ──────────────────────────────────────────────────────────────
    await connection.query(`
      CREATE TABLE IF NOT EXISTS admins (
        id VARCHAR(50) PRIMARY KEY,
        username VARCHAR(50) UNIQUE NOT NULL,
        email VARCHAR(100) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        full_name VARCHAR(100),
        role VARCHAR(20) DEFAULT 'admin',
        permissions TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        last_login DATETIME
      )
    `);
    await addColumnIfMissing("admins", "role", "VARCHAR(20) DEFAULT 'admin'");
    await addColumnIfMissing("admins", "permissions", "TEXT");

    // ── 7. SUPPORT TICKETS ─────────────────────────────────────────────────────
    await connection.query(`
      CREATE TABLE IF NOT EXISTS support_tickets (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id VARCHAR(50) NOT NULL,
        subject VARCHAR(255) NOT NULL,
        message TEXT NOT NULL,
        status ENUM('open','closed') DEFAULT 'open',
        admin_reply TEXT DEFAULT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    // ── 8. PRICING PLANS ───────────────────────────────────────────────────────
    await connection.query(`
      CREATE TABLE IF NOT EXISTS pricing_plans (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        price DECIMAL(10,2) NOT NULL,
        discount_price DECIMAL(10,2) DEFAULT NULL,
        monthly_trx_limit INT DEFAULT -1,
        wallet_limit INT DEFAULT 3,
        features TEXT,
        is_active BOOLEAN DEFAULT true,
        sort_order INT DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // ── 9. SMS PACKAGES ────────────────────────────────────────────────────────
    await connection.query(`
      CREATE TABLE IF NOT EXISTS sms_packages (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        credits INT NOT NULL,
        price DECIMAL(10,2) NOT NULL,
        discount_price DECIMAL(10,2) DEFAULT NULL,
        is_active BOOLEAN DEFAULT true,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // ── 10. GLOBAL SETTINGS ────────────────────────────────────────────────────
    await connection.query(`
      CREATE TABLE IF NOT EXISTS global_settings (
        setting_key VARCHAR(100) PRIMARY KEY,
        setting_value TEXT,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);

    // ── 11. NOTICES / ANNOUNCEMENTS ────────────────────────────────────────────
    await connection.query(`
      CREATE TABLE IF NOT EXISTS notices (
        id INT AUTO_INCREMENT PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        message TEXT NOT NULL,
        type ENUM('info','warning','success','danger') DEFAULT 'info',
        show_on_homepage BOOLEAN DEFAULT false,
        show_on_dashboard BOOLEAN DEFAULT true,
        is_active BOOLEAN DEFAULT true,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // ── 12. WITHDRAWALS ────────────────────────────────────────────────────────
    await connection.query(`
      CREATE TABLE IF NOT EXISTS withdrawals (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id VARCHAR(50) NOT NULL,
        amount DECIMAL(10,2) NOT NULL,
        method VARCHAR(50) NOT NULL,
        account_info VARCHAR(255) NOT NULL,
        status ENUM('pending','completed','rejected') DEFAULT 'pending',
        admin_note TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    // ── 13. DEVICES ────────────────────────────────────────────────────────────
    await connection.query(`
      CREATE TABLE IF NOT EXISTS devices (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id VARCHAR(50) NOT NULL,
        device_name VARCHAR(100),
        device_token VARCHAR(255),
        status VARCHAR(20) DEFAULT 'active',
        last_sync DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    // ── 14. TEAMS ──────────────────────────────────────────────────────────────
    await connection.query(`
      CREATE TABLE IF NOT EXISTS teams (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id VARCHAR(50) NOT NULL,
        name VARCHAR(100),
        email VARCHAR(100),
        role VARCHAR(50) DEFAULT 'manager',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    // ── 15. AUTOMATION RULES ───────────────────────────────────────────────────
    await connection.query(`
      CREATE TABLE IF NOT EXISTS automation_rules (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id VARCHAR(50) NOT NULL,
        rule_name VARCHAR(100),
        trigger_event VARCHAR(50),
        action_type VARCHAR(50),
        action_payload TEXT,
        status VARCHAR(20) DEFAULT 'active',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    // ── 16. LANDING PAGES ──────────────────────────────────────────────────────
    await connection.query(`
      CREATE TABLE IF NOT EXISTS landing_pages (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id VARCHAR(50) NOT NULL,
        title VARCHAR(255),
        slug VARCHAR(100) UNIQUE,
        price DECIMAL(10,2),
        description TEXT,
        is_active BOOLEAN DEFAULT true,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    // ── 17. ORDERS ─────────────────────────────────────────────────────────────
    await connection.query(`
      CREATE TABLE IF NOT EXISTS orders (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id VARCHAR(50) NOT NULL,
        page_id INT,
        customer_name VARCHAR(100),
        customer_phone VARCHAR(50),
        amount DECIMAL(10,2),
        status VARCHAR(50) DEFAULT 'pending',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    // ── 18. PASSWORD RESETS ────────────────────────────────────────────────────
    await connection.query(`
      CREATE TABLE IF NOT EXISTS password_resets (
        email VARCHAR(100) PRIMARY KEY,
        token VARCHAR(100) NULL,
        token_hash CHAR(64) NULL,
        expires_at DATETIME NULL,
        used_at DATETIME NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await addColumnIfMissing("password_resets", "token_hash", "CHAR(64) NULL");
    await addColumnIfMissing("password_resets", "expires_at", "DATETIME NULL");
    await addColumnIfMissing("password_resets", "used_at", "DATETIME NULL");

    await connection.query(`
      CREATE TABLE IF NOT EXISTS sms_receipts (
        id VARCHAR(50) PRIMARY KEY,
        user_id VARCHAR(50) NOT NULL,
        request_hash CHAR(64) NOT NULL UNIQUE,
        received_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    // ── PAYMENT INTEGRITY INDEXES ────────────────────────────────────────────
    const [trxIndexes] = await connection.query(`
      SELECT DISTINCT INDEX_NAME
      FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'payment_sessions'
        AND COLUMN_NAME = 'trx_id'
        AND NON_UNIQUE = 0
    `);
    if (trxIndexes.length === 0) {
      const [duplicates] = await connection.query(`
        SELECT trx_id
        FROM payment_sessions
        WHERE trx_id IS NOT NULL
        GROUP BY trx_id
        HAVING COUNT(*) > 1
        LIMIT 1
      `);
      if (duplicates.length > 0) {
        throw new Error("Duplicate verified transaction IDs exist; clean them before enabling the unique payment constraint.");
      }
      await connection.query("ALTER TABLE payment_sessions ADD UNIQUE INDEX uq_payment_sessions_trx_id (trx_id)");
    }

    const [lookupIndexes] = await connection.query(`
      SELECT INDEX_NAME
      FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'payment_sessions'
        AND INDEX_NAME = 'idx_payment_sessions_sms_match'
      LIMIT 1
    `);
    if (lookupIndexes.length === 0) {
      await connection.query(`
        ALTER TABLE payment_sessions
        ADD INDEX idx_payment_sessions_sms_match (user_id, status, amount, sender_number, expires_at)
      `);
    }

    // ── 19. SYSTEM LOGS ────────────────────────────────────────────────────────
    await connection.query(`
      CREATE TABLE IF NOT EXISTS system_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        level ENUM('info','warning','error') DEFAULT 'info',
        event_type VARCHAR(100),
        details TEXT,
        user_id VARCHAR(50),
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // ── SEED DEFAULT SETTINGS ──────────────────────────────────────────────────
    const defaultSettings = [
      ['site_name', 'OLPAY'],
      ['site_tagline', 'Smart Payments — Better Business'],
      ['maintenance_mode', 'false'],
      ['homepage_stats_live', 'true'],
      ['homepage_popup_enabled', 'false'],
      ['homepage_popup_message', ''],
      ['platform_fee_percent', '0'],
      ['min_deposit_amount', '100'],
      ['support_email', ''],
      ['support_whatsapp', ''],
      ['homepage_hero_eyebrow', '৭৫০+ ব্যবসা ব্যবহার করছে'],
      ['homepage_hero_title', 'আপনার নিজের bKash, Nagad নাম্বারেই টাকা আসুক — ভেরিফিকেশন আমরা করি।'],
      ['homepage_hero_description', 'কাস্টমার personal, agent বা merchant যেকোনো নাম্বারে পাঠাক, OLPAY amount, session আর duplicate TrxID মিলিয়ে অর্ডার অটো কনফার্ম করে। Screenshot দেখে ম্যানুয়াল চেক করার দরকার নেই।'],
      ['homepage_hero_note', 'কার্ড লাগবে না · সেটআপ সহায়তা ফ্রি · Per-transaction ফি নেই'],
      ['homepage_app_title', 'OLPAY SMS Verifier — মোবাইল থেকেই স্বয়ংক্রিয় পেমেন্ট ভেরিফিকেশন'],
      ['homepage_footer_email', 'hello@olpay.example'],
      ['homepage_footer_copyright', '© ২০২৬ OLPAY। সর্বস্বত্ব সংরক্ষিত।'],
      ['homepage_config', JSON.stringify(DEFAULT_HOMEPAGE_CONFIG)],
    ];
    for (const [k, v] of defaultSettings) {
      await connection.query(
        `INSERT IGNORE INTO global_settings (setting_key, setting_value) VALUES (?, ?)`,
        [k, v]
      );
    }

    
    // ── MIGRATION COLUMNS FOR EXISTING TABLES ─────────────────────────────────
    const alterColumns = [
      ["users", "account_status", "VARCHAR(20) DEFAULT 'active'"],
      ["users", "plan_type", "VARCHAR(50) DEFAULT 'free'"],
      ["users", "sms_credits", "INT DEFAULT 0"],
      ["users", "referral_code", "VARCHAR(50)"],
      ["users", "referred_by", "VARCHAR(50)"],
      ["users", "commission_balance", "DECIMAL(10,2) DEFAULT 0.00"],
      ["users", "brand_color", "VARCHAR(20) DEFAULT '#0ea5e9'"],
      ["users", "brand_logo", "TEXT"],
      ["users", "kyc_status", "ENUM('unverified','pending','verified','rejected') DEFAULT 'unverified'"],
      ["users", "kyc_document_url", "VARCHAR(500)"],
      ["users", "kyc_submitted_at", "DATETIME"],
      ["users", "kyc_rejection_reason", "TEXT"],
      ["users", "email_verified", "BOOLEAN DEFAULT false"],
      ["users", "email_verify_token", "VARCHAR(100)"],
      ["payment_sessions", "val_id", "VARCHAR(50) NULL AFTER redirect_url"],
      ["wallet_numbers", "custom_qr_url", "TEXT NULL AFTER label"]
    ];
    for (const [table, column, definition] of alterColumns) {
      await addColumnIfMissing(table, column, definition);
    }

    await connection.query(`
      CREATE TABLE IF NOT EXISTS kyc_submissions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id VARCHAR(50) NOT NULL,
        document_type VARCHAR(30) NOT NULL,
        status ENUM('pending','verified','rejected') NOT NULL DEFAULT 'pending',
        document_url TEXT NOT NULL,
        rejection_reason TEXT,
        submitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_kyc_submissions_user_submitted (user_id, submitted_at),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);
    await addColumnIfMissing("kyc_submissions", "rejection_reason", "TEXT");
    await connection.query(`
      INSERT INTO kyc_submissions (user_id, document_type, status, document_url, submitted_at)
      SELECT id, 'legacy', kyc_status, kyc_document_url, COALESCE(kyc_submitted_at, created_at, NOW())
      FROM users
      WHERE kyc_status IN ('pending', 'verified', 'rejected')
        AND kyc_document_url IS NOT NULL
        AND NOT EXISTS (
          SELECT 1 FROM kyc_submissions WHERE kyc_submissions.user_id = users.id
        )
    `);

    connection.release();
    console.log("[DB] All tables initialised.");
  } catch (error) {
    console.error("[DB] Init Error:", error.message);
    if (connection) connection.release();
  }
}

initDB();

module.exports = pool;
