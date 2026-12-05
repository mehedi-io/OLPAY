const express = require('express');
const router = express.Router();
const db = require('../db');
const { nanoid } = require('nanoid');

// Serve the Landing Page
router.get('/:slug', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT lp.*, u.brand_color, u.brand_logo FROM landing_pages lp JOIN users u ON lp.user_id = u.id WHERE lp.slug = ?', [req.params.slug]);
    if (rows.length === 0) return res.status(404).send('Page Not Found');

    const page = rows[0];

    // Fetch the merchant business name
    const [uRows] = await db.query('SELECT business_name FROM users WHERE id = ?', [page.user_id]);
    const merchantName = uRows.length ? uRows[0].business_name : 'Merchant';

    const html = `
    <!DOCTYPE html>
    <html lang="bn">
    <head>
      <meta property="og:title" content="${page.title} - ${merchantName}">
      <meta property="og:description" content="${page.description ? page.description.substring(0, 100) + '...' : 'Buy ' + page.title + ' securely via OLPAY.'}">
      <meta property="og:image" content="https://ui-avatars.com/api/?name=${encodeURIComponent(page.title)}&background=0ea5e9&color=fff&size=512">
      <meta property="og:url" content="https://olpay.com/p/${page.slug}">
      <meta name="twitter:card" content="summary_large_image">
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <title>${page.title} - ${merchantName}</title>
      <script src="https://cdn.tailwindcss.com"></script>
    </head>
    <body class="bg-gray-50 flex items-center justify-center min-h-screen p-4">
      <div class="max-w-md w-full bg-white rounded-2xl shadow-xl overflow-hidden border border-gray-100">
        <div class="h-32 bg-gradient-to-r from-gray-800 to-gray-900' style='background: linear-gradient(135deg, ${page.brand_color || "#0ea5e9"} 0%, #111827 100%)"></div>
        <div class="px-6 py-8 -mt-12 bg-white rounded-t-3xl relative z-10">
          <h1 class="text-3xl font-bold text-gray-800 mb-2">${page.title}</h1>
          <p class="text-gray-500 mb-6">${merchantName}</p>
          
          <div class="bg-blue-50 border border-blue-100 rounded-xl p-4 mb-6 text-center">
             <p class="text-sm text-blue-800 font-medium mb-1">Price</p>
             <p class="text-3xl font-bold text-blue-900">৳${Number(page.price).toFixed(2)}</p>
          </div>

          <p class="text-gray-700 leading-relaxed mb-8 whitespace-pre-wrap">${page.description || ''}</p>
          
          <form method="POST" action="/p/${page.slug}/buy" class="space-y-4">
             <div>
               <label class="block text-sm font-medium text-gray-700 mb-1">আপনার নাম</label>
               <input type="text" name="customer_name" required placeholder="Full Name" class="w-full p-3 border border-gray-300 rounded-xl outline-none focus:border-blue-500 bg-gray-50">
             </div>
             <div>
               <label class="block text-sm font-medium text-gray-700 mb-1">মোবাইল নাম্বার</label>
               <input type="text" name="customer_phone" required placeholder="017..." class="w-full p-3 border border-gray-300 rounded-xl outline-none focus:border-blue-500 bg-gray-50">
             </div>
             
             <button type="submit" class="w-full py-4 [${page.brand_color || "#0ea5e9"}]' style='background-color: ${page.brand_color || "#0ea5e9"}  text-white font-bold text-lg rounded-xl shadow-lg transition transform hover:-translate-y-1 mt-4">
                Order & Pay (৳${Number(page.price).toFixed(2)})
             </button>
          </form>
        </div>
      </div>
    </body>
    </html>`;

    res.send(html);
  } catch (error) {
    console.error(error);
    res.status(500).send('Server Error');
  }
});

// Process Buy Now (Create Order + Session & Redirect to Gateway)
router.post('/:slug/buy', express.urlencoded({ extended: true }), async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM landing_pages WHERE slug = ?', [req.params.slug]);
        if (rows.length === 0) return res.status(404).send('Page Not Found');
        const page = rows[0];
        
        const { customer_name, customer_phone } = req.body;
        
        // 1. Find merchant wallet
        const [wRows] = await db.query("SELECT id FROM wallet_numbers WHERE user_id = ? AND status = 'active' LIMIT 1", [page.user_id]);
        const wallet_id = null; // Let the user select

        // 2. Insert into Orders Table
        await db.query(`
          INSERT INTO orders (user_id, page_id, customer_name, customer_phone, amount, status)
          VALUES (?, ?, ?, ?, ?, 'pending_payment')
        `, [page.user_id, page.id, customer_name || 'Guest', customer_phone || 'Unknown', page.price]);
        
        // 3. Create Payment Session
        const id = nanoid();
        await db.query(`
          INSERT INTO payment_sessions (id, user_id, wallet_number_id, product_name, amount, status, expires_at)
          VALUES (?, ?, ?, ?, ?, 'pending', DATE_ADD(NOW(), INTERVAL 3 DAY))
        `, [id, page.user_id, wallet_id, page.title + ' (Order by ' + customer_name + ')', page.price]);

        res.redirect('/pay/?session=' + id);
    } catch (err) {
        console.error(err);
        res.status(500).send('Server Error');
    }
});

module.exports = router;
