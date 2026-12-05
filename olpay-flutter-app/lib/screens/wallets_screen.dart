import 'package:flutter/material.dart';
import '../theme/app_theme.dart';
import '../services/api_service.dart';
import '../widgets/common_widgets.dart';

class WalletsScreen extends StatefulWidget {
  const WalletsScreen({super.key});

  @override
  State<WalletsScreen> createState() => _WalletsScreenState();
}

class _WalletsScreenState extends State<WalletsScreen> {
  bool _loading = true;
  List<dynamic> _wallets = [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    final res = await ApiService().get('/wallets', auth: true);
    if (!mounted) return;
    setState(() {
      _wallets = res.jsonList('wallets');
      _loading = false;
    });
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
            const SectionHeader(
              tag: 'MFS GATEWAYS',
              title: 'Connected Wallets',
              subtitle: 'MFS accounts connected for SMS auto-verification',
            ),
            if (_loading)
              ...List.generate(
                4,
                (_) => const Padding(
                  padding: EdgeInsets.only(bottom: 10),
                  child: LoadingCard(height: 72),
                ),
              )
            else if (_wallets.isEmpty)
              const EmptyState(
                message: 'No wallets connected',
                subtitle: 'Add a wallet in the dashboard to enable SMS auto-verification.',
                icon: Icons.account_balance_wallet_outlined,
              )
            else
              ...List.generate(_wallets.length, (i) {
                final w = _wallets[i] as Map<String, dynamic>;
                return Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: WalletCard(
                    type: w['wallet_type']?.toString() ?? 'Wallet',
                    number: w['number']?.toString() ?? '',
                    status: w['status']?.toString() ?? 'active',
                  ),
                );
              }),
            const SizedBox(height: 16),
          ],
        ),
      ),
    );
  }
}
