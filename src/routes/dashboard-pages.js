const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const { nanoid } = require('nanoid');

// Get Landing Pages
router.get('/pages', requireAuth, async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM landing_pages WHERE user_id = ? ORDER BY created_at DESC', [req.user.id]);
    res.json({ pages: rows });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});

// Create Landing Page
router.post('/pages', requireAuth, async (req, res) => {
  try {
    const { title, slug, price, description } = req.body;
    if (!title || !price) return res.status(400).json({ error: 'Title and Price are required' });

    // clean slug or generate one
    const safeSlug = (slug || title).toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + nanoid(4);

    await db.query('INSERT INTO landing_pages (user_id, title, slug, price, description) VALUES (?, ?, ?, ?, ?)', 
      [req.user.id, title, safeSlug, price, description || '']);
    
    res.json({ success: true, slug: safeSlug });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});

// Delete Landing Page
router.delete('/pages/:id', requireAuth, async (req, res) => {
  try {
    await db.query('DELETE FROM landing_pages WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    res.json({ success: true });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});

module.exports = router;
