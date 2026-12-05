const db = require('../src/db');
const { nanoid } = require('nanoid');

async function seedMerchantFullData() {
  console.log("Seeding rich merchant demo data for QWIN SHOP...");

  const userId = 'L985ZOir8OxKs0dBRFZX2';

  // 1. Ensure user has verified KYC and active status
  await db.query(`
    UPDATE users 
    SET account_status = 'active', plan_type = 'pro', sms_credits = 500, 
        kyc_status = 'verified', referral_code = 'QWIN2026', commission_balance = 750.00,
        brand_color = '#0ea5e9'
    WHERE id = ?
  `, [userId]);

  // 2. Fetch active wallets
  const [wallets] = await db.query('SELECT id, wallet_type, number FROM wallet_numbers WHERE user_id = ?', [userId]);
  if (!wallets.length) {
    console.log("No wallets found for user! Adding wallets...");
    const types = ['bKash', 'Nagad', 'Rocket', 'Upay', 'Pocket'];
    for (const t of types) {
      await db.query('INSERT INTO wallet_numbers (id, user_id, wallet_type, account_type, number, label, status) VALUES (?, ?, ?, "personal", "01312304166", ?, "active")', [nanoid(), userId, t, `${t} Personal`]);
    }
  }

  const [activeWallets] = await db.query('SELECT id, wallet_type, number FROM wallet_numbers WHERE user_id = ?', [userId]);

  // 3. Clear old sessions for a fresh rich data set
  await db.query('DELETE FROM payment_sessions WHERE user_id = ?', [userId]);
  await db.query('DELETE FROM transactions_log WHERE session_id NOT IN (SELECT id FROM payment_sessions)');

  // 4. Create 15 realistic payment sessions across past 7 days
  const mockSessions = [
    { product: 'T-Shirt Combo (Black & White)', amt: 850, status: 'verified', trx: '9A72BCX9', sender: '01712345678', daysAgo: 0 },
    { product: 'Sneakers Air Max 90', amt: 2450, status: 'verified', trx: '7HQ892KL', sender: '01823456789', daysAgo: 0 },
    { product: 'Smart Watch Pro Ultra', amt: 1800, status: 'verified', trx: '6TY451MN', sender: '01934567890', daysAgo: 1 },
    { product: 'Cotton Polo Shirt (Navy)', amt: 650, status: 'verified', trx: '8WE902OP', sender: '01645678901', daysAgo: 1 },
    { product: 'Leather Wallet & Belt Set', amt: 1200, status: 'verified', trx: '5UI128QW', sender: '01756789012', daysAgo: 2 },
    { product: 'Wireless Earbuds TWS', amt: 1500, status: 'verified', trx: '4OP349ER', sender: '01867890123', daysAgo: 2 },
    { product: 'Gaming Mouse RGB', amt: 950, status: 'verified', trx: '3AS560TY', sender: '01978901234', daysAgo: 3 },
    { product: 'Fast Charging PowerBank 20000mAh', amt: 1650, status: 'verified', trx: '2DF781UI', sender: '01689012345', daysAgo: 4 },
    { product: 'Summer Casual Panjabi', amt: 1400, status: 'verified', trx: '1GH902OP', sender: '01790123456', daysAgo: 5 },
    { product: 'Minimalist Desk Lamp', amt: 750, status: 'verified', trx: '0JK123AS', sender: '01801234567', daysAgo: 6 },
    { product: 'Premium Sunglasses UV400', amt: 850, status: 'pending', trx: null, sender: '01712345678', daysAgo: 0 },
    { product: 'Casual Canvas Backpack', amt: 1350, status: 'pending', trx: null, sender: '01923456789', daysAgo: 0 },
    { product: 'Stainless Steel Water Bottle', amt: 550, status: 'pending', trx: null, sender: null, daysAgo: 0 },
    { product: 'Bluetooth Speaker Portable', amt: 1100, status: 'expired', trx: null, sender: null, daysAgo: 2 },
    { product: 'Phone Stand Metal Folding', amt: 350, status: 'expired', trx: null, sender: null, daysAgo: 3 }
  ];

  for (let i = 0; i < mockSessions.length; i++) {
    const s = mockSessions[i];
    const sId = 'sess_' + nanoid(16);
    const wallet = activeWallets[i % activeWallets.length];
    const valId = s.status === 'verified' ? 'VAL_' + nanoid(20) : null;
    
    await db.query(`
      INSERT INTO payment_sessions (
        id, user_id, wallet_number_id, product_name, amount, status, 
        trx_id, sender_number, val_id, created_at, expires_at, verified_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, 
        ?, ?, ?, 
        DATE_SUB(NOW(), INTERVAL ? DAY), 
        DATE_ADD(NOW(), INTERVAL 15 MINUTE), 
        ${s.status === 'verified' ? `DATE_SUB(NOW(), INTERVAL ${s.daysAgo} DAY)` : 'NULL'}
      )
    `, [sId, userId, wallet.id, s.product, s.amt, s.status, s.trx, s.sender, valId, s.daysAgo]);

    if (s.status === 'verified') {
      await db.query(`
        INSERT INTO transactions_log (id, session_id, trx_id, amount, sender_number, result, created_at)
        VALUES (?, ?, ?, ?, ?, 'verified', DATE_SUB(NOW(), INTERVAL ? DAY))
      `, [nanoid(), sId, s.trx, s.amt, s.sender, s.daysAgo]);

      // Seed webhook log for verified payments
      await db.query(`
        INSERT INTO webhook_logs (id, user_id, session_id, url, payload, response, response_status, attempt, created_at)
        VALUES (?, ?, ?, 'https://qwinshop.com/api/webhook/olpay', ?, '{"status":"OK"}', 200, 1, DATE_SUB(NOW(), INTERVAL ? DAY))
      `, [nanoid(), userId, sId, JSON.stringify({ event: 'payment.verified', session_id: sId, amount: s.amt, trx_id: s.trx }), s.daysAgo]);
    }
  }

  // 5. Seed Stored Digital Products
  await db.query('DELETE FROM stored_data WHERE user_id = ?', [userId]);
  const storedItems = [
    { label: 'Netflix Premium 1 Month UHD Key', content: 'NETFLIX-PREM-4K-9872-ABCD' },
    { label: 'Canva Pro Lifetime Invite Link', content: 'https://canva.com/brand/join?token=olpay_qwin_invite' },
    { label: 'Windows 11 Pro Retail License Key', content: 'W269N-WFGWX-YVC9B-4J6C9-T83GX' },
    { label: 'Grammarly Premium EDU Account', content: 'user_edu@qwinshop.org:SecurePass2026' }
  ];
  for (const item of storedItems) {
    await db.query('INSERT INTO stored_data (user_id, label, content, created_at) VALUES (?, ?, ?, NOW())', [userId, item.label, item.content]);
  }

  // 6. Seed Payment Links
  await db.query('DELETE FROM payment_links WHERE user_id = ?', [userId]);
  const links = [
    { title: 'T-Shirt Flash Sale ৳850', desc: 'Summer collection cotton combo', amt: 850, slug: 'tshirt-sale' },
    { title: 'Online Course Registration ৳1500', desc: 'Full-Stack Web Dev masterclass', amt: 1500, slug: 'course-pass' },
    { title: 'Custom Payment (Any Amount)', desc: 'Pay custom invoice balance', amt: null, is_fixed: 0, slug: 'custom-pay' }
  ];
  for (const l of links) {
    await db.query('INSERT INTO payment_links (user_id, title, description, amount, is_fixed_amount, slug, status, created_at) VALUES (?, ?, ?, ?, ?, ?, "active", NOW())', 
      [userId, l.title, l.desc, l.amt, l.is_fixed !== undefined ? l.is_fixed : 1, l.slug]);
  }

  // 7. Seed Team Members
  await db.query('DELETE FROM teams WHERE user_id = ?', [userId]);
  const teamMembers = [
    { name: 'Arif Hossain', email: 'arif@qwinshop.com', role: 'manager' },
    { name: 'Tanvir Ahmed', email: 'tanvir@qwinshop.com', role: 'cashier' },
    { name: 'Mahmudur Rahman', email: 'mahmud@qwinshop.com', role: 'developer' }
  ];
  for (const tm of teamMembers) {
    await db.query('INSERT INTO teams (user_id, name, email, role, created_at) VALUES (?, ?, ?, ?, NOW())', [userId, tm.name, tm.email, tm.role]);
  }

  // 8. Seed Android Devices
  await db.query('DELETE FROM devices WHERE user_id = ?', [userId]);
  const devices = [
    { name: 'Samsung Galaxy A54 5G (SIM 1: bKash, SIM 2: Nagad)', token: 'dev_tok_samsung_' + nanoid(12), status: 'active' },
    { name: 'Xiaomi Redmi Note 12 (SIM 1: Rocket, SIM 2: Upay)', token: 'dev_tok_redmi_' + nanoid(12), status: 'active' }
  ];
  for (const d of devices) {
    await db.query('INSERT INTO devices (user_id, device_name, device_token, status, last_sync) VALUES (?, ?, ?, ?, NOW())', [userId, d.name, d.token, d.status]);
  }

  // 9. Seed Automation Rules
  await db.query('DELETE FROM automation_rules WHERE user_id = ?', [userId]);
  const rules = [
    { name: 'Instant SMS Confirmation to Buyer', trigger: 'payment_verified', action: 'send_sms', payload: 'Your order is confirmed! Thank you for purchasing from QWIN SHOP.' },
    { name: 'Telegram Order Alert', trigger: 'payment_verified', action: 'webhook', payload: 'https://api.telegram.org/bot/notify' }
  ];
  for (const r of rules) {
    await db.query('INSERT INTO automation_rules (user_id, rule_name, trigger_event, action_type, action_payload, status) VALUES (?, ?, ?, ?, ?, "active")',
      [userId, r.name, r.trigger, r.action, r.payload]);
  }

  // 10. Seed Orders
  await db.query('DELETE FROM orders WHERE user_id = ?', [userId]);
  const orders = [
    { customer: 'Sabbir Ahmed', phone: '01712345678', amt: 850, status: 'delivered' },
    { customer: 'Rakibul Islam', phone: '01823456789', amt: 2450, status: 'processing' },
    { customer: 'Nusrat Jahan', phone: '01934567890', amt: 1800, status: 'shipped' },
    { customer: 'Kamrul Hasan', phone: '01645678901', amt: 650, status: 'pending_payment' }
  ];
  for (const o of orders) {
    await db.query('INSERT INTO orders (user_id, customer_name, customer_phone, amount, status, created_at) VALUES (?, ?, ?, ?, ?, NOW())',
      [userId, o.customer, o.phone, o.amt, o.status]);
  }

  // 11. Seed System Notices
  const [notices] = await db.query('SELECT id FROM notices WHERE show_on_dashboard = 1');
  if (!notices.length) {
    await db.query('INSERT INTO notices (title, message, type, show_on_dashboard, is_active) VALUES (?, ?, "info", 1, 1)', 
      ['OLPAY v2.5 রিলিজ সম্পন্ন হয়েছে', 'এখন bKash, Nagad, Rocket, Upay ও Pocket-এর ডাইনামিক QR কোড এবং অটো ভেরিফিকেশন আরও দ্রুত কাজ করছে।']);
  }

  console.log("Rich merchant demo data successfully seeded!");
  process.exit(0);
}

seedMerchantFullData().catch(err => {
  console.error("Seed error:", err);
  process.exit(1);
});
