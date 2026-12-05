const db = require('../db');

/**
 * Triggers automation rules based on a specific event.
 * @param {string} triggerEvent - The event name (e.g. 'payment_success', 'payment_failed')
 * @param {Object} user - The merchant user object
 * @param {Object} session - The payment session object
 */
async function executeAutomation(triggerEvent, user, session) {
  try {
    // 1. Fetch rules for this user matching the trigger event
    const [rules] = await db.query(
      'SELECT * FROM automation_rules WHERE user_id = ? AND trigger_event = ?', 
      [user.id, triggerEvent]
    );

    if (rules.length === 0) return; // No rules defined

    for (const rule of rules) {
      let payload = {};
      try {
        payload = JSON.parse(rule.action_payload);
      } catch(e) {}

      // 2. Resolve variables in message (e.g. {{customer_name}}, {{amount}})
      let msg = payload.message || '';
      msg = msg.replace(/{{amount}}/g, session.amount);
      msg = msg.replace(/{{trx_id}}/g, session.trx_id || 'N/A');
      msg = msg.replace(/{{product_name}}/g, session.product_name || 'Product');
      
      // If we have an order linked, we could get customer_name and customer_phone
      let customerPhone = session.sender_number; // Default to sender number
      
      const [oRows] = await db.query('SELECT customer_name, customer_phone FROM orders WHERE page_id IS NOT NULL AND amount = ? AND status IN ("pending_payment", "processing", "shipped", "delivered") ORDER BY created_at DESC LIMIT 1', [session.amount]);
      if (oRows.length > 0) {
         msg = msg.replace(/{{customer_name}}/g, oRows[0].customer_name);
         if (oRows[0].customer_phone) {
             customerPhone = oRows[0].customer_phone;
         }
      } else {
         msg = msg.replace(/{{customer_name}}/g, 'Customer');
      }

      // Check Digital Products (Stored Data)
      if (triggerEvent === 'payment_success') {
          // If the product name matches a stored data label, attach it
          const [dRows] = await db.query('SELECT content FROM stored_data WHERE user_id = ? AND label = ? LIMIT 1', [user.id, session.product_name]);
          if(dRows.length > 0) {
              msg += '\n\nYour Product: ' + dRows[0].content;
          }
      }

      // 3. Execute Action
      if (rule.action_type === 'send_sms') {
         // Log the SMS sending action
         console.log(`[Automation] Sending SMS to ${customerPhone}: ${msg}`);
         // Here we would deduct SMS credits from user and hit an SMS gateway
         await db.query('UPDATE users SET sms_credits = GREATEST(sms_credits - 1, 0) WHERE id = ? AND sms_credits > 0', [user.id]);
      } else if (rule.action_type === 'send_email') {
         console.log(`[Automation] Sending Email for session ${session.id}: ${msg}`);
      }
    }

  } catch (err) {
    console.error('[Automation Error]', err);
  }
}

module.exports = { executeAutomation };
