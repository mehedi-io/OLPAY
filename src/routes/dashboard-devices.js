const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

// Get Connected Devices
router.get('/devices', requireAuth, async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM devices WHERE user_id = ? ORDER BY last_sync DESC', [req.user.id]);
    res.json({ devices: rows });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});

// Mock: Link a New Device
router.post('/devices', requireAuth, async (req, res) => {
  try {
    const { device_name } = req.body;
    if (!device_name) return res.status(400).json({ error: 'Device name is required' });

    await db.query('INSERT INTO devices (user_id, device_name, status) VALUES (?, ?, ?)', 
      [req.user.id, device_name, 'active']);
    
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});

// Unlink (Delete) a Device
router.delete('/devices/:id', requireAuth, async (req, res) => {
  try {
    await db.query('DELETE FROM devices WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});

module.exports = router;
