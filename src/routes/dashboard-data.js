const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

// Get Stored Data
router.get('/stored-data', requireAuth, async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM stored_data WHERE user_id = ? ORDER BY created_at DESC', [req.user.id]);
    res.json({ data: rows });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});

// Add Stored Data
router.post('/stored-data', requireAuth, async (req, res) => {
  try {
    const { label, content } = req.body;
    if (!label || !content) return res.status(400).json({ error: 'Label and Content required' });

    await db.query('INSERT INTO stored_data (user_id, label, content) VALUES (?, ?, ?)', 
      [req.user.id, label, content]);
    
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});

// Delete Stored Data
router.delete('/stored-data/:id', requireAuth, async (req, res) => {
  try {
    await db.query('DELETE FROM stored_data WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});

module.exports = router;
