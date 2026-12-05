import 'package:flutter/material.dart';
import '../theme/app_fonts.dart';
import '../theme/app_theme.dart';
import '../services/api_service.dart';
import '../widgets/common_widgets.dart';

class OverviewScreen extends StatefulWidget {
  const OverviewScreen({super.key});

  @override
  State<OverviewScreen> createState() => _OverviewScreenState();
}

class _OverviewScreenState extends State<OverviewScreen> {
  bool _loading = true;
  double _verifiedAmount = 0;
  int _sessions = 0;
  int _pending = 0;
  int _wallets = 5;
  int _verifiedCount = 0;
  double _todayAmount = 0;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    final res = await ApiService().get('/dashboard/stats', auth: true);
    if (!mounted) return;
    if (res.isSuccess) {
      final data = res.json;
      final t = data['totals'] as Map<String, dynamic>? ?? {};
      setState(() {
        _verifiedAmount = parseDouble(t['verified_amount']);
        _sessions = parseInt(t['total_sessions']);
        _pending = parseInt(t['pending_count']);
        _verifiedCount = parseInt(t['verified_count']);
        _todayAmount = parseDouble(t['today_verified_amount']);
        _wallets = parseInt(data['active_wallets']) > 0 ? parseInt(data['active_wallets']) : 5;
        _loading = false;
      });
    } else {
      setState(() => _loading = false);
    }
  }

  String _fmtMoney(double v) {
    return '৳${v.toStringAsFixed(2).replaceAllMapped(RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))'), (Match m) => '${m[1]},')}';
  }

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      onRefresh: _load,
      color: AppColors.primary,
      child: SingleChildScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Revenue Hero Balance Card
            _buildHeroCard(),
            const SizedBox(height: 14),

            // 2-Column Responsive KPI Grid
            _buildKpiGrid(),
            const SizedBox(height: 16),

            // MFS Channels Row
            _buildMfsChannels(),
            const SizedBox(height: 16),

            // Quick Actions Bar
            _buildQuickActions(),
            const SizedBox(height: 16),
          ],
        ),
      ),
    );
  }

  /// Refined Revenue Hero Balance Card
  Widget _buildHeroCard() {
    return Container(
      width: double.infinity,
      decoration: BoxDecoration(
        gradient: const LinearGradient(
          colors: [
            Color(0xFF242052),
            Color(0xFF352E88),
            Color(0xFF5146E5),
          ],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        ),
        borderRadius: BorderRadius.circular(20),
        boxShadow: const [
          BoxShadow(
            color: Color(0x33242052),
            blurRadius: 18,
            offset: Offset(0, 8),
          ),
        ],
      ),
      padding: const EdgeInsets.all(20),
      child: _loading
          ? const Center(
              child: SizedBox(
                height: 100,
                child: Center(
                  child: CircularProgressIndicator(
                    color: Colors.white60,
                    strokeWidth: 2,
                  ),
                ),
              ),
            )
          : Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Top Row: Live Sync Pill + Verified Badge
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3.5),
                      decoration: BoxDecoration(
                        color: AppColors.success.withOpacity(0.22),
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(color: AppColors.success.withOpacity(0.45)),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Container(
                            width: 6,
                            height: 6,
                            decoration: const BoxDecoration(
                              color: Color(0xFF6EE7B7),
                              shape: BoxShape.circle,
                            ),
                          ),
                          const SizedBox(width: 5),
                          Text(
                            'Live Sync Active',
                            style: GoogleFonts.inter(
                              fontSize: 10,
                              fontWeight: FontWeight.w700,
                              color: const Color(0xFF6EE7B7),
                            ),
                          ),
                        ],
                      ),
                    ),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3.5),
                      decoration: BoxDecoration(
                        color: Colors.white.withOpacity(0.12),
                        borderRadius: BorderRadius.circular(20),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(Icons.verified_outlined, size: 12, color: Color(0xFF68D6FF)),
                          const SizedBox(width: 4),
                          Text(
                            'QWIN SHOP',
                            style: GoogleFonts.inter(
                              fontSize: 10.5,
                              color: Colors.white,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 14),

                // Balance Label & Prominent Amount
                Text(
                  'Total Revenue Verified',
                  style: GoogleFonts.inter(
                    fontSize: 12.5,
                    color: const Color(0xFFC7D2FE),
                    fontWeight: FontWeight.w500,
                    letterSpacing: 0.3,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  _fmtMoney(_verifiedAmount),
                  style: GoogleFonts.inter(
                    fontSize: 32,
                    fontWeight: FontWeight.w800,
                    color: Colors.white,
                    letterSpacing: -0.5,
                  ),
                ),
                const SizedBox(height: 14),

                // Summary Pills
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  children: [
                    _heroPill(Icons.receipt_outlined, '$_sessions Sessions'),
                    _heroPill(Icons.account_balance_wallet_outlined, '$_wallets Connected Wallets'),
                    _heroPill(Icons.trending_up, 'Today: ${_fmtMoney(_todayAmount)}'),
                  ],
                ),
              ],
            ),
    );
  }

  Widget _heroPill(IconData icon, String text) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: Colors.white.withOpacity(0.12),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: Colors.white.withOpacity(0.18)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 12, color: Colors.white70),
          const SizedBox(width: 5),
          Text(
            text,
            style: GoogleFonts.inter(
              fontSize: 11,
              color: Colors.white,
              fontWeight: FontWeight.w500,
            ),
          ),
        ],
      ),
    );
  }

  /// 2-Column Responsive KPI Grid
  Widget _buildKpiGrid() {
    return GridView.count(
      shrinkWrap: true,
      crossAxisCount: 2,
      crossAxisSpacing: 12,
      mainAxisSpacing: 12,
      childAspectRatio: 1.25,
      physics: const NeverScrollableScrollPhysics(),
      children: [
        _loading
            ? const LoadingCard()
            : StatCard(
                label: 'Verified Payments',
                value: '$_verifiedCount',
                subtitle: 'Successful transactions',
                accentColor: AppColors.success,
                icon: Icons.check_circle_outline,
              ),
        _loading
            ? const LoadingCard()
            : StatCard(
                label: 'Payment Sessions',
                value: '$_sessions',
                subtitle: 'Total checkout sessions',
                accentColor: AppColors.primary,
                icon: Icons.receipt_long_outlined,
              ),
        _loading
            ? const LoadingCard()
            : StatCard(
                label: 'Pending Payments',
                value: '$_pending',
                subtitle: 'Awaiting MFS SMS',
                accentColor: AppColors.warning,
                icon: Icons.access_time_outlined,
              ),
        _loading
            ? const LoadingCard()
            : StatCard(
                label: 'Connected Wallets',
                value: '$_wallets',
                subtitle: 'Active MFS channels',
                accentColor: AppColors.accent,
                icon: Icons.account_balance_wallet_outlined,
              ),
      ],
    );
  }

  /// MFS Channel Strip
  Widget _buildMfsChannels() {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.border),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceAround,
        children: [
          _channelPill('bKash', AppColors.bkash),
          _channelPill('Nagad', AppColors.nagad),
          _channelPill('Rocket', AppColors.rocket),
          _channelPill('Upay', AppColors.upay),
          _channelPill('Pocket', AppColors.pocket),
        ],
      ),
    );
  }

  Widget _channelPill(String name, Color color) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 38,
          height: 38,
          decoration: BoxDecoration(
            color: color.withOpacity(0.12),
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: color.withOpacity(0.25)),
          ),
          child: Center(
            child: Text(
              name.substring(0, 1),
              style: GoogleFonts.inter(
                fontSize: 16,
                fontWeight: FontWeight.w800,
                color: color,
              ),
            ),
          ),
        ),
        const SizedBox(height: 4),
        Text(
          name,
          style: GoogleFonts.inter(
            fontSize: 10.5,
            fontWeight: FontWeight.w600,
            color: AppColors.textPrimary,
          ),
        ),
      ],
    );
  }

  /// Quick Actions Bar
  Widget _buildQuickActions() {
    return Container(
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.border),
      ),
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Quick Actions',
            style: GoogleFonts.inter(
              fontSize: 13,
              fontWeight: FontWeight.w700,
              color: AppColors.textPrimary,
            ),
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(
                child: _actionButton(
                  icon: Icons.refresh,
                  label: 'Refresh',
                  onTap: _load,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: _actionButton(
                  icon: Icons.bolt,
                  label: 'Live Status',
                  onTap: () {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(
                        content: Text('Auto-verification active on 5 wallets'),
                        duration: Duration(seconds: 2),
                      ),
                    );
                  },
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _actionButton({
    required IconData icon,
    required String label,
    required VoidCallback onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(10),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 10),
        decoration: BoxDecoration(
          color: AppColors.primaryLight,
          borderRadius: BorderRadius.circular(10),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, size: 16, color: AppColors.primary),
            const SizedBox(width: 6),
            Text(
              label,
              style: GoogleFonts.inter(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: AppColors.primary,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
