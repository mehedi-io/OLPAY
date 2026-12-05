const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

// Get Rules
router.get('/rules', requireAuth, async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM automation_rules WHERE user_id = ? ORDER BY created_at DESC', [req.user.id]);
    // parse JSON payloads
    rows.forEach(r => {
        try { r.action_payload = JSON.parse(r.action_payload); } catch(e) {}
    });
    res.json({ rules: rows });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});

// Create Rule
router.post('/rules', requireAuth, async (req, res) => {
  try {
    const { rule_name, trigger_event, action_type, message } = req.body;
    if (!rule_name || !message) return res.status(400).json({ error: 'Name and Message are required' });

    const payload = JSON.stringify({ message });

    await db.query('INSERT INTO automation_rules (user_id, rule_name, trigger_event, action_type, action_payload) VALUES (?, ?, ?, ?, ?)', 
      [req.user.id, rule_name, trigger_event, action_type, payload]);
    
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});

// Delete Rule
router.delete('/rules/:id', requireAuth, async (req, res) => {
  try {
    await db.query('DELETE FROM automation_rules WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});

module.exports = router;
