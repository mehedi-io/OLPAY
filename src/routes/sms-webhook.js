const express = require('express');
const router = express.Router();
const db = require('../db');
const { nanoid } = require('nanoid');
const { dispatchVerifiedWebhook } = require('../utils/webhookDispatcher');

router.post('/receiver', async (req, res) => {
    try {
        const apiKey = req.headers['x-api-key'];
        if (!apiKey) return res.status(401).json({ error: "Missing API Key" });

        const [uRows] = await db.query('SELECT id, webhook_url, kyc_status FROM users WHERE api_key = ?', [apiKey]);
        if (uRows.length === 0) return res.status(401).json({ error: "Invalid API Key" });
        const user = uRows[0];
        if (user.kyc_status !== 'verified') {
            return res.status(403).json({ error: "KYC verification is required before using merchant features." });
        }

        const { sender, message } = req.body;
        if (!sender || !message) return res.status(400).json({ error: "Invalid payload" });

        console.log(`[SMS Webhook] Received SMS for user ${user.id} from ${sender}`);

        let trxId = null;
        let amount = null;
        let customerNumber = null;

        const trxMatch = message.match(/(?:TrxID|TxnId)\s*[:\-]?\s*([A-Z0-9]+)/i);
        if (trxMatch) trxId = trxMatch[1];

        const amountMatch = message.match(/(?:Tk|Amount)\s*[:\-]?\s*([0-9,\.]+)/i);
        if (amountMatch) amount = parseFloat(amountMatch[1].replace(/,/g, ''));

        const numMatch = message.match(/from\s+(01[0-9]{9})/i) || message.match(/(01[0-9]{9})/);
        if (numMatch) customerNumber = numMatch[1];

        if (amount) {
            console.log(`[SMS Webhook] Parsed TrxID: ${trxId}, Amount: ${amount}, Customer: ${customerNumber}`);
            
            await db.query(`INSERT INTO transactions_log (id, session_id, trx_id, amount, sender_number, raw_sms, result, created_at)
                            VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`,
                           [nanoid(), null, trxId, amount, customerNumber, message, 'sms_received']);

            // Find session by exact amount and sender number when available.
            let query = `SELECT id FROM payment_sessions WHERE user_id = ? AND status IN ('pending', 'processing') AND amount = ?`;
            let params = [user.id, amount];

            if (customerNumber) {
                query += ` AND sender_number = ?`;
                params.push(customerNumber);
            }
            query += ` LIMIT 1`;

            const [pRows] = await db.query(query, params);

            if (pRows.length > 0) {
                const sessionId = pRows[0].id;
                const verifiedTrxId = trxId || 'SMS_VERIFIED';
                await db.query(`UPDATE payment_sessions
                                SET status = 'verified', trx_id = ?, verified_at = NOW()
                                WHERE id = ?`, [verifiedTrxId, sessionId]);
                await db.query(`UPDATE transactions_log SET session_id = ?, result = 'verified' WHERE raw_sms = ?`,
                               [sessionId, message]);

                const [sessionRows] = await db.query("SELECT * FROM payment_sessions WHERE id = ?", [sessionId]);
                if (sessionRows[0]) {
                    dispatchVerifiedWebhook(user, sessionRows[0]).catch((error) => {
                        console.error('[SMS Webhook] Merchant webhook failed:', error.message);
                    });
                }

                console.log(`[SMS Webhook] Session ${sessionId} VERIFIED via SMS!`);
            } else {
                console.log(`[SMS Webhook] No pending session found matching amount/number.`);
            }
        }

        res.json({ success: true, parsed: { trxId, amount, customerNumber } });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "server_error" });
    }
});

module.exports = router;
