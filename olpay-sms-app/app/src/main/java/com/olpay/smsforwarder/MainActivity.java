package com.olpay.smsforwarder;

import android.Manifest;
import android.animation.ObjectAnimator;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.ConnectivityManager;
import android.net.NetworkInfo;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AlertDialog;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public class MainActivity extends AppCompatActivity {

    private static final int SMS_PERMISSION_CODE = 101;
    private static final String PREFS_NAME = "OLPAY_PREFS";
    private static final String LOG_KEY = "SMS_LOGS";
    private static final int MAX_LOGS = 50;

    private EditText etServerUrl, etApiKey;
    private Button btnSave, btnTest, btnToggleApiKey;
    private Button btnMerchantDashboard;
    private TextView tvStatus, tvPermissionStatus, tvLogArea, tvVersion;
    private View tvStatusDot;
    private LinearLayout layoutConnected, layoutDisconnected;
    private View statusCard;
    private ScrollView logScrollView;

    private SharedPreferences prefs;
    private boolean apiKeyVisible = false;

    private BroadcastReceiver smsLogReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if ("com.olpay.SMS_LOG_UPDATE".equals(intent.getAction())) {
                String logEntry = intent.getStringExtra("log_entry");
                if (logEntry != null) {
                    addLogEntry(logEntry);
                }
            }
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Status bar color
        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        window.setStatusBarColor(0xFF1A237E);

        setContentView(R.layout.activity_main);

        prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);

        // Bind views
        etServerUrl = findViewById(R.id.etServerUrl);
        etApiKey = findViewById(R.id.etApiKey);
        btnSave = findViewById(R.id.btnSave);
        btnTest = findViewById(R.id.btnTest);
        btnToggleApiKey = findViewById(R.id.btnToggleApiKey);
        btnMerchantDashboard = findViewById(R.id.btnMerchantDashboard);
        tvStatus = findViewById(R.id.tvStatus);
        tvStatusDot = findViewById(R.id.tvStatusDot);
        tvPermissionStatus = findViewById(R.id.tvPermissionStatus);
        tvLogArea = findViewById(R.id.tvLogArea);
        tvVersion = findViewById(R.id.tvVersion);
        logScrollView = findViewById(R.id.logScrollView);
        statusCard = findViewById(R.id.statusCard);

        // Load saved prefs
        etServerUrl.setText(prefs.getString("SERVER_URL", ""));
        etApiKey.setText(prefs.getString("API_KEY", ""));

        // Version text
        try {
            String versionName = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            tvVersion.setText("v" + versionName);
        } catch (Exception e) {
            tvVersion.setText("v1.0");
        }

        // Toggle API key visibility
        btnToggleApiKey.setOnClickListener(v -> {
            apiKeyVisible = !apiKeyVisible;
            etApiKey.setInputType(apiKeyVisible
                    ? InputType.TYPE_CLASS_TEXT
                    : InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_PASSWORD);
            etApiKey.setSelection(etApiKey.getText().length());
            btnToggleApiKey.setText(apiKeyVisible ? "Hide" : "Show");
        });

        // Save button
        btnSave.setOnClickListener(v -> {
            String url = etServerUrl.getText().toString().trim();
            String key = etApiKey.getText().toString().trim();
            if (url.isEmpty() || key.isEmpty()) {
                showToastError("Server URL এবং API Key দিন!");
                return;
            }
            if (!url.startsWith("http")) {
                showToastError("URL অবশ্যই http:// বা https:// দিয়ে শুরু হতে হবে");
                return;
            }
            prefs.edit()
                    .putString("SERVER_URL", url)
                    .putString("API_KEY", key)
                    .putBoolean("CONFIGURED", true)
                    .apply();
            animateSaveSuccess();
            updateStatus();
            addLogEntry("[SYSTEM] Settings saved. Listening for MFS SMS...");
        });

        // Test connection button
        btnTest.setOnClickListener(v -> {
            String url = prefs.getString("SERVER_URL", "");
            String key = prefs.getString("API_KEY", "");
            if (url.isEmpty() || key.isEmpty()) {
                showToastError("আগে Settings Save করুন!");
                return;
            }
            btnTest.setText("Testing...");
            btnTest.setEnabled(false);
            testConnection(url, key);
        });

        btnMerchantDashboard.setOnClickListener(v ->
                startActivity(new Intent(this, MerchantActivity.class)));

        // Permission check
        checkAndRequestPermissions();
        updateStatus();
        loadLogs();

        // Register broadcast receiver for live log updates
        IntentFilter filter = new IntentFilter("com.olpay.SMS_LOG_UPDATE");
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(smsLogReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            registerReceiver(smsLogReceiver, filter);
        }
    }

    private void checkAndRequestPermissions() {
        String[] permissions = {
                Manifest.permission.RECEIVE_SMS
        };
        boolean allGranted = true;
        for (String perm : permissions) {
            if (ContextCompat.checkSelfPermission(this, perm) != PackageManager.PERMISSION_GRANTED) {
                allGranted = false;
                break;
            }
        }
        if (!allGranted) {
            showPermissionExplanationDialog(permissions);
        } else {
            updatePermissionStatus(true);
        }
    }

    private void showPermissionExplanationDialog(String[] permissions) {
        new AlertDialog.Builder(this)
                .setTitle("SMS Permission প্রয়োজন")
                .setMessage("OLPAY Auto Verifier শুধুমাত্র bKash, Nagad, Rocket, Upay ও Pocket-এর payment SMS পড়বে। আপনার ব্যক্তিগত, ব্যাংক বা OTP SMS কখনোই পড়বে না বা পাঠাবে না।\n\nAutomatically payment verify করতে SMS Permission প্রয়োজন।")
                .setPositiveButton("Permission দিন", (dialog, which) ->
                        ActivityCompat.requestPermissions(this, permissions, SMS_PERMISSION_CODE))
                .setNegativeButton("পরে দিব", (dialog, which) ->
                        updatePermissionStatus(false))
                .setCancelable(false)
                .show();
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == SMS_PERMISSION_CODE) {
            boolean granted = grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            updatePermissionStatus(granted);
            if (granted) {
                addLogEntry("[SYSTEM] SMS Permission granted. App is active.");
            } else {
                addLogEntry("[WARNING] SMS Permission denied. Auto-verify will NOT work.");
            }
        }
    }

    private void updatePermissionStatus(boolean granted) {
        if (tvPermissionStatus == null) return;
        if (granted) {
            tvPermissionStatus.setText("✅ SMS Permission Granted");
            tvPermissionStatus.setTextColor(0xFF4CAF50);
        } else {
            tvPermissionStatus.setText("❌ SMS Permission Denied — tap to grant");
            tvPermissionStatus.setTextColor(0xFFE53935);
            tvPermissionStatus.setOnClickListener(v -> checkAndRequestPermissions());
        }
    }

    private void updateStatus() {
        boolean configured = prefs.getBoolean("CONFIGURED", false);
        boolean hasPerm = ContextCompat.checkSelfPermission(this, Manifest.permission.RECEIVE_SMS)
                == PackageManager.PERMISSION_GRANTED;

        if (configured && hasPerm) {
            tvStatus.setText("Active — SMS ভেরিফাই চলছে");
            if (tvStatusDot.getBackground() != null) tvStatusDot.getBackground().setTint(0xFF4CAF50);
            if (layoutConnected != null) layoutConnected.setVisibility(View.VISIBLE);
            if (layoutDisconnected != null) layoutDisconnected.setVisibility(View.GONE);
        } else {
            tvStatus.setText("Inactive — Setup করুন");
            if (tvStatusDot.getBackground() != null) tvStatusDot.getBackground().setTint(0xFFE53935);
            if (layoutConnected != null) layoutConnected.setVisibility(View.GONE);
            if (layoutDisconnected != null) layoutDisconnected.setVisibility(View.VISIBLE);
        }
    }

    private void testConnection(String serverUrl, String apiKey) {
        new Thread(() -> {
            try {
                // Test with a simple GET to see if server is reachable
                String baseUrl = serverUrl.trim()
                        .replaceFirst("/api/v1/sms-sync/?$", "")
                        .replaceFirst("/+$", "");
                URL url = new URL(baseUrl + "/api/health");
                HttpURLConnection conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("GET");
                conn.setConnectTimeout(8000);
                conn.setReadTimeout(8000);
                int code = conn.getResponseCode();
                conn.disconnect();

                runOnUiThread(() -> {
                    btnTest.setText("Test Connection");
                    btnTest.setEnabled(true);
                    if (code >= 200 && code < 500) {
                        new AlertDialog.Builder(this)
                                .setTitle("✅ Connection Successful")
                                .setMessage("Server সংযোগ সফল হয়েছে! (HTTP " + code + ")\n\nApp এখন SMS ভেরিফাই করতে প্রস্তুত।")
                                .setPositiveButton("OK", null)
                                .show();
                        addLogEntry("[TEST] Server connection OK — HTTP " + code);
                    } else {
                        showConnectionError("Server HTTP " + code + " response দিয়েছে।");
                        addLogEntry("[TEST] Server responded HTTP " + code);
                    }
                });
            } catch (Exception e) {
                runOnUiThread(() -> {
                    btnTest.setText("Test Connection");
                    btnTest.setEnabled(true);
                    showConnectionError("Server reach করা যায়নি: " + e.getMessage());
                    addLogEntry("[TEST] Connection failed: " + e.getMessage());
                });
            }
        }).start();
    }

    private void showConnectionError(String msg) {
        new AlertDialog.Builder(this)
                .setTitle("❌ Connection Failed")
                .setMessage(msg + "\n\nServer URL এবং Network connection চেক করুন।")
                .setPositiveButton("OK", null)
                .show();
    }

    private void animateSaveSuccess() {
        Toast.makeText(this, "✅ Settings Saved! Listening for SMS...", Toast.LENGTH_LONG).show();
        btnSave.setText("✅ Saved!");
        new Handler(Looper.getMainLooper()).postDelayed(() -> btnSave.setText("Save Settings"), 2000);
    }

    // ─── Log Management ──────────────────────────────────────────────────────
    public void addLogEntry(String entry) {
        runOnUiThread(() -> {
            String timestamp = new SimpleDateFormat("HH:mm:ss", Locale.getDefault()).format(new Date());
            String line = "[" + timestamp + "] " + entry + "\n";

            // Prepend to logs
            String existing = tvLogArea.getText().toString();
            String newLogs = line + existing;
            // Trim old logs
            String[] lines = newLogs.split("\n");
            if (lines.length > MAX_LOGS) {
                StringBuilder sb = new StringBuilder();
                for (int i = 0; i < MAX_LOGS; i++) sb.append(lines[i]).append("\n");
                newLogs = sb.toString();
            }
            tvLogArea.setText(newLogs);
            // Save to prefs
            prefs.edit().putString(LOG_KEY, newLogs).apply();
        });
    }

    private void loadLogs() {
        String saved = prefs.getString(LOG_KEY, "");
        if (saved.isEmpty()) {
            tvLogArea.setText("[SYSTEM] App started. Waiting for MFS SMS...\n");
        } else {
            tvLogArea.setText(saved);
        }
    }

    private void showToastError(String msg) {
        Toast.makeText(this, msg, Toast.LENGTH_SHORT).show();
    }

    @Override
    protected void onResume() {
        super.onResume();
        updateStatus();
        updatePermissionStatus(ContextCompat.checkSelfPermission(this, Manifest.permission.RECEIVE_SMS)
                == PackageManager.PERMISSION_GRANTED);
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        try {
            unregisterReceiver(smsLogReceiver);
        } catch (Exception ignored) {}
    }

    // Static method for SmsReceiver to add logs via broadcast
    public static void broadcastLog(Context context, String entry) {
        Intent intent = new Intent("com.olpay.SMS_LOG_UPDATE");
        intent.setPackage(context.getPackageName());
        intent.putExtra("log_entry", entry);
        context.sendBroadcast(intent);
    }
}
