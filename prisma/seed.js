const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");
const { nanoid } = require("nanoid");

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding database via Prisma...");
  const adminPassword = process.env.ADMIN_SEED_PASSWORD;
  if (!adminPassword || adminPassword.length < 12) {
    throw new Error("ADMIN_SEED_PASSWORD must be set and contain at least 12 characters.");
  }

  // 1. Create or ensure Demo / Merchant user
  const passwordHash = bcrypt.hashSync("password123", 10);
  
  const user = await prisma.user.upsert({
    where: { email: "qwinshop@gmail.com" },
    update: {},
    create: {
      id: "L985ZOir8OxKs0dBRFZX2",
      business_name: "QWIN SHOP",
      email: "qwinshop@gmail.com",
      password_hash: passwordHash,
      api_key: "olpay_live_demo_key_qwinshop",
      account_status: "active",
      plan_type: "pro",
      sms_credits: 500,
      email_verified: true,
      brand_color: "#0ea5e9"
    }
  });

  console.log("Seeded User:", user.business_name, `(${user.email})`);

  // 2. Ensure all 5 MFS Wallets exist for the user
  const wallets = [
    { id: "YImaeD9F7MTg3rgAiSgw4", wallet_type: "bKash", number: "01312304166", label: "bKash Personal" },
    { id: "YQiQr-vL4XrQgT1LJvKcc", wallet_type: "Nagad", number: "01312304166", label: "Nagad Personal" },
    { id: "yolbYApmQE4aLr5GY42Dd", wallet_type: "Rocket", number: "01312304166", label: "Rocket Personal" },
    { id: "4pfbcdP4su0jst4C8S_gt", wallet_type: "Upay", number: "01312304166", label: "Upay Personal" },
    { id: "5lFfGjG7pQ_mCDuRbzHPC", wallet_type: "Pocket", number: "01312304166", label: "Pocket Personal" }
  ];

  for (const w of wallets) {
    await prisma.walletNumber.upsert({
      where: { id: w.id },
      update: {
        number: w.number,
        wallet_type: w.wallet_type,
        status: "active"
      },
      create: {
        id: w.id,
        user_id: user.id,
        wallet_type: w.wallet_type,
        account_type: "personal",
        number: w.number,
        label: w.label,
        status: "active"
      }
    });
  }
  console.log("Seeded 5 MFS Wallets (bKash, Nagad, Rocket, Upay, Pocket) with number 01312304166");

  // 3. Create Admin
  await prisma.admin.upsert({
    where: { username: "admin" },
    update: {},
    create: {
      id: nanoid(),
      username: "admin",
      email: "admin@olpay.net",
      password_hash: bcrypt.hashSync(adminPassword, 12),
      full_name: "Super Administrator",
      role: "superadmin"
    }
  });
  console.log("Seeded SuperAdmin account: admin");

  // 4. Default Pricing Plans
  const plans = [
    { name: "Starter", price: 0, monthly_trx_limit: 100, wallet_limit: 2, features: "bKash, Nagad, Instant SMS verification" },
    { name: "Professional", price: 999, monthly_trx_limit: 1000, wallet_limit: 5, features: "All 5 Wallets, Webhooks, API Access, Priority Support" },
    { name: "Enterprise", price: 2999, monthly_trx_limit: -1, wallet_limit: 15, features: "Unlimited transactions, Custom branding, SLA Guarantee" }
  ];

  for (const plan of plans) {
    const existing = await prisma.pricingPlan.findFirst({ where: { name: plan.name } });
    if (!existing) {
      await prisma.pricingPlan.create({ data: plan });
    }
  }
  console.log("Seeded Pricing Plans.");

  console.log("Prisma Database Seed Complete!");
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
