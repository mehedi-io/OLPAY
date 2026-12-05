import 'package:flutter/material.dart';
import '../theme/app_fonts.dart';
import '../theme/app_theme.dart';
import '../services/api_service.dart';
import '../widgets/common_widgets.dart';

class TransactionsScreen extends StatefulWidget {
  const TransactionsScreen({super.key});

  @override
  State<TransactionsScreen> createState() => _TransactionsScreenState();
}

class _TransactionsScreenState extends State<TransactionsScreen> {
  bool _loading = true;
  List<dynamic> _sessions = [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    final res = await ApiService().get('/dashboard/sessions', auth: true);
    if (!mounted) return;
    setState(() {
      _sessions = res.jsonList('sessions');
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
              tag: 'AUDIT LOG',
              title: 'Payment Sessions',
              subtitle: 'Real-time payment verification history',
            ),
            if (_loading)
              Container(
                decoration: BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: AppColors.border),
                ),
                child: Column(
                  children: List.generate(4, (_) => const _TxPlaceholder()),
                ),
              )
            else if (_sessions.isEmpty)
              const EmptyState(
                message: 'No payment sessions yet',
                subtitle: 'Transactions verified via SMS will appear here.',
                icon: Icons.receipt_long_outlined,
              )
            else
              Container(
                decoration: BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: AppColors.border),
                  boxShadow: const [
                    BoxShadow(
                      color: Color(0x06161B2E),
                      blurRadius: 10,
                      offset: Offset(0, 3),
                    ),
                  ],
                ),
                child: Column(
                  children: List.generate(_sessions.length, (i) {
                    final s = _sessions[i] as Map<String, dynamic>;
                    return _TxRow(session: s, isLast: i == _sessions.length - 1);
                  }),
                ),
              ),
            const SizedBox(height: 16),
          ],
        ),
      ),
    );
  }
}

class _TxRow extends StatelessWidget {
  final Map<String, dynamic> session;
  final bool isLast;

  const _TxRow({required this.session, required this.isLast});

  Color _walletColor(String type) {
    final l = type.toLowerCase();
    if (l.contains('bkash')) return AppColors.bkash;
    if (l.contains('nagad')) return AppColors.nagad;
    if (l.contains('rocket')) return AppColors.rocket;
    if (l.contains('upay')) return AppColors.upay;
    return AppColors.pocket;
  }

  @override
  Widget build(BuildContext context) {
    final status = session['status']?.toString() ?? 'pending';
    final trxId = session['trx_id']?.toString() ?? 'ID: ${session['id'] ?? '-'}';
    final amount = parseDouble(session['amount']);
    final time = (session['created_at']?.toString() ?? '').split('T').first;
    final method = session['wallet_type'] ?? session['method'] ?? 'Payment';
    final brand = _walletColor(method.toString());

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.all(14),
          child: Row(
            children: [
              Container(
                width: 38,
                height: 38,
                decoration: BoxDecoration(
                  color: brand.withOpacity(0.12),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: brand.withOpacity(0.25)),
                ),
                child: Center(
                  child: Text(
                    method.toString().isNotEmpty ? method.toString().substring(0, 1).toUpperCase() : 'P',
                    style: GoogleFonts.inter(
                      fontSize: 14,
                      fontWeight: FontWeight.w800,
                      color: brand,
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      trxId,
                      style: GoogleFonts.inter(
                        fontSize: 13.5,
                        fontWeight: FontWeight.w700,
                        color: AppColors.textPrimary,
                      ),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                    ),
                    const SizedBox(height: 3),
                    Text(
                      '$method • $time',
                      style: GoogleFonts.inter(
                        fontSize: 11,
                        color: AppColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Text(
                    '৳${amount.toStringAsFixed(2)}',
                    style: GoogleFonts.inter(
                      fontSize: 14.5,
                      fontWeight: FontWeight.w800,
                      color: AppColors.textPrimary,
                    ),
                  ),
                  const SizedBox(height: 3),
                  StatusBadge(status: status),
                ],
              ),
            ],
          ),
        ),
        if (!isLast)
          const Divider(height: 1, color: AppColors.border),
      ],
    );
  }
}

class _TxPlaceholder extends StatelessWidget {
  const _TxPlaceholder();

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(14),
      child: Row(
        children: [
          Container(
            width: 38,
            height: 38,
            decoration: BoxDecoration(
              color: AppColors.bg,
              borderRadius: BorderRadius.circular(10),
            ),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(height: 12, width: 120, color: AppColors.bg),
                const SizedBox(height: 6),
                Container(height: 10, width: 80, color: AppColors.bg),
              ],
            ),
          ),
          Container(height: 14, width: 60, color: AppColors.bg),
        ],
      ),
    );
  }
}
