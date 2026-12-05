import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../theme/app_fonts.dart';
import '../theme/app_theme.dart';
import '../services/api_service.dart';
import '../widgets/common_widgets.dart';
import 'login_screen.dart';

class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  bool _loading = true;
  Map<String, dynamic> _user = {};
  final _webhookCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    final res = await ApiService().get('/auth/me', auth: true);
    if (!mounted) return;
    final user = res.json['user'] as Map<String, dynamic>? ?? {};
    setState(() {
      _user = user;
      _webhookCtrl.text = user['webhook_url']?.toString() ?? '';
      _loading = false;
    });
  }

  Future<void> _saveWebhook() async {
    final res = await ApiService().post(
      '/auth/webhook-url',
      {'webhook_url': _webhookCtrl.text.trim()},
      auth: true,
    );
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(
      content: Text(res.isSuccess ? 'Webhook URL saved' : 'Failed to save'),
      backgroundColor: res.isSuccess ? AppColors.success : AppColors.error,
    ));
  }

  Future<void> _rotateKey() async {
    final res = await ApiService().post('/auth/rotate-api-key', {}, auth: true);
    if (!mounted) return;
    if (res.isSuccess) {
      final newKey = res.json['api_key']?.toString() ?? '';
      if (newKey.isNotEmpty) await ApiService().saveApiKey(newKey);
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
        content: Text('API key rotated successfully'),
        backgroundColor: AppColors.success,
      ));
    } else {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
        content: Text('Could not rotate key'),
        backgroundColor: AppColors.error,
      ));
    }
  }

  void _logout() async {
    await ApiService().logout();
    if (!mounted) return;
    Navigator.pushAndRemoveUntil(
      context,
      MaterialPageRoute(builder: (_) => const LoginScreen()),
      (_) => false,
    );
  }

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const SectionHeader(
            title: 'Account Settings',
            subtitle: 'Manage your merchant profile and API keys',
          ),
          if (_loading)
            const LoadingCard(height: 180)
          else ...[
            // Profile card
            _sectionCard(
              title: 'Profile',
              children: [
                InfoRow(
                  label: 'Business Name',
                  value: _user['business_name']?.toString() ?? 'QWIN SHOP',
                ),
                InfoRow(
                  label: 'Email',
                  value: _user['email']?.toString() ?? '',
                ),
                InfoRow(
                  label: 'KYC Status',
                  value: _user['kyc_status']?.toString() ?? 'verified',
                ),
              ],
            ),
            const SizedBox(height: 12),
            // API card
            _sectionCard(
              title: 'API Configuration',
              children: [
                Padding(
                  padding: const EdgeInsets.symmetric(
                      horizontal: 14, vertical: 12),
                  child: Row(
                    children: [
                      Expanded(
                        child: Text('API Key',
                            style: GoogleFonts.inter(
                                fontSize: 12, color: AppColors.textMuted)),
                      ),
                      GestureDetector(
                        onTap: () {
                          final key = _user['api_key']?.toString() ?? '';
                          Clipboard.setData(ClipboardData(text: key));
                          ScaffoldMessenger.of(context).showSnackBar(
                            const SnackBar(content: Text('API key copied')),
                          );
                        },
                        child: Row(
                          children: [
                            Text(
                              _maskKey(_user['api_key']?.toString() ?? ''),
                              style: GoogleFonts.robotoMono(
                                  fontSize: 11,
                                  color: AppColors.textPrimary),
                            ),
                            const SizedBox(width: 6),
                            const Icon(Icons.copy_outlined,
                                size: 13, color: AppColors.textMuted),
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
                const Divider(height: 1),
                Padding(
                  padding: const EdgeInsets.symmetric(
                      horizontal: 14, vertical: 10),
                  child: SizedBox(
                    width: double.infinity,
                    child: OutlinedButton.icon(
                      icon: const Icon(Icons.refresh, size: 16),
                      label: const Text('Rotate API Key'),
                      onPressed: _rotateKey,
                      style: OutlinedButton.styleFrom(
                        foregroundColor: AppColors.warning,
                        side: const BorderSide(color: AppColors.warning),
                        padding: const EdgeInsets.symmetric(vertical: 12),
                      ),
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            // Webhook card
            _sectionCard(
              title: 'Webhook URL',
              children: [
                Padding(
                  padding: const EdgeInsets.symmetric(
                      horizontal: 14, vertical: 12),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Receive payment events at your server',
                        style: GoogleFonts.inter(
                            fontSize: 12, color: AppColors.textMuted),
                      ),
                      const SizedBox(height: 10),
                      TextField(
                        controller: _webhookCtrl,
                        decoration: const InputDecoration(
                          hintText: 'https://yourshop.com/webhook',
                        ),
                      ),
                      const SizedBox(height: 10),
                      SizedBox(
                        width: double.infinity,
                        child: ElevatedButton(
                          onPressed: _saveWebhook,
                          child: const Text('Save Webhook URL'),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 20),
            // Logout
            SizedBox(
              width: double.infinity,
              child: OutlinedButton.icon(
                icon: const Icon(Icons.logout, size: 16),
                label: const Text('Sign Out'),
                onPressed: _logout,
                style: OutlinedButton.styleFrom(
                  foregroundColor: AppColors.error,
                  side: const BorderSide(color: AppColors.error),
                  padding: const EdgeInsets.symmetric(vertical: 14),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _sectionCard({
    required String title,
    required List<Widget> children,
  }) {
    return Container(
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 12, 14, 10),
            child: Text(title,
                style: GoogleFonts.inter(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textMuted,
                    letterSpacing: 0.3)),
          ),
          const Divider(height: 1),
          ...children,
        ],
      ),
    );
  }

  String _maskKey(String key) {
    if (key.isEmpty) return '—';
    if (key.length <= 10) return key;
    return '${key.substring(0, 10)}••••';
  }

  @override
  void dispose() {
    _webhookCtrl.dispose();
    super.dispose();
  }
}
