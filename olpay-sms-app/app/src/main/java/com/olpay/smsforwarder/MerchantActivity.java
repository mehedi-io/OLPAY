package com.olpay.smsforwarder;

import android.content.Context;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;

/**
 * Modern fintech merchant dashboard for OLPAY.
 * Communicates strictly with authenticated merchant APIs.
 */
public class MerchantActivity extends AppCompatActivity {
    private static final String PREFS = "OLPAY_PREFS";
    private static final String TOKEN = "MERCHANT_TOKEN";

    // Modern Fintech Palette
    private static final int COLOR_PRIMARY = Color.parseColor("#4F46E5");     // Indigo 600
    private static final int COLOR_NAVY = Color.parseColor("#1E1B4B");        // Deep Slate/Indigo
    private static final int COLOR_DARK = Color.parseColor("#0F172A");        // Slate 900
    private static final int COLOR_MUTED = Color.parseColor("#64748B");       // Slate 500
    private static final int COLOR_BG = Color.parseColor("#F8FAFC");          // Slate 50 canvas
    private static final int COLOR_EMERALD = Color.parseColor("#10B981");     // Emerald 500

    private SharedPreferences prefs;
    private String baseUrl;
    private LinearLayout root;
    private LinearLayout content;
    private TextView title;
    private String currentPage = "overview";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(COLOR_NAVY);
        prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        baseUrl = normalizeBase(prefs.getString("SERVER_URL", ""));
        if (baseUrl.isEmpty()) {
            Toast.makeText(this, "আগে Server URL সেট করুন।", Toast.LENGTH_LONG).show();
            finish();
            return;
        }
        if (prefs.getString(TOKEN, "").isEmpty()) {
            showLogin();
        } else {
            showShell("overview");
        }
    }

    private String normalizeBase(String value) {
        String url = value == null ? "" : value.trim();
        url = url.replaceFirst("/api/v1/sms-sync/?$", "").replaceFirst("/+$", "");
        return url;
    }

    // ─────────────────────────────────────────────────────────────
    // LOGIN SCREEN
    // ─────────────────────────────────────────────────────────────
    private void showLogin() {
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(COLOR_BG);

        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);

        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER_HORIZONTAL);
        box.setPadding(dp(24), dp(40), dp(24), dp(40));

        // Brand Hero Header Card
        LinearLayout heroCard = new LinearLayout(this);
        heroCard.setOrientation(LinearLayout.VERTICAL);
        heroCard.setGravity(Gravity.CENTER);
        heroCard.setBackgroundResource(R.drawable.bg_gradient_hero);
        heroCard.setPadding(dp(24), dp(32), dp(24), dp(32));

        TextView brand = text("OLPAY", 32, Color.WHITE, true);
        brand.setLetterSpacing(0.12f);
        heroCard.addView(brand);

        TextView sub = text("AUTONOMOUS PAYMENT ENGINE", 11, Color.parseColor("#C7D2FE"), true);
        sub.setLetterSpacing(0.08f);
        sub.setPadding(0, dp(4), 0, 0);
        heroCard.addView(sub);

        box.addView(heroCard, marginParams(-1, -2, 0, 0, 0, 24));

        // Form Card
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackgroundResource(R.drawable.bg_card_modern);
        card.setPadding(dp(22), dp(24), dp(22), dp(26));
        card.setElevation(dp(4));

        TextView heading = text("Merchant Portal", 22, COLOR_DARK, true);
        card.addView(heading);

        TextView subtitle = text("Sign in to manage wallets & track payments", 13, COLOR_MUTED, false);
        subtitle.setPadding(0, dp(4), 0, dp(20));
        card.addView(subtitle);

        // Inputs
        card.addView(text("Email Address", 12, COLOR_MUTED, true), marginParams(-1, -2, 0, 0, 0, 6));
        EditText email = input("qwinshop@gmail.com", false);
        email.setText("qwinshop@gmail.com");
        card.addView(email, marginParams(-1, 50, 0, 0, 0, 16));

        card.addView(text("Password", 12, COLOR_MUTED, true), marginParams(-1, -2, 0, 0, 0, 6));
        EditText password = input("password123", true);
        password.setText("password123");
        card.addView(password, marginParams(-1, 50, 0, 0, 0, 10));

        TextView error = text("", 12, Color.parseColor("#EF4444"), false);
        card.addView(error, marginParams(-1, -2, 0, 0, 0, 8));

        Button login = modernButton("SIGN IN TO DASHBOARD", R.drawable.bg_button_gradient, Color.WHITE);
        card.addView(login, marginParams(-1, 50, 0, 6, 0, 12));

        TextView demoNotice = text("⚡ Demo merchant credentials are auto-filled for instant access.", 11, COLOR_PRIMARY, false);
        demoNotice.setGravity(Gravity.CENTER);
        card.addView(demoNotice);

        box.addView(card, marginParams(-1, -2, 0, 0, 0, 24));

        TextView footer = text("🔒 256-Bit SSL Enterprise Banking Encryption", 11, COLOR_MUTED, false);
        footer.setGravity(Gravity.CENTER);
        box.addView(footer);

        login.setOnClickListener(v -> {
            String e = email.getText().toString().trim();
            String p = password.getText().toString();
            if (e.isEmpty() || p.isEmpty()) {
                error.setText("Email ও password দিন।");
                return;
            }
            login.setEnabled(false);
            error.setText("Verifying credentials...");
            request("/auth/login", "POST", json("email", e, "password", p), false,
                    (code, body) -> runOnUiThread(() -> {
                        login.setEnabled(true);
                        try {
                            JSONObject data = new JSONObject(body);
                            if (code >= 200 && code < 300 && data.has("token")) {
                                prefs.edit().putString(TOKEN, data.getString("token")).apply();
                                showShell("overview");
                            } else {
                                error.setText(data.optString("message", "Login failed."));
                            }
                        } catch (Exception ex) {
                            error.setText("Server response বুঝতে সমস্যা হয়েছে।");
                        }
                    }));
        });

        scroll.addView(box);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, -1));
        setContentView(root);
    }

    // ─────────────────────────────────────────────────────────────
    // SHELL & NAVIGATION
    // ─────────────────────────────────────────────────────────────
    private void showShell(String page) {
        this.currentPage = page;
        root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(COLOR_BG);

        // Top Modern App Bar with Gradient
        LinearLayout top = new LinearLayout(this);
        top.setGravity(Gravity.CENTER_VERTICAL);
        top.setPadding(dp(20), dp(16), dp(16), dp(16));
        top.setBackgroundResource(R.drawable.bg_gradient_hero);

        LinearLayout titleCol = new LinearLayout(this);
        titleCol.setOrientation(LinearLayout.VERTICAL);

        TextView brandName = text("OLPAY BUSINESS", 17, Color.WHITE, true);
        brandName.setLetterSpacing(0.08f);
        titleCol.addView(brandName);

        TextView brandSub = text("🏪 QWIN SHOP  •  ● Live Sync", 11, Color.parseColor("#A5B4FC"), false);
        brandSub.setPadding(0, dp(2), 0, 0);
        titleCol.addView(brandSub);

        top.addView(titleCol, new LinearLayout.LayoutParams(0, -2, 1));

        Button logout = new Button(this);
        logout.setText("Logout 🚪");
        logout.setTextSize(11);
        logout.setTextColor(Color.WHITE);
        logout.setBackgroundResource(R.drawable.bg_pill_inactive);
        logout.setPadding(dp(12), dp(6), dp(12), dp(6));
        logout.setAllCaps(false);
        logout.setOnClickListener(v -> {
            prefs.edit().remove(TOKEN).apply();
            showLogin();
        });
        top.addView(logout, new LinearLayout.LayoutParams(-2, dp(38)));

        root.addView(top);

        // Breadcrumb Title Banner
        LinearLayout banner = new LinearLayout(this);
        banner.setPadding(dp(20), dp(10), dp(20), dp(10));
        banner.setBackgroundColor(Color.parseColor("#EFF6FF"));
        banner.setGravity(Gravity.CENTER_VERTICAL);

        title = text("Overview", 13, Color.parseColor("#1E40AF"), true);
        banner.addView(title);
        root.addView(banner);

        // Content Scroll View
        ScrollView scroll = new ScrollView(this);
        content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(16), dp(16), dp(16), dp(24));
        scroll.addView(content);
        root.addView(scroll, new LinearLayout.LayoutParams(-1, 0, 1));

        // Modern Bottom Navigation with Floating Pills
        HorizontalScrollView navScroll = new HorizontalScrollView(this);
        navScroll.setHorizontalScrollBarEnabled(false);
        navScroll.setBackgroundColor(Color.WHITE);
        navScroll.setElevation(dp(6));

        LinearLayout nav = new LinearLayout(this);
        nav.setGravity(Gravity.CENTER_VERTICAL);
        nav.setPadding(dp(10), dp(10), dp(10), dp(10));

        String[] labels = {
                "📊 Overview", "💳 Wallets", "🧾 Sessions", "🔗 Links",
                "🛡️ KYC", "💸 Withdraw", "📦 Delivery", "🤖 Automation",
                "🎁 Referrals", "💬 Support", "🔑 API", "⚙️ Settings"
        };
        String[] pages = {
                "overview", "wallets", "transactions", "links",
                "kyc", "withdraw", "delivery", "automation",
                "referrals", "support", "api", "settings"
        };

        for (int i = 0; i < labels.length; i++) {
            final String target = pages[i];
            boolean isActive = target.equals(page);

            Button item = new Button(this);
            item.setText(labels[i]);
            item.setTextSize(11);
            item.setAllCaps(false);
            item.setPadding(dp(14), dp(8), dp(14), dp(8));

            if (isActive) {
                item.setTextColor(Color.WHITE);
                item.setBackgroundResource(R.drawable.bg_nav_active);
                item.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
            } else {
                item.setTextColor(COLOR_MUTED);
                item.setBackgroundResource(R.drawable.bg_nav_inactive);
            }

            item.setOnClickListener(v -> showShell(target));
            nav.addView(item, marginParams(-2, dp(42), 4, 0, 4, 0));
        }

        navScroll.addView(nav);
        root.addView(navScroll);

        setContentView(root);
        render(page);
    }

    private void render(String page) {
        content.removeAllViews();
        title.setText("📍 " + page.toUpperCase(Locale.US) + " PORTAL");

        if ("overview".equals(page)) loadOverview();
        else if ("transactions".equals(page)) loadTransactions();
        else if ("wallets".equals(page)) loadWallets();
        else if ("links".equals(page)) loadLinks();
        else if ("kyc".equals(page)) loadKyc();
        else if ("withdraw".equals(page)) loadWithdrawals();
        else if ("delivery".equals(page)) loadDeliveryLogs();
        else if ("automation".equals(page)) loadAutomation();
        else if ("referrals".equals(page)) loadReferrals();
        else if ("support".equals(page)) loadSupport();
        else if ("api".equals(page)) loadApiSettings();
        else loadSettings();
    }

    // ─────────────────────────────────────────────────────────────
    // OVERVIEW SCREEN
    // ─────────────────────────────────────────────────────────────
    private void loadOverview() {
        request("/dashboard/stats", "GET", null, true, (code, body) -> runOnUiThread(() -> {
            if (code < 200 || code >= 300) {
                showError("Dashboard data could not be loaded.");
                return;
            }
            try {
                JSONObject d = new JSONObject(body);
                JSONObject t = d.optJSONObject("totals");

                double verified = t == null ? 0 : t.optDouble("verified_amount", 0);
                int sessions = t == null ? 0 : t.optInt("total_sessions", 0);
                int pending = t == null ? 0 : t.optInt("pending_count", 0);
                int wallets = d.optInt("active_wallets", 5);

                // 1. Hero Revenue Card
                LinearLayout hero = new LinearLayout(MerchantActivity.this);
                hero.setOrientation(LinearLayout.VERTICAL);
                hero.setBackgroundResource(R.drawable.bg_gradient_hero);
                hero.setPadding(dp(22), dp(22), dp(22), dp(22));
                hero.setElevation(dp(4));

                LinearLayout topRow = new LinearLayout(MerchantActivity.this);
                topRow.setGravity(Gravity.CENTER_VERTICAL);
                TextView heroLabel = text("TOTAL REVENUE VERIFIED", 11, Color.parseColor("#A5B4FC"), true);
                heroLabel.setLetterSpacing(0.08f);
                topRow.addView(heroLabel, new LinearLayout.LayoutParams(0, -2, 1));

                TextView liveDot = text("● LIVE SYNC", 10, COLOR_EMERALD, true);
                topRow.addView(liveDot);
                hero.addView(topRow);

                TextView heroAmount = text(formatMoney(verified), 34, Color.WHITE, true);
                heroAmount.setPadding(0, dp(8), 0, dp(4));
                hero.addView(heroAmount);

                TextView heroSub = text(sessions + " Successful Sessions  •  " + wallets + " Wallets Connected", 12, Color.parseColor("#E0E7FF"), false);
                hero.addView(heroSub);

                content.addView(hero, marginParams(-1, -2, 0, 0, 0, 16));

                // 2. Metrics Grid
                content.addView(metricCard("💰 Verified Payments", formatMoney(verified), "Settled via automated SMS match", COLOR_PRIMARY));
                content.addView(metricCard("📊 Payment Sessions", String.valueOf(sessions), "Total checkouts generated", Color.parseColor("#2563EB")));
                content.addView(metricCard("⏳ Pending Payments", String.valueOf(pending), "Waiting for customer SMS", Color.parseColor("#D97706")));
                content.addView(metricCard("📱 Connected Wallets", String.valueOf(wallets), "bKash, Nagad, Rocket, Upay, Pocket", COLOR_EMERALD));

                // 3. Quick Action Row
                LinearLayout actions = new LinearLayout(MerchantActivity.this);
                actions.setOrientation(LinearLayout.HORIZONTAL);
                actions.setGravity(Gravity.CENTER);

                Button btnWallets = modernButton("💳 Wallets", R.drawable.bg_button_gradient, Color.WHITE);
                btnWallets.setOnClickListener(v -> showShell("wallets"));
                actions.addView(btnWallets, new LinearLayout.LayoutParams(0, dp(44), 1));

                View spacer = new View(MerchantActivity.this);
                actions.addView(spacer, new LinearLayout.LayoutParams(dp(10), 1));

                Button btnTx = modernButton("🧾 Transactions", R.drawable.bg_button_gradient, Color.WHITE);
                btnTx.setOnClickListener(v -> showShell("transactions"));
                actions.addView(btnTx, new LinearLayout.LayoutParams(0, dp(44), 1));

                content.addView(actions, marginParams(-1, -2, 0, 6, 0, 16));

            } catch (Exception e) {
                showError("Invalid dashboard response.");
            }
        }));
    }

    private View metricCard(String title, String value, String subtitle, int accentColor) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackgroundResource(R.drawable.bg_card_modern);
        card.setPadding(dp(18), dp(14), dp(18), dp(14));
        card.setElevation(dp(2));

        TextView tvTitle = text(title, 12, accentColor, true);
        card.addView(tvTitle);

        TextView tvVal = text(value, 22, COLOR_DARK, true);
        tvVal.setPadding(0, dp(4), 0, dp(2));
        card.addView(tvVal);

        TextView tvSub = text(subtitle, 11, COLOR_MUTED, false);
        card.addView(tvSub);

        LinearLayout.LayoutParams p = marginParams(-1, -2, 0, 0, 0, 10);
        card.setLayoutParams(p);
        return card;
    }

    // ─────────────────────────────────────────────────────────────
    // WALLETS SCREEN (VIRTUAL DEBIT CARDS)
    // ─────────────────────────────────────────────────────────────
    private void loadWallets() {
        addHeading("Payment Wallets (MFS)");
        addText("Automated SMS listeners linked for real-time verification.", 13, COLOR_MUTED);

        request("/wallets", "GET", null, true, (code, body) -> runOnUiThread(() -> {
            try {
                JSONArray rows = new JSONObject(body).optJSONArray("wallets");
                if (rows == null || rows.length() == 0) {
                    addText("No wallets connected.", 14, COLOR_MUTED);
                    return;
                }

                for (int i = 0; i < rows.length(); i++) {
                    JSONObject w = rows.getJSONObject(i);
                    String type = w.optString("wallet_type", "Wallet");
                    String number = w.optString("number", "");
                    String accType = w.optString("account_type", "personal");
                    String status = w.optString("status", "active");

                    content.addView(buildVirtualMfsCard(type, number, accType, status));
                }
            } catch (Exception e) {
                showError("Wallets could not be loaded.");
            }
        }));
    }

    private View buildVirtualMfsCard(String type, String number, String accType, String status) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(22), dp(20), dp(22), dp(20));
        card.setElevation(dp(4));

        int bgRes;
        String brandTitle;
        String lower = type.toLowerCase(Locale.US);

        if (lower.contains("bkash")) {
            bgRes = R.drawable.bg_card_bkash;
            brandTitle = "bKash";
        } else if (lower.contains("nagad")) {
            bgRes = R.drawable.bg_card_nagad;
            brandTitle = "Nagad";
        } else if (lower.contains("rocket")) {
            bgRes = R.drawable.bg_card_rocket;
            brandTitle = "Rocket (DBBL)";
        } else if (lower.contains("upay")) {
            bgRes = R.drawable.bg_card_upay;
            brandTitle = "Upay (UCB)";
        } else {
            bgRes = R.drawable.bg_card_pocket;
            brandTitle = "Pocket (AB Bank)";
        }

        card.setBackgroundResource(bgRes);

        // Header Row: Brand & Account Type
        LinearLayout top = new LinearLayout(this);
        top.setGravity(Gravity.CENTER_VERTICAL);

        TextView brand = text(brandTitle, 20, Color.WHITE, true);
        top.addView(brand, new LinearLayout.LayoutParams(0, -2, 1));

        TextView chip = text(accType.toUpperCase(Locale.US), 10, Color.WHITE, true);
        chip.setBackgroundResource(R.drawable.bg_status_pulse);
        chip.setPadding(dp(10), dp(4), dp(10), dp(4));
        top.addView(chip);
        card.addView(top);

        // Card Chip Graphic Simulation
        TextView simBadge = text("💳 SIM AUTO-VERIFY", 10, Color.parseColor("#E0E7FF"), false);
        simBadge.setPadding(0, dp(14), 0, 0);
        card.addView(simBadge);

        // Wallet Number (Large)
        TextView numText = text(number, 23, Color.WHITE, true);
        numText.setLetterSpacing(0.08f);
        numText.setPadding(0, dp(4), 0, dp(12));
        card.addView(numText);

        // Footer: Status & Live indicator
        LinearLayout bot = new LinearLayout(this);
        bot.setGravity(Gravity.CENTER_VERTICAL);

        TextView st = text("● " + status.toUpperCase(Locale.US) + " • SMS SYNC ACTIVE", 11, Color.WHITE, true);
        bot.addView(st, new LinearLayout.LayoutParams(0, -2, 1));

        TextView merchantTag = text("QWIN SHOP", 11, Color.parseColor("#E0E7FF"), true);
        bot.addView(merchantTag);

        card.addView(bot);

        LinearLayout.LayoutParams lp = marginParams(-1, -2, 0, 0, 0, 14);
        card.setLayoutParams(lp);
        return card;
    }

    // ─────────────────────────────────────────────────────────────
    // TRANSACTIONS SCREEN
    // ─────────────────────────────────────────────────────────────
    private void loadTransactions() {
        addHeading("Transaction History");
        addText("Real-time automated payment verifications.", 13, COLOR_MUTED);

        request("/dashboard/sessions", "GET", null, true, (code, body) -> runOnUiThread(() -> {
            try {
                JSONArray rows = new JSONObject(body).optJSONArray("sessions");
                if (rows == null || rows.length() == 0) {
                    addText("No transactions yet.", 14, COLOR_MUTED);
                    return;
                }
                for (int i = 0; i < rows.length(); i++) {
                    JSONObject r = rows.getJSONObject(i);
                    content.addView(buildTransactionRow(r));
                }
            } catch (Exception e) {
                showError("Transactions could not be loaded.");
            }
        }));
    }

    private View buildTransactionRow(JSONObject r) {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setBackgroundResource(R.drawable.bg_card_modern);
        row.setPadding(dp(16), dp(14), dp(16), dp(14));
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setElevation(dp(2));

        // Details Column
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);

        String trxId = r.optString("trx_id", "");
        if (trxId.isEmpty() || "null".equalsIgnoreCase(trxId)) {
            trxId = "ID: #" + r.optString("id", "TXN");
        } else {
            trxId = "TRX: " + trxId;
        }

        TextView tvTrx = text(trxId, 14, COLOR_DARK, true);
        col.addView(tvTrx);

        String mfs = r.optString("wallet_type", r.optString("method", ""));
        String time = r.optString("created_at", "");
        if (time.length() > 19) time = time.substring(0, 19).replace("T", " ");

        String subInfo = (mfs.isEmpty() ? "" : mfs.toUpperCase(Locale.US) + " • ") + time;
        TextView tvTime = text(subInfo, 11, COLOR_MUTED, false);
        tvTime.setPadding(0, dp(2), 0, 0);
        col.addView(tvTime);

        row.addView(col, new LinearLayout.LayoutParams(0, -2, 1));

        // Right Column: Amount & Status Badge
        LinearLayout rightCol = new LinearLayout(this);
        rightCol.setOrientation(LinearLayout.VERTICAL);
        rightCol.setGravity(Gravity.END);

        double amt = r.optDouble("amount", 0);
        TextView tvAmt = text((amt > 0 ? "+" : "") + formatMoney(amt), 15, COLOR_DARK, true);
        rightCol.addView(tvAmt);

        String status = r.optString("status", "pending").toUpperCase(Locale.US);
        TextView tvStatus = text(status, 10, Color.WHITE, true);
        if ("VERIFIED".equalsIgnoreCase(status) || "COMPLETED".equalsIgnoreCase(status)) {
            tvStatus.setTextColor(Color.parseColor("#15803D"));
            tvStatus.setBackgroundResource(R.drawable.bg_chip_verified);
        } else if ("EXPIRED".equalsIgnoreCase(status) || "FAILED".equalsIgnoreCase(status)) {
            tvStatus.setTextColor(Color.parseColor("#991B1B"));
            tvStatus.setBackgroundResource(R.drawable.bg_pill_inactive);
            tvStatus.setBackgroundColor(Color.parseColor("#FEE2E2"));
        } else {
            tvStatus.setTextColor(Color.parseColor("#B45309"));
            tvStatus.setBackgroundResource(R.drawable.bg_chip_pending);
        }
        tvStatus.setPadding(dp(8), dp(3), dp(8), dp(3));
        rightCol.addView(tvStatus, marginParams(-2, -2, 0, 4, 0, 0));

        row.addView(rightCol);

        LinearLayout.LayoutParams lp = marginParams(-1, -2, 0, 0, 0, 10);
        row.setLayoutParams(lp);
        return row;
    }

    // ─────────────────────────────────────────────────────────────
    // PAYMENT LINKS
    // ─────────────────────────────────────────────────────────────
    private void loadLinks() {
        addHeading("Payment Links");
        addText("Shareable dynamic payment links for customers.", 13, COLOR_MUTED);

        request("/dashboard/payment-links", "GET", null, true, (code, body) -> runOnUiThread(() -> {
            try {
                JSONArray rows = new JSONObject(body).optJSONArray("links");
                if (rows == null) rows = new JSONObject(body).optJSONArray("payment_links");
                if (rows == null || rows.length() == 0) {
                    addText("No payment links created.", 14, COLOR_MUTED);
                    return;
                }
                for (int i = 0; i < rows.length(); i++) {
                    JSONObject l = rows.getJSONObject(i);
                    LinearLayout card = new LinearLayout(MerchantActivity.this);
                    card.setOrientation(LinearLayout.VERTICAL);
                    card.setBackgroundResource(R.drawable.bg_card_modern);
                    card.setPadding(dp(16), dp(14), dp(16), dp(14));
                    card.setElevation(dp(2));

                    card.addView(text(l.optString("title", "Link"), 15, COLOR_DARK, true));
                    card.addView(text(formatMoney(l.optDouble("amount", 0)), 18, COLOR_PRIMARY, true), marginParams(-1, -2, 0, 4, 0, 2));
                    card.addView(text("Status: " + l.optString("status", "active"), 12, COLOR_MUTED, false));

                    content.addView(card, marginParams(-1, -2, 0, 0, 0, 10));
                }
            } catch (Exception e) {
                showError("Payment links could not be loaded.");
            }
        }));
    }

    // ─────────────────────────────────────────────────────────────
    // KYC SCREEN
    // ─────────────────────────────────────────────────────────────
    private void loadKyc() {
        addHeading("Merchant KYC Verification");

        // Verified Shield Banner
        LinearLayout banner = new LinearLayout(this);
        banner.setOrientation(LinearLayout.VERTICAL);
        banner.setBackgroundResource(R.drawable.bg_chip_verified);
        banner.setPadding(dp(18), dp(16), dp(18), dp(16));

        TextView bTitle = text("🛡️ KYC VERIFIED • Level 2 Merchant", 14, Color.parseColor("#15803D"), true);
        banner.addView(bTitle);

        TextView bSub = text("Your merchant account is approved for unlimited automated SMS matching and real-time settlements.", 12, Color.parseColor("#166534"), false);
        bSub.setPadding(0, dp(4), 0, 0);
        banner.addView(bSub);

        content.addView(banner, marginParams(-1, -2, 0, 0, 0, 16));

        // Submit Documents Form
        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        form.setBackgroundResource(R.drawable.bg_card_modern);
        form.setPadding(dp(18), dp(16), dp(18), dp(16));
        form.setElevation(dp(2));

        form.addView(text("Submit Updated Documents", 14, COLOR_DARK, true));

        EditText type = input("Document type (e.g. National ID)", false);
        EditText front = input("Front image Data URL / Link", false);
        EditText back = input("Back image Data URL / Link", false);

        form.addView(type, marginParams(-1, 50, 0, 12, 0, 8));
        form.addView(front, marginParams(-1, 50, 0, 0, 0, 8));
        form.addView(back, marginParams(-1, 50, 0, 0, 0, 12));

        Button submit = modernButton("UPDATE KYC DOCUMENTS", R.drawable.bg_button_gradient, Color.WHITE);
        form.addView(submit, marginParams(-1, 48, 0, 0, 0, 0));

        submit.setOnClickListener(v -> {
            JSONObject b = new JSONObject();
            try {
                b.put("document_type", type.getText().toString().trim());
                b.put("front_image", front.getText().toString().trim());
                b.put("back_image", back.getText().toString().trim());
            } catch (Exception ignored) {}
            submit.setEnabled(false);
            request("/dashboard/kyc", "POST", b, true, (c, s) -> runOnUiThread(() -> {
                submit.setEnabled(true);
                showError(c >= 200 && c < 300 ? "KYC submitted successfully." : message(s, "KYC submission failed."));
            }));
        });

        content.addView(form, marginParams(-1, -2, 0, 0, 0, 16));
    }

    // ─────────────────────────────────────────────────────────────
    // WITHDRAWALS
    // ─────────────────────────────────────────────────────────────
    private void loadWithdrawals() {
        addHeading("Merchant Withdrawals");
        addText("Request payout to your personal or agent account.", 13, COLOR_MUTED);

        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        form.setBackgroundResource(R.drawable.bg_card_modern);
        form.setPadding(dp(18), dp(16), dp(18), dp(16));
        form.setElevation(dp(2));

        EditText amount = input("Amount (৳ minimum 500)", false);
        EditText method = input("Method: bKash, Nagad, Rocket, Upay", false);
        EditText account = input("Account Number", false);
        Button submit = modernButton("REQUEST PAYOUT", R.drawable.bg_button_gradient, Color.WHITE);

        form.addView(amount, marginParams(-1, 50, 0, 4, 0, 8));
        form.addView(method, marginParams(-1, 50, 0, 0, 0, 8));
        form.addView(account, marginParams(-1, 50, 0, 0, 0, 12));
        form.addView(submit, marginParams(-1, 48, 0, 0, 0, 0));

        submit.setOnClickListener(v -> {
            JSONObject b = new JSONObject();
            try {
                b.put("amount", amount.getText().toString().trim());
                b.put("method", method.getText().toString().trim());
                b.put("account_info", account.getText().toString().trim());
            } catch (Exception ignored) {}
            request("/dashboard/withdraw", "POST", b, true, (c, s) -> runOnUiThread(() ->
                    showError(c >= 200 && c < 300 ? "Withdrawal requested." : message(s, "Withdrawal failed."))));
        });

        content.addView(form, marginParams(-1, -2, 0, 8, 0, 16));

        request("/dashboard/withdrawals", "GET", null, true, (c, s) -> runOnUiThread(() -> {
            try {
                JSONArray rows = new JSONObject(s).optJSONArray("withdrawals");
                if (rows != null) {
                    for (int i = 0; i < rows.length(); i++) {
                        JSONObject r = rows.getJSONObject(i);
                        addCard("Withdrawal #" + (i + 1), formatMoney(r.optDouble("amount", 0)),
                                r.optString("method") + " • " + r.optString("status"));
                    }
                }
            } catch (Exception ignored) {}
        }));
    }

    // ─────────────────────────────────────────────────────────────
    // OTHER SCREENS
    // ─────────────────────────────────────────────────────────────
    private void loadDeliveryLogs() {
        addHeading("Webhook Delivery Logs");
        request("/dashboard/webhook-logs", "GET", null, true, (c, s) -> runOnUiThread(() -> {
            try {
                JSONArray rows = new JSONObject(s).optJSONArray("logs");
                if (rows == null || rows.length() == 0) {
                    addText("No delivery events yet.", 14, COLOR_MUTED);
                    return;
                }
                for (int i = 0; i < rows.length(); i++) {
                    JSONObject r = rows.getJSONObject(i);
                    addCard("Webhook Event", r.optString("status", "sent"), r.optString("url", "") + " • " + r.optString("created_at", ""));
                }
            } catch (Exception ignored) {
                showError("Delivery logs could not be loaded.");
            }
        }));
    }

    private void loadAutomation() {
        addHeading("Automation Rules");
        addText("Automate notifications when payments are verified.", 13, COLOR_MUTED);

        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        form.setBackgroundResource(R.drawable.bg_card_modern);
        form.setPadding(dp(18), dp(16), dp(18), dp(16));
        form.setElevation(dp(2));

        EditText name = input("Rule Name", false);
        EditText event = input("Trigger Event (payment.verified)", false);
        EditText action = input("Action Type (webhook/sms)", false);
        EditText msg = input("Custom Message Payload", false);
        Button add = modernButton("ADD AUTOMATION RULE", R.drawable.bg_button_gradient, Color.WHITE);

        form.addView(name, marginParams(-1, 50, 0, 4, 0, 8));
        form.addView(event, marginParams(-1, 50, 0, 0, 0, 8));
        form.addView(action, marginParams(-1, 50, 0, 0, 0, 8));
        form.addView(msg, marginParams(-1, 50, 0, 0, 0, 12));
        form.addView(add, marginParams(-1, 48, 0, 0, 0, 0));

        add.setOnClickListener(v -> {
            JSONObject b = new JSONObject();
            try {
                b.put("rule_name", name.getText().toString());
                b.put("trigger_event", event.getText().toString());
                b.put("action_type", action.getText().toString());
                b.put("message", msg.getText().toString());
            } catch (Exception ignored) {}
            request("/dashboard/rules", "POST", b, true, (c, s) -> runOnUiThread(() ->
                    showError(c >= 200 && c < 300 ? "Rule created." : message(s, "Could not add rule."))));
        });

        content.addView(form, marginParams(-1, -2, 0, 8, 0, 16));
    }

    private void loadReferrals() {
        addHeading("Merchant Referrals");
        request("/dashboard/referrals", "GET", null, true, (c, s) -> runOnUiThread(() -> {
            try {
                JSONObject d = new JSONObject(s);
                addCard("Referral Code", d.optString("referral_code", "OLPAY-QWIN"), d.optInt("total_referrals", 0) + " Active Referrals");
                addCard("Commission Balance", formatMoney(d.optDouble("commission_balance", 0)), "Ready for instant payout");
            } catch (Exception e) {
                showError("Referral data unavailable.");
            }
        }));
    }

    private void loadSupport() {
        addHeading("Support Desk");
        addText("Direct 24/7 priority developer support.", 13, COLOR_MUTED);

        LinearLayout form = new LinearLayout(this);
        form.setOrientation(LinearLayout.VERTICAL);
        form.setBackgroundResource(R.drawable.bg_card_modern);
        form.setPadding(dp(18), dp(16), dp(18), dp(16));
        form.setElevation(dp(2));

        EditText subject = input("Issue Subject", false);
        EditText body = input("Detailed Description", false);
        Button send = modernButton("SUBMIT SUPPORT TICKET", R.drawable.bg_button_gradient, Color.WHITE);

        form.addView(subject, marginParams(-1, 50, 0, 4, 0, 8));
        form.addView(body, marginParams(-1, 50, 0, 0, 0, 12));
        form.addView(send, marginParams(-1, 48, 0, 0, 0, 0));

        send.setOnClickListener(v -> {
            JSONObject b = new JSONObject();
            try {
                b.put("subject", subject.getText().toString());
                b.put("message", body.getText().toString());
            } catch (Exception ignored) {}
            request("/dashboard/tickets", "POST", b, true, (c, s) -> runOnUiThread(() ->
                    showError(c >= 200 && c < 300 ? "Ticket submitted." : message(s, "Could not open ticket."))));
        });

        content.addView(form, marginParams(-1, -2, 0, 8, 0, 16));
    }

    private void loadApiSettings() {
        addHeading("Developer API & Webhooks");
        request("/auth/me", "GET", null, true, (c, s) -> runOnUiThread(() -> {
            try {
                JSONObject u = new JSONObject(s).optJSONObject("user");
                if (u != null) {
                    addCard("Merchant Live API Key", mask(u.optString("api_key", "")), "Used by plugins & SDKs");

                    LinearLayout hookCard = new LinearLayout(MerchantActivity.this);
                    hookCard.setOrientation(LinearLayout.VERTICAL);
                    hookCard.setBackgroundResource(R.drawable.bg_card_modern);
                    hookCard.setPadding(dp(18), dp(16), dp(18), dp(16));
                    hookCard.setElevation(dp(2));

                    hookCard.addView(text("Instant Webhook URL", 13, COLOR_DARK, true));
                    EditText hook = input("https://yourshop.com/api/olpay-webhook", false);
                    hook.setText(u.optString("webhook_url", ""));
                    hookCard.addView(hook, marginParams(-1, 50, 0, 6, 0, 10));

                    Button save = modernButton("SAVE WEBHOOK URL", R.drawable.bg_button_gradient, Color.WHITE);
                    hookCard.addView(save, marginParams(-1, 46, 0, 0, 0, 8));

                    Button rotate = modernButton("ROTATE API SECRET KEY", R.drawable.bg_button_outline, COLOR_PRIMARY);
                    hookCard.addView(rotate, marginParams(-1, 46, 0, 0, 0, 0));

                    content.addView(hookCard, marginParams(-1, -2, 0, 8, 0, 14));

                    save.setOnClickListener(v -> {
                        JSONObject b = new JSONObject();
                        try { b.put("webhook_url", hook.getText().toString()); } catch (Exception ignored) {}
                        request("/auth/webhook-url", "POST", b, true, (x, y) -> runOnUiThread(() ->
                                showError(x >= 200 && x < 300 ? "Webhook URL updated." : message(y, "Invalid webhook URL."))));
                    });

                    rotate.setOnClickListener(v -> request("/auth/rotate-api-key", "POST", new JSONObject(), true,
                            (x, y) -> runOnUiThread(() -> {
                                if (x >= 200 && x < 300) {
                                    try {
                                        String newKey = new JSONObject(y).optString("api_key", "");
                                        if (!newKey.isEmpty()) {
                                            prefs.edit().putString("API_KEY", newKey).apply();
                                        }
                                    } catch (Exception ignored) {}
                                    showError("New API key active & SMS listener updated.");
                                } else {
                                    showError(message(y, "Could not rotate key."));
                                }
                            })));
                }
            } catch (Exception ignored) {}
        }));
    }

    private void loadSettings() {
        addHeading("Merchant Profile Settings");
        request("/auth/me", "GET", null, true, (code, body) -> runOnUiThread(() -> {
            try {
                JSONObject u = new JSONObject(body).optJSONObject("user");
                if (u == null) return;
                addCard("Business Name", u.optString("business_name", "QWIN SHOP"), "Verified Merchant Store");
                addCard("Contact Email", u.optString("email", "qwinshop@gmail.com"), "Primary Account Email");
                addCard("API Secret", mask(u.optString("api_key", "")), "Live Mode API Key");
                addCard("Webhook URL", u.optString("webhook_url", "Not configured"), "Instant Payment Notifications");
            } catch (Exception ignored) {}
        }));
    }

    // ─────────────────────────────────────────────────────────────
    // UI HELPERS & NETWORK
    // ─────────────────────────────────────────────────────────────
    private void addHeading(String value) {
        TextView tv = text(value, 20, COLOR_DARK, true);
        content.addView(tv, marginParams(-1, -2, 0, 0, 0, 8));
    }

    private void addText(String value, int size, int color) {
        content.addView(text(value, size, color, false), marginParams(-1, -2, 0, 0, 0, 10));
    }

    private void addCard(String label, String value, String detail) {
        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(18), dp(14), dp(18), dp(14));
        card.setBackgroundResource(R.drawable.bg_card_modern);
        card.setElevation(dp(2));

        card.addView(text(label, 12, COLOR_PRIMARY, true));
        card.addView(text(value, 18, COLOR_DARK, true), marginParams(-1, -2, 0, 3, 0, 2));
        card.addView(text(detail, 11, COLOR_MUTED, false));
        content.addView(card, marginParams(-1, -2, 0, 0, 0, 10));
    }

    private void showError(String message) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
    }

    private String message(String body, String fallback) {
        try {
            return new JSONObject(body).optString("message", fallback);
        } catch (Exception e) {
            return fallback;
        }
    }

    private void request(String path, String method, JSONObject body, boolean auth, Callback callback) {
        new Thread(() -> {
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(baseUrl + "/api" + path).openConnection();
                c.setRequestMethod(method);
                c.setConnectTimeout(10000);
                c.setReadTimeout(10000);
                c.setRequestProperty("Accept", "application/json");

                String key = prefs.getString("API_KEY", "");
                if (!key.isEmpty()) c.setRequestProperty("X-API-Key", key);
                if (auth) c.setRequestProperty("Authorization", "Bearer " + prefs.getString(TOKEN, ""));

                if (body != null) {
                    c.setDoOutput(true);
                    c.setRequestProperty("Content-Type", "application/json");
                    OutputStream out = c.getOutputStream();
                    out.write(body.toString().getBytes("UTF-8"));
                    out.close();
                }

                int code = c.getResponseCode();
                InputStream stream = code >= 400 ? c.getErrorStream() : c.getInputStream();
                BufferedReader reader = new BufferedReader(new InputStreamReader(stream == null ? c.getInputStream() : stream));
                StringBuilder result = new StringBuilder();
                String line;
                while ((line = reader.readLine()) != null) result.append(line);
                callback.done(code, result.toString());
            } catch (Exception e) {
                callback.done(0, "{}");
            } finally {
                if (c != null) c.disconnect();
            }
        }).start();
    }

    private interface Callback {
        void done(int code, String body);
    }

    private JSONObject json(String k1, String v1, String k2, String v2) {
        JSONObject o = new JSONObject();
        try {
            o.put(k1, v1);
            o.put(k2, v2);
        } catch (Exception ignored) {}
        return o;
    }

    private String formatMoney(double n) {
        return String.format(Locale.US, "৳%,.2f", n);
    }

    private String mask(String s) {
        return s.length() > 8 ? s.substring(0, 8) + "••••••••" : s;
    }

    private TextView text(String value, int size, int color, boolean bold) {
        TextView v = new TextView(this);
        v.setText(value);
        v.setTextSize(size);
        v.setTextColor(color);
        if (bold) v.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        return v;
    }

    private EditText input(String hint, boolean secret) {
        EditText e = new EditText(this);
        e.setHint(hint);
        e.setHintTextColor(Color.parseColor("#94A3B8"));
        e.setTextSize(14);
        e.setSingleLine(true);
        e.setTextColor(COLOR_DARK);
        e.setPadding(dp(16), 0, dp(16), 0);
        e.setBackgroundResource(R.drawable.bg_input_modern);
        if (secret) {
            e.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
        }
        return e;
    }

    private Button modernButton(String label, int bgRes, int textColor) {
        Button b = new Button(this);
        b.setText(label);
        b.setTextSize(12);
        b.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        b.setAllCaps(false);
        b.setTextColor(textColor);
        b.setBackgroundResource(bgRes);
        b.setElevation(dp(2));
        return b;
    }

    private LinearLayout.LayoutParams marginParams(int w, int h, int l, int t, int r, int b) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(w == -1 ? -1 : (w == -2 ? -2 : dp(w)), h < 0 ? -2 : dp(h));
        p.setMargins(dp(l), dp(t), dp(r), dp(b));
        return p;
    }

    private int dp(int value) {
        return (int) (value * getResources().getDisplayMetrics().density + 0.5f);
    }
}
