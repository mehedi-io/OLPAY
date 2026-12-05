package com.olpay.smsforwarder;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.telephony.SmsMessage;
import android.util.Log;

import org.json.JSONObject;

import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class SmsReceiver extends BroadcastReceiver {
    private static final String TAG = "OLPAY_SMS";
    private static final ExecutorService EXECUTOR = Executors.newCachedThreadPool();

    // ─── Strict MFS Sender Filter ────────────────────────────────────────────
    // ONLY these official sender IDs are allowed. All personal/bank/OTP SMS are ignored.
    private static final String[] MFS_SENDERS = {
        "bkash", "nagad", "rocket", "upay", "pocket",
        "16216",  // bKash short code
        "16268",  // Nagad short code
        "01713000989", // bKash helpline (some regions send from this)
        "dbbl",   // Dutch Bangla (Rocket)
        "01770-088000" // Nagad
    };

    @Override
    public void onReceive(Context context, Intent intent) {
        if (!"android.provider.Telephony.SMS_RECEIVED".equals(intent.getAction())) return;

        Bundle bundle = intent.getExtras();
        if (bundle == null) return;

        Object[] pdus = (Object[]) bundle.get("pdus");
        String format = bundle.getString("format");
        if (pdus == null) return;

        String sender = null;
        StringBuilder bodyBuilder = new StringBuilder();
        for (Object pdu : pdus) {
            SmsMessage sms;
            try {
                if (format != null) {
                    sms = SmsMessage.createFromPdu((byte[]) pdu, format);
                } else {
                    sms = SmsMessage.createFromPdu((byte[]) pdu);
                }
            } catch (Exception e) {
                continue;
            }

            if (sms == null) continue;

            String messageSender = sms.getDisplayOriginatingAddress();
            String body = sms.getMessageBody();

            if (messageSender == null || body == null) continue;
            if (sender == null) sender = messageSender;
            bodyBuilder.append(body);
        }

        String body = bodyBuilder.toString();
        if (sender == null || body.isEmpty()) return;
        String senderLower = sender.toLowerCase(Locale.ROOT).replaceAll("[\\s\\-]", "");

            // ─── STRICT PRIVACY FILTER ───────────────────────────────────────
            // Only process SMS from official MFS payment providers.
            // Personal SMS, Bank OTP, and all other messages are completely ignored.
            boolean isMFS = false;
            for (String mfs : MFS_SENDERS) {
                if (senderLower.equals(mfs.toLowerCase(Locale.ROOT).replaceAll("[\\s\\-]", ""))) {
                    isMFS = true;
                    break;
                }
            }

            if (!isMFS) {
                Log.d(TAG, "IGNORED (not MFS): " + sender);
                // Do NOT log content of personal SMS
                return;
            }

            // ─── It's a valid MFS payment SMS ────────────────────────────────
            Log.d(TAG, "MFS SMS received from: " + sender);
        MainActivity.broadcastLog(context, "[SMS] Payment received from approved provider");

        PendingResult pendingResult = goAsync();
        final String finalSender = sender;
        EXECUTOR.execute(() -> {
            try {
                forwardToServer(context, finalSender, body);
            } finally {
                pendingResult.finish();
            }
        });
    }

    private void forwardToServer(Context context, String sender, String body) {
        SharedPreferences prefs = context.getSharedPreferences("OLPAY_PREFS", Context.MODE_PRIVATE);
        String serverUrl = prefs.getString("SERVER_URL", "");
        String apiKey = prefs.getString("API_KEY", "");

        if (serverUrl.isEmpty() || apiKey.isEmpty()) {
            Log.w(TAG, "Server URL or API Key not configured. Skipping.");
            MainActivity.broadcastLog(context, "[WARNING] Server not configured! Settings-এ URL ও API Key দিন।");
            return;
        }

        HttpURLConnection conn = null;
        try {
                URL url = new URL(serverUrl);
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
                conn.setRequestProperty("x-api-key", apiKey);
                conn.setRequestProperty("User-Agent", "OLPAY-SMS-App/1.0");
                conn.setDoOutput(true);
                conn.setConnectTimeout(15000);
                conn.setReadTimeout(15000);

                JSONObject payload = new JSONObject();
                payload.put("sender", sender);
                payload.put("message", body);
                String timestamp = String.valueOf(System.currentTimeMillis() / 1000L);
                payload.put("timestamp", timestamp);

                String signedContent = timestamp + "." + sender + "." + body;
                Mac mac = Mac.getInstance("HmacSHA256");
                mac.init(new SecretKeySpec(apiKey.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
                byte[] digest = mac.doFinal(signedContent.getBytes(StandardCharsets.UTF_8));
                StringBuilder signature = new StringBuilder();
                for (byte b : digest) {
                    signature.append(String.format(Locale.US, "%02x", b));
                }
                conn.setRequestProperty("x-olpay-timestamp", timestamp);
                conn.setRequestProperty("x-olpay-signature", signature.toString());

                byte[] bytes = payload.toString().getBytes(StandardCharsets.UTF_8);
                OutputStream os = conn.getOutputStream();
                os.write(bytes);
                os.flush();
                os.close();

                int responseCode = conn.getResponseCode();

                if (responseCode == 200 || responseCode == 201) {
                    Log.d(TAG, "SMS forwarded successfully. HTTP " + responseCode);
                    MainActivity.broadcastLog(context, "[✅ SUCCESS] Payment SMS sent to server — HTTP " + responseCode);
                } else {
                    Log.w(TAG, "Server returned HTTP " + responseCode);
                    MainActivity.broadcastLog(context, "[⚠️ ERROR] Server returned HTTP " + responseCode);
                }

        } catch (Exception e) {
                Log.e(TAG, "Error forwarding SMS: " + e.getMessage());
                MainActivity.broadcastLog(context, "[❌ FAILED] " + e.getMessage());
        } finally {
            if (conn != null) conn.disconnect();
        }
    }
}
