const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

// Get Team Members
router.get(['/teams', '/team'], requireAuth, async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM teams WHERE user_id = ? ORDER BY created_at DESC', [req.user.id]);
    res.json({ team: rows });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});

// Add Team Member
router.post(['/teams', '/team'], requireAuth, async (req, res) => {
  try {
    const { name, email, role } = req.body;
    if (!name || !email) return res.status(400).json({ error: 'Name and Email are required' });

    await db.query('INSERT INTO teams (user_id, name, email, role) VALUES (?, ?, ?, ?)', 
      [req.user.id, name, email, role || 'manager']);
    
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});

// Delete Team Member
router.delete(['/teams/:id', '/team/:id'], requireAuth, async (req, res) => {
  try {
    await db.query('DELETE FROM teams WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});

module.exports = router;
