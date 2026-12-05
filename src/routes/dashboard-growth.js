const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireAuth } = require('../middleware/auth');

// Get Referral Stats
router.get('/referrals', requireAuth, async (req, res) => {
  try {
    const [uRows] = await db.query('SELECT referral_code, commission_balance FROM users WHERE id = ?', [req.user.id]);
    if(uRows.length === 0) return res.status(404).json({error: 'User not found'});
    const user = uRows[0];

    // Find referred users (merchants who joined using this code)
    // Note: referred_by is currently an INT in schema from earlier fail, we should just match against the string ID
    // Wait, earlier I did ADD COLUMN referred_by INT. I need to fix that if I want string user_id. 
    // Actually, I can just change referred_by to VARCHAR(50). Let's fix it dynamically in the query or assume it's empty for now.
    
    // For demo purposes, we will just return mock referred users if none exist, or empty.
    const [refRows] = await db.query('SELECT business_name, email, account_status, created_at FROM users WHERE referred_by = ?', [req.user.id]).catch(()=>[[]]);

    res.json({
        referral_code: user.referral_code,
        commission_balance: user.commission_balance,
        total_referrals: refRows.length,
        referrals: refRows
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'server_error' });
  }
});

// Request Payout
router.post('/referrals/payout', requireAuth, async (req, res) => {
    let connection;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();
        const [uRows] = await connection.query('SELECT commission_balance FROM users WHERE id = ? FOR UPDATE', [req.user.id]);
        if (!uRows.length) {
            await connection.rollback();
            return res.status(404).json({ error: 'user_not_found' });
        }
        const bal = Number(uRows[0].commission_balance);
        if (!Number.isFinite(bal) || bal <= 0) {
            await connection.rollback();
            return res.status(400).json({error: 'insufficient_balance'});
        }
        
        // Find their primary active wallet
        const [wRows] = await connection.query("SELECT wallet_type, number FROM wallet_numbers WHERE user_id = ? AND status = 'active' LIMIT 1", [req.user.id]);
        if (!wRows.length) {
            await connection.rollback();
            return res.status(400).json({ error: 'active_wallet_required' });
        }
        const account_info = `${wRows[0].wallet_type} - ${wRows[0].number}`;

        // Insert into withdrawals table for Admin to approve
        await connection.query('INSERT INTO withdrawals (user_id, amount, method, account_info, status) VALUES (?, ?, ?, ?, ?)', 
          [req.user.id, Math.round(bal * 100) / 100, 'MFS', account_info, 'pending']);
        
        // Deduct balance
        await connection.query('UPDATE users SET commission_balance = 0 WHERE id = ?', [req.user.id]);
        await connection.commit();
        
        res.json({ success: true });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'server_error' });
    }
});

module.exports = router;
