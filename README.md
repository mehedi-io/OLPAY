# OLPAY - Modern Payment Gateway & SMS Forwarder

Welcome to the OLPAY system. This is a complete SaaS payment aggregator solution.

## Features
- **Merchant Dashboard**: Invoices, Payment Links, API Keys, Webhooks, Delivery Logs.
- **E-Commerce**: Landing Page Builder, Orders CRM, Brand Customization (White-label).
- **Billing & Growth**: Subscription Plans, SMS Credits, Add Funds, Refer & Earn.
- **Core Processing**: Parses MFS SMS via Android App and verifies payments instantly.
- **SuperAdmin Panel**: Manage all merchants, view global stats, suspend accounts.

## Folders
- `/src`: Backend API and database logic (Express.js + MySQL).
- `/public/dashboard`: The Merchant Dashboard (Vanilla JS + Tailwind).
- `/public/admin`: The SuperAdmin Panel.
- `/public/pay`: The Payment Gateway Checkout Page.
- `/olpay-sms-app`: The Android App source code (Java).

## How to Deploy
1. **Server**: Upload the Node.js files to your VPS. 
2. **Database**: Import your database or run the Node scripts to create tables. Add credentials in `.env`.
3. **Run**: Use \`pm2 start ecosystem.config.js\` to run the server in production.
4. **Android App**: Open \`olpay-sms-app\` in Android Studio, click "Build > Build Bundle(s) / APK(s) > Build APK". Install it on a device and input your Server URL.

## API Documentation
The API is available at `/api/v1/...`. Webhooks and endpoints are documented inside the Merchant Dashboard under "Developer Docs".
# OLPAY
# OLPAY
