const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { nanoid } = require('nanoid');

// Get Billing Info & Available Plans
router.get('/billing', requireAuth, async (req, res) => {
  try {
    const [rows] = await db.query('SELECT plan_type, sms_credits FROM users WHERE id = ?', [req.user.id]);
    const [plans] = await db.query('SELECT * FROM pricing_plans WHERE is_active = 1 ORDER BY sort_order ASC, price ASC');
    const [smsPackages] = await db.query('SELECT * FROM sms_packages WHERE is_active = 1 ORDER BY price ASC');
    res.json({ billing: rows[0], plans, smsPackages });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});

// Create Plan Upgrade Payment Checkout
router.post('/upgrade-checkout', requireAuth, async (req, res) => {
  try {
    const { plan_id } = req.body;
    if (!plan_id) return res.status(400).json({ error: 'Plan required' });

    const [plans] = await db.query('SELECT * FROM pricing_plans WHERE id = ? AND is_active = 1', [plan_id]);
    if (plans.length === 0) return res.status(404).json({ error: 'Plan not found' });
    const plan = plans[0];
    const amount = plan.discount_price || plan.price;

    let adminId = process.env.ADMIN_MERCHANT_ID;
    if (!adminId) {
      const [adminRows] = await db.query("SELECT id FROM users ORDER BY created_at ASC LIMIT 1");
      adminId = adminRows.length > 0 ? adminRows[0].id : req.user.id;
    }

    const sessionId = nanoid();
    const productMeta = `PLAN:${plan.name.toLowerCase()}|BUYER:${req.user.id}`;

    await db.query(`
      INSERT INTO payment_sessions (id, user_id, wallet_number_id, product_name, amount, status, expires_at)
      VALUES (?, ?, NULL, ?, ?, 'pending', DATE_ADD(NOW(), INTERVAL 1 DAY))
    `, [sessionId, adminId, productMeta, amount]);

    res.json({ success: true, payment_url: `/pay/?session=${sessionId}` });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});

// Create SMS Credits Checkout
router.post('/buy-sms-checkout', requireAuth, async (req, res) => {
  try {
    const { package_id } = req.body;
    if (!package_id) return res.status(400).json({ error: 'Package required' });

    const [pkgs] = await db.query('SELECT * FROM sms_packages WHERE id = ? AND is_active = 1', [package_id]);
    if (pkgs.length === 0) return res.status(404).json({ error: 'Package not found' });
    const pkg = pkgs[0];
    const amount = pkg.discount_price || pkg.price;

    let adminId = process.env.ADMIN_MERCHANT_ID;
    if (!adminId) {
      const [adminRows] = await db.query("SELECT id FROM users ORDER BY created_at ASC LIMIT 1");
      adminId = adminRows.length > 0 ? adminRows[0].id : req.user.id;
    }

    const sessionId = nanoid();
    const productMeta = `SMS:${pkg.credits}|BUYER:${req.user.id}`;

    await db.query(`
      INSERT INTO payment_sessions (id, user_id, wallet_number_id, product_name, amount, status, expires_at)
      VALUES (?, ?, NULL, ?, ?, 'pending', DATE_ADD(NOW(), INTERVAL 1 DAY))
    `, [sessionId, adminId, productMeta, amount]);

    res.json({ success: true, payment_url: `/pay/?session=${sessionId}` });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});

module.exports = router;
