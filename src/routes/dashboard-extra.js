const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { nanoid } = require('nanoid');

// Get Customers (Unique senders who have verified payments)
router.get('/customers', requireAuth, async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT 
        sender_number as phone, 
        COUNT(*) as total_orders, 
        SUM(amount) as total_spent, 
        MAX(verified_at) as last_payment 
      FROM payment_sessions 
      WHERE user_id = ? AND status = 'verified' AND sender_number IS NOT NULL
      GROUP BY sender_number
      ORDER BY last_payment DESC
    `, [req.user.id]);
    res.json({ customers: rows });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});

// Create Manual Payment Link (Invoice)
router.post('/payment-links', requireAuth, async (req, res) => {
  try {
    const { amount, product_name } = req.body;
    if (!amount || !product_name) return res.status(400).json({ error: 'Missing fields' });

    const id = nanoid();
    // Leave wallet_number_id NULL so the user can choose their preferred MFS gateway
    const wallet_id = null;

    await db.query(`
      INSERT INTO payment_sessions (id, user_id, wallet_number_id, product_name, amount, status, expires_at)
      VALUES (?, ?, ?, ?, ?, 'pending', DATE_ADD(NOW(), INTERVAL 3 DAY))
    `, [id, req.user.id, wallet_id, product_name, amount]);

    res.json({ success: true, link: `http://${req.headers.host}/pay/?session=${id}` });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});

// Get Payment Links
router.get('/payment-links', requireAuth, async (req, res) => {
    try {
      const [rows] = await db.query(`
        SELECT id, product_name, amount, status, created_at 
        FROM payment_sessions 
        WHERE user_id = ? AND redirect_url IS NULL
        ORDER BY created_at DESC LIMIT 50
      `, [req.user.id]);
      res.json({ links: rows });
    } catch (error) {
      console.error(error);
      res.status(500).json({ error: 'server_error' });
    }
  });


// --- SaaS Internal Billing Checkout ---
router.post('/billing/checkout', requireAuth, async (req, res) => {
  try {
    const { product_name, amount, plan_type, sms_credits } = req.body;
    if (!amount || !product_name) return res.status(400).json({ error: 'Missing fields' });

    // For a real SaaS, ADMIN_MERCHANT_ID should be your actual Merchant Account ID in the system.
    // For demo purposes, we will use a dummy admin ID or just the first user created.
    let adminId = process.env.ADMIN_MERCHANT_ID;
    if(!adminId) {
      const [adminRows] = await require('../db').query("SELECT id FROM users ORDER BY created_at ASC LIMIT 1");
      adminId = adminRows.length > 0 ? adminRows[0].id : req.user.id;
    }

    const id = require('nanoid').nanoid();
    
    // We encode the buyer's requested upgrade in the redirect_url or a special column.
    // Since we don't have metadata column, we'll store a JSON string in product_name:
    const metaStr = product_name + " (Buyer: " + req.user.id + ")";

    await require('../db').query(`
      INSERT INTO payment_sessions (id, user_id, wallet_number_id, product_name, amount, status, expires_at)
      VALUES (?, ?, NULL, ?, ?, 'pending', DATE_ADD(NOW(), INTERVAL 1 DAY))
    `, [id, adminId, metaStr, amount]);

    res.json({ success: true, link: `http://${req.headers.host}/pay/?session=${id}` });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});


// --- Support Tickets ---
router.get('/tickets', requireAuth, async (req, res) => {
  try {
    const [tickets] = await require('../db').query("SELECT * FROM support_tickets WHERE user_id = ? ORDER BY id DESC", [req.user.id]);
    res.json({ tickets });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'server_error' });
  }
});

router.post('/tickets', requireAuth, async (req, res) => {
  try {
    const { subject, message } = req.body;
    if(!subject || !message) return res.status(400).json({ error: 'Missing fields' });
    await require('../db').query("INSERT INTO support_tickets (user_id, subject, message) VALUES (?, ?, ?)", [req.user.id, subject, message]);
    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'server_error' });
  }
});

module.exports = router;
