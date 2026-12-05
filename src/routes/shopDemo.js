/**
 * Simulated Merchant Website (Demo Store)
 * This shows how a real merchant integrates OLPAY into their Node.js/PHP website.
 */
const express = require("express");
const db = require("../db");

const router = express.Router();
router.use(express.urlencoded({ extended: true }));

const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
}[char]));

function getPublicBaseUrl(req) {
  return String(process.env.PUBLIC_BASE_URL || `${req.protocol}://${req.get("host")}`).replace(/\/+$/, "");
}

// Use a KYC-approved merchant with an active wallet for the demo checkout.
async function getDemoMerchant() {
  const [user_rows] = await db.query(`
    SELECT u.id, u.api_key, u.business_name
    FROM users u
    WHERE u.email != 'demo@olpay.local'
      AND u.account_status = 'active'
      AND u.kyc_status = 'verified'
      AND EXISTS (
        SELECT 1 FROM wallet_numbers w
        WHERE w.user_id = u.id AND w.status = 'active'
      )
    ORDER BY u.created_at DESC
    LIMIT 1
  `);
  return user_rows[0] || null;
}

// ─── 1. MERCHANT'S STOREFRONT (The Shop Page) ─────────────────────────────
router.get("/", async (req, res) => {
  const merchant = await getDemoMerchant();
  if (!merchant) {
    return res.status(503).send(`
      <!DOCTYPE html><html lang="en"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
      <title>Demo shop unavailable</title>
      <body style="font-family:system-ui,sans-serif;background:#f4f7fb;color:#17243a;padding:48px 20px;text-align:center">
        <main style="max-width:520px;margin:auto;padding:32px;background:#fff;border:1px solid #e3e9f2;border-radius:16px">
          <h1>Demo shop is not ready yet</h1>
          <p>Verify a merchant account and add an active payment wallet before trying the demo checkout.</p>
          <a href="/dashboard/" style="color:#174ea6;font-weight:700">Return to dashboard</a>
        </main>
      </body></html>
    `);
  }

  res.send(`
  <!DOCTYPE html>
  <html lang="bn">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Demo Merchant Shop</title>
    <style>
      body { font-family: 'Segoe UI', sans-serif; background: #f3f4f6; margin: 0; padding: 20px; }
      .container { max-width: 900px; margin: 0 auto; }
      .header { display: flex; justify-content: space-between; align-items: center; background: white; padding: 20px; border-radius: 10px; margin-bottom: 20px; box-shadow: 0 2px 10px rgba(0,0,0,0.05); }
      .products { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 20px; }
      .product-card { background: white; border-radius: 10px; padding: 15px; box-shadow: 0 2px 10px rgba(0,0,0,0.05); text-align: center; }
      .product-card img { max-width: 100%; border-radius: 5px; height: 150px; object-fit: cover; }
      .price { font-size: 20px; font-weight: bold; color: #0284c7; margin: 10px 0; }
      .btn { background: #0284c7; color: white; border: none; padding: 10px 15px; border-radius: 5px; cursor: pointer; width: 100%; font-weight: bold; }
      .btn:hover { background: #0369a1; }
      .cart-box { background: white; padding: 20px; border-radius: 10px; margin-top: 30px; box-shadow: 0 2px 10px rgba(0,0,0,0.05); }
      .cart-item { display: flex; justify-content: space-between; border-bottom: 1px solid #eee; padding: 10px 0; }
      .btn-buy { background: #10b981; color: white; border: none; padding: 15px 20px; border-radius: 5px; cursor: pointer; font-size: 16px; font-weight: bold; width: 100%; margin-top: 15px; }
      .btn-buy:hover { background: #059669; }
      .hidden { display: none; }
    </style>
  </head>
  <body>
    <div class="container">
      <div class="header">
        <h2>🛍️ My Demo Shop</h2>
        <div style="font-size:18px;">🛒 Cart: <span id="cartCount">0</span> items</div>
      </div>

      <div class="products">
        <div class="product-card">
          <img src="https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=600&q=80" alt="Course">
          <h3>Web Dev Course</h3>
          <div class="price">৳১০.০০</div>
          <button class="btn" onclick="addToCart('Web Dev Course', 10)">Add to Cart</button>
        </div>
        <div class="product-card">
          <img src="https://images.unsplash.com/photo-1611162617474-5b21e879e113?w=600&q=80" alt="UI/UX">
          <h3>UI/UX Masterclass</h3>
          <div class="price">৳১৫.০০</div>
          <button class="btn" onclick="addToCart('UI/UX Masterclass', 15)">Add to Cart</button>
        </div>
        <div class="product-card">
          <img src="https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?w=600&q=80" alt="SEO">
          <h3>SEO Guide 2024</h3>
          <div class="price">৳৫.০০</div>
          <button class="btn" onclick="addToCart('SEO Guide 2024', 5)">Add to Cart</button>
        </div>
      </div>

      <div class="cart-box hidden" id="cartBox">
        <h3>আপনার শপিং কার্ট</h3>
        <div id="cartItems"></div>
        <div style="text-align: right; font-size: 18px; font-weight: bold; margin-top: 15px;">
          Total: ৳<span id="cartTotal">0</span>
        </div>
        
        <form action="/shop/checkout" method="POST" id="checkoutForm">
          <input type="hidden" name="product_names" id="productNamesInput">
          <input type="hidden" name="total_amount" id="totalAmountInput">
          <button type="submit" class="btn-buy">OLPAY দিয়ে পেমেন্ট করুন</button>
        </form>
      </div>
    </div>

    <script>
      let cart = [];
      function addToCart(name, price) {
        cart.push({ name, price });
        updateCart();
      }
      function updateCart() {
        document.getElementById('cartCount').innerText = cart.length;
        if(cart.length > 0) {
          document.getElementById('cartBox').classList.remove('hidden');
        }
        
        let html = '';
        let total = 0;
        let names = [];
        cart.forEach((item, i) => {
          html += '<div class="cart-item"><span>' + item.name + '</span><span>৳' + item.price + '</span></div>';
          total += item.price;
          names.push(item.name);
        });
        
        document.getElementById('cartItems').innerHTML = html;
        document.getElementById('cartTotal').innerText = total;
        
        document.getElementById('productNamesInput').value = names.join(", ");
        document.getElementById('totalAmountInput').value = total;
      }
    </script>
  </body>
  </html>
`);
});

// ─── 2. MERCHANT BACKEND: CREATE INVOICE ─────────────────────────────────
router.post("/checkout", async (req, res) => {
  try {
    const merchant = await getDemoMerchant();
    if (!merchant) {
      return res.status(503).send("Demo checkout requires an active, KYC-verified merchant with an active wallet.");
    }

    const productName = String(req.body.product_names || "").trim();
    const amount = Number(req.body.total_amount);
    if (!productName || productName.length > 255 || !Number.isFinite(amount) || amount <= 0 || amount > 10000000) {
      return res.status(400).send("Please add a product to your cart and try again.");
    }

    const baseUrl = getPublicBaseUrl(req);
    // Merchant's backend calls OLPAY API using their secret API Key
    const olpayResponse = await fetch(`${baseUrl}/api/v1/invoice`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": merchant.api_key // 🔑 Secret Key kept safe on the backend
      },
      body: JSON.stringify({
        product_name: productName,
        amount,
        redirect_url: `${baseUrl}/shop/success`
      })
    });

    const data = await olpayResponse.json();

    if (!olpayResponse.ok) {
      return res.status(olpayResponse.status).send(`OLPAY Error: ${escapeHtml(data.message || data.error || "Could not create checkout.")}`);
    }

    // Success! Redirect the customer to OLPAY's secure checkout page
    if (typeof data.payment_url !== "string" || !data.payment_url.startsWith("/pay/")) {
      return res.status(502).send("OLPAY returned an invalid checkout link.");
    }
    res.redirect(data.payment_url);

  } catch (err) {
    console.error("[Demo Shop] Checkout failed:", err.message);
    res.status(500).send("Demo checkout could not connect to OLPAY. Please try again.");
  }
});

// ─── 3. MERCHANT'S SUCCESS PAGE ──────────────────────────────────────────
// Demo success page - Validates the payment (like a real merchant)
router.get("/success", async (req, res) => {
  const { val_id } = req.query;
  
  if (!val_id) {
    return res.send(`<div style="font-family:sans-serif; text-align:center; margin-top:50px; color:red;">
      <h1>Invalid Request!</h1>
      <p>No Validation ID found.</p>
    </div>`);
  }

  try {
    // 1. Merchant calls OLPAY Validation API
    const validateRes = await fetch(`${getPublicBaseUrl(req)}/api/v1/validate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ val_id })
    });
    const validateData = await validateRes.json();
    const safeValidationId = escapeHtml(validateData.val_id);
    const safeTransactionId = escapeHtml(validateData.bank_tran_id);
    const safeAmount = escapeHtml(validateData.amount);

    // 2. Merchant checks if it's VALID
    if (validateData.status === 'VALID') {
      res.send(`<div style="font-family:sans-serif; text-align:center; margin-top:50px; background:#f0fff4; padding: 40px; border-radius: 12px; max-width: 600px; margin: 50px auto; border: 1px solid #c6f6d5;">
        <h1 style="color:#2f855a; font-size: 32px; margin-bottom: 10px;">পেমেন্ট সফলভাবে ভেরিফাই হয়েছে! 🎉</h1>
        <p style="color: #4a5568; font-size: 18px;">আপনার কেনাকাটার জন্য ধন্যবাদ।</p>
        <div style="background: white; padding: 20px; border-radius: 8px; margin-top: 20px; text-align: left; box-shadow: 0 4px 6px rgba(0,0,0,0.05);">
           <p><strong>Validation ID:</strong> ${safeValidationId}</p>
           <p><strong>Transaction ID (Bank):</strong> ${safeTransactionId}</p>
           <p><strong>Amount:</strong> ৳${safeAmount}</p>
           <p style="color: green; font-weight: bold; margin-top:10px;">✓ Merchant Database Updated</p>
        </div>
        <a href="/shop" style="display:inline-block; margin-top:30px; text-decoration:none; background:#2f855a; color:white; padding: 12px 24px; border-radius: 6px; font-weight: bold;">&larr; নতুন শপিং করুন</a>
      </div>`);
    } else {
      res.send(`<div style="font-family:sans-serif; text-align:center; margin-top:50px; color:red;">
        <h1>Payment Failed or Pending!</h1>
        <p>Status: ${escapeHtml(validateData.status || "UNKNOWN")}</p>
      </div>`);
    }
  } catch (err) {
    console.error("[Demo Shop] Payment validation failed:", err.message);
    res.send(`<div style="font-family:sans-serif; text-align:center; margin-top:50px; color:red;">
      <h1>Validation Error!</h1>
      <p>Please return to the shop and try again.</p>
    </div>`);
  }
});

module.exports = router;
