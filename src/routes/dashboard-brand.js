const express = require('express');
const router = express.Router();
const fs = require('fs');
const path = require('path');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

router.get('/brand', requireAuth, async (req, res) => {
  try {
    const [rows] = await db.query('SELECT brand_color, brand_logo FROM users WHERE id = ?', [req.user.id]);
    res.json({ brand: rows[0] });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});

router.post('/brand', requireAuth, async (req, res) => {
  try {
    let { brand_color, brand_logo } = req.body;

    if (brand_logo && typeof brand_logo === 'string' && brand_logo.startsWith('data:image')) {
      const matches = brand_logo.match(/^data:image\/([a-zA-Z0-9]+);base64,(.+)$/);
      if (matches) {
        const ext = matches[1] === 'jpeg' ? 'jpg' : matches[1];
        const buffer = Buffer.from(matches[2], 'base64');
        const fileName = `logo_${req.user.id}_${Date.now()}.${ext}`;
        const uploadsDir = path.join(__dirname, '../../public/uploads/logos');
        if (!fs.existsSync(uploadsDir)) {
          fs.mkdirSync(uploadsDir, { recursive: true });
        }
        fs.writeFileSync(path.join(uploadsDir, fileName), buffer);
        brand_logo = `/uploads/logos/${fileName}`;
      }
    }

    await db.query('UPDATE users SET brand_color = ?, brand_logo = ? WHERE id = ?', 
      [brand_color || '#0ea5e9', brand_logo || null, req.user.id]);

    res.json({ success: true, brand_logo: brand_logo || null });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});

module.exports = router;
