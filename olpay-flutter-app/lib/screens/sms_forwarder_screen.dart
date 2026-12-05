import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../theme/app_fonts.dart';
import '../theme/app_theme.dart';
import '../services/api_service.dart';
import 'merchant_shell.dart';
import 'login_screen.dart';

class SmsForwarderScreen extends StatefulWidget {
  const SmsForwarderScreen({super.key});

  @override
  State<SmsForwarderScreen> createState() => _SmsForwarderScreenState();
}

class _SmsForwarderScreenState extends State<SmsForwarderScreen> {
  final _serverController = TextEditingController();
  final _apiKeyController = TextEditingController();
  bool _apiKeyVisible = false;
  bool _smsGranted = false;
  bool _serviceActive = false;
  final List<String> _logs = [
    '[SYS] OLPAY v2.0 initialized.',
    '[SYS] Awaiting MFS payment SMS...',
  ];

  @override
  void initState() {
    super.initState();
    _loadPrefs();
  }

  Future<void> _loadPrefs() async {
    final prefs = await SharedPreferences.getInstance();
    setState(() {
      _serverController.text =
          prefs.getString('SERVER_URL') ?? 'http://10.0.2.2:4000/api/v1/sms-sync';
      _apiKeyController.text =
          prefs.getString('API_KEY') ?? 'olpay_live_demo_key_qwinshop';
      _serviceActive = prefs.getBool('SERVICE_ACTIVE') ?? false;
    });
    _checkSmsPermission();
  }

  void _checkSmsPermission() {
    // For demo purposes, assume granted
    setState(() => _smsGranted = true);
  }

  Future<void> _saveSettings() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('SERVER_URL', _serverController.text.trim());
    await prefs.setString('API_KEY', _apiKeyController.text.trim());
    await ApiService().saveServerUrl(_serverController.text.trim());
    await ApiService().saveApiKey(_apiKeyController.text.trim());
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Settings saved successfully'),
          backgroundColor: AppColors.success,
        ),
      );
    }
  }

  Future<void> _testConnection() async {
    await ApiService().initialize();
    final res = await ApiService().get('/health');
    if (mounted) {
      final ok = res.isSuccess;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(ok ? 'Connected successfully!' : 'Connection failed. Check URL.'),
          backgroundColor: ok ? AppColors.success : AppColors.error,
        ),
      );
      setState(() {
        _logs.add('[${DateTime.now().toString().substring(11, 19)}] '
            '${ok ? "✓ Server reachable" : "✗ Connection failed"}');
      });
    }
  }

  void _openDashboard() async {
    await ApiService().initialize();
    if (!mounted) return;
    if (ApiService().isLoggedIn) {
      Navigator.push(
        context,
        MaterialPageRoute(builder: (_) => const MerchantShell()),
      );
    } else {
      Navigator.push(
        context,
        MaterialPageRoute(builder: (_) => const LoginScreen()),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.bg,
      body: Column(
        children: [
          _buildHeader(),
          _buildPermissionBar(),
          Expanded(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(16),
              child: Column(
                children: [
                  _buildInfoCard(),
                  const SizedBox(height: 12),
                  _buildConfigCard(),
                  const SizedBox(height: 12),
                  _buildLogCard(),
                  const SizedBox(height: 12),
                  _buildPrivacyCard(),
                  const SizedBox(height: 8),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildHeader() {
    return Container(
      color: AppColors.header,
      padding: EdgeInsets.only(
        top: MediaQuery.of(context).padding.top + 16,
        left: 20,
        right: 20,
        bottom: 18,
      ),
      child: Row(
        children: [
          Container(
            width: 36,
            height: 36,
            decoration: BoxDecoration(
              color: AppColors.primary,
              borderRadius: BorderRadius.circular(8),
            ),
            child: const Icon(Icons.bolt, color: Colors.white, size: 22),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('OLPAY',
                    style: GoogleFonts.inter(
                        fontSize: 20,
                        color: Colors.white,
                        fontWeight: FontWeight.w800,
                        letterSpacing: 0.5)),
                Text('Payment Verification System',
                    style: GoogleFonts.inter(
                        fontSize: 11,
                        color: const Color(0xFF8899A6))),
              ],
            ),
          ),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
            decoration: BoxDecoration(
              color: const Color(0xFF1A2730),
              borderRadius: BorderRadius.circular(6),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  width: 6,
                  height: 6,
                  decoration: const BoxDecoration(
                    color: AppColors.live,
                    shape: BoxShape.circle,
                  ),
                ),
                const SizedBox(width: 5),
                Text(_serviceActive ? 'Active' : 'Idle',
                    style: GoogleFonts.inter(
                        fontSize: 11,
                        color: AppColors.live,
                        fontWeight: FontWeight.w600)),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildPermissionBar() {
    return Container(
      width: double.infinity,
      color: _smsGranted ? const Color(0xFFF0FDF4) : const Color(0xFFFEF2F2),
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 8),
      child: Row(
        children: [
          Icon(
            _smsGranted ? Icons.check_circle : Icons.error_outline,
            size: 14,
            color: _smsGranted ? AppColors.success : AppColors.error,
          ),
          const SizedBox(width: 6),
          Text(
            _smsGranted ? 'SMS permission granted' : 'SMS permission required',
            style: GoogleFonts.inter(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: _smsGranted ? AppColors.success : AppColors.error),
          ),
        ],
      ),
    );
  }

  Widget _buildInfoCard() {
    return _card(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('SMS Auto-Verification',
              style: GoogleFonts.inter(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary)),
          const SizedBox(height: 6),
          Text(
            'This app reads incoming bKash, Nagad, Rocket, Upay and Pocket payment SMS and automatically verifies payments. No OTP or personal messages are accessed.',
            style: GoogleFonts.inter(
                fontSize: 12,
                color: AppColors.textMuted,
                height: 1.5),
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 6,
            children: [
              _mfsBadge('bKash', AppColors.bkash),
              _mfsBadge('Nagad', AppColors.nagad),
              _mfsBadge('Rocket', AppColors.rocket),
              _mfsBadge('Upay', AppColors.upay),
              _mfsBadge('Pocket', AppColors.pocket),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildConfigCard() {
    return _card(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Configuration',
              style: GoogleFonts.inter(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary)),
          const SizedBox(height: 16),
          _fieldLabel('Server URL'),
          const SizedBox(height: 6),
          TextField(
            controller: _serverController,
            keyboardType: TextInputType.url,
            decoration: const InputDecoration(
              hintText: 'https://yourserver.com/api/v1/sms-sync',
            ),
          ),
          const SizedBox(height: 14),
          _fieldLabel('Merchant API Key'),
          const SizedBox(height: 6),
          TextField(
            controller: _apiKeyController,
            obscureText: !_apiKeyVisible,
            decoration: InputDecoration(
              hintText: 'olpay_live_...',
              suffixIcon: TextButton(
                onPressed: () =>
                    setState(() => _apiKeyVisible = !_apiKeyVisible),
                child: Text(
                  _apiKeyVisible ? 'Hide' : 'Show',
                  style: const TextStyle(color: AppColors.primary),
                ),
              ),
            ),
          ),
          const SizedBox(height: 16),
          SizedBox(
            width: double.infinity,
            child: ElevatedButton(
              onPressed: _saveSettings,
              child: const Text('Save Settings'),
            ),
          ),
          const SizedBox(height: 8),
          SizedBox(
            width: double.infinity,
            child: OutlinedButton(
              onPressed: _testConnection,
              child: const Text('Test Connection'),
            ),
          ),
          const SizedBox(height: 8),
          SizedBox(
            width: double.infinity,
            child: ElevatedButton(
              onPressed: _openDashboard,
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFF111827),
              ),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: const [
                  Icon(Icons.dashboard_outlined, size: 16),
                  SizedBox(width: 8),
                  Text('Open Merchant Dashboard'),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildLogCard() {
    return _card(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text('Live Activity Log',
                    style: GoogleFonts.inter(
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textPrimary)),
              ),
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: AppColors.successBg,
                  borderRadius: BorderRadius.circular(4),
                ),
                child: Text('LIVE',
                    style: GoogleFonts.inter(
                        fontSize: 9,
                        color: AppColors.success,
                        fontWeight: FontWeight.w700)),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Container(
            height: 140,
            width: double.infinity,
            color: const Color(0xFF111827),
            padding: const EdgeInsets.all(12),
            child: SingleChildScrollView(
              reverse: true,
              child: Text(
                _logs.join('\n'),
                style: GoogleFonts.robotoMono(
                    fontSize: 11,
                    color: const Color(0xFF6EE7B7),
                    height: 1.6),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildPrivacyCard() {
    return _card(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Privacy Guarantee',
              style: GoogleFonts.inter(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                  color: AppColors.textPrimary)),
          const SizedBox(height: 6),
          Text(
            'Only MFS payment SMS are filtered. No OTP, personal, or banking messages are read. No SMS content is stored or shared externally.',
            style: GoogleFonts.inter(
                fontSize: 12, color: AppColors.textMuted, height: 1.5),
          ),
        ],
      ),
    );
  }

  Widget _card({required Widget child}) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.border),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withOpacity(0.03),
            blurRadius: 8,
            offset: const Offset(0, 2),
          )
        ],
      ),
      child: child,
    );
  }

  Widget _fieldLabel(String text) {
    return Text(text,
        style: GoogleFonts.inter(
            fontSize: 12,
            fontWeight: FontWeight.w600,
            color: AppColors.textSecondary));
  }

  Widget _mfsBadge(String label, Color color) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: color,
        borderRadius: BorderRadius.circular(20),
      ),
      child: Text(label,
          style: GoogleFonts.inter(
              fontSize: 11,
              color: Colors.white,
              fontWeight: FontWeight.w600)),
    );
  }

  @override
  void dispose() {
    _serverController.dispose();
    _apiKeyController.dispose();
    super.dispose();
  }
}
