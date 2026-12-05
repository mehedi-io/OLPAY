const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

// Get Orders
router.get('/orders', requireAuth, async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT o.*, p.title as product_name 
      FROM orders o 
      LEFT JOIN landing_pages p ON o.page_id = p.id
      WHERE o.user_id = ? 
      ORDER BY o.created_at DESC
    `, [req.user.id]);
    res.json({ orders: rows });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});

// Update Order Status
router.patch('/orders/:id/status', requireAuth, async (req, res) => {
  try {
    const { status } = req.body;
    await db.query('UPDATE orders SET status = ? WHERE id = ? AND user_id = ?', 
      [status, req.params.id, req.user.id]);
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});

module.exports = router;
