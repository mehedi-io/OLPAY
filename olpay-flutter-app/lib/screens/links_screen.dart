import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../theme/app_fonts.dart';
import '../theme/app_theme.dart';
import '../services/api_service.dart';
import '../widgets/common_widgets.dart';

class LinksScreen extends StatefulWidget {
  const LinksScreen({super.key});

  @override
  State<LinksScreen> createState() => _LinksScreenState();
}

class _LinksScreenState extends State<LinksScreen> {
  bool _loading = true;
  List<dynamic> _allLinks = [];
  List<dynamic> _filteredLinks = [];
  bool _showCreateForm = false;
  String _activeFilter = 'all'; // all, verified, pending, expired
  String _searchQuery = '';
  String _sortOrder = 'newest'; // newest, oldest, amount_high, amount_low

  final TextEditingController _titleController = TextEditingController();
  final TextEditingController _amountController = TextEditingController();
  final TextEditingController _searchController = TextEditingController();
  bool _creating = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _titleController.dispose();
    _amountController.dispose();
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    ApiResponse res = await ApiService().get('/dashboard/payment-links', auth: true);
    if (!mounted) return;
    List<dynamic> items = res.jsonList('links');
    if (items.isEmpty) items = res.jsonList('payment_links');
    setState(() {
      _allLinks = items;
      _applyFilter();
      _loading = false;
    });
  }

  void _applyFilter() {
    List<dynamic> list = List.from(_allLinks);

    // Search query filter
    if (_searchQuery.isNotEmpty) {
      final q = _searchQuery.toLowerCase();
      list = list.where((item) {
        final title = (item['title'] ?? item['product_name'] ?? '').toString().toLowerCase();
        final id = (item['id'] ?? item['trx_id'] ?? '').toString().toLowerCase();
        return title.contains(q) || id.contains(q);
      }).toList();
    }

    // Status filter chip
    if (_activeFilter != 'all') {
      list = list.where((item) {
        final status = (item['status'] ?? 'pending').toString().toLowerCase();
        if (_activeFilter == 'verified') {
          return status == 'verified' || status == 'completed' || status == 'active';
        } else if (_activeFilter == 'pending') {
          return status == 'pending';
        } else if (_activeFilter == 'expired') {
          return status == 'expired' || status == 'failed';
        }
        return true;
      }).toList();
    }

    // Sort order
    if (_sortOrder == 'newest') {
      list.sort((a, b) => (b['id'] ?? '').toString().compareTo((a['id'] ?? '').toString()));
    } else if (_sortOrder == 'oldest') {
      list.sort((a, b) => (a['id'] ?? '').toString().compareTo((b['id'] ?? '').toString()));
    } else if (_sortOrder == 'amount_high') {
      list.sort((a, b) => parseDouble(b['amount']).compareTo(parseDouble(a['amount'])));
    } else if (_sortOrder == 'amount_low') {
      list.sort((a, b) => parseDouble(a['amount']).compareTo(parseDouble(b['amount'])));
    }

    setState(() => _filteredLinks = list);
  }

  Future<void> _handleCreateLink() async {
    final title = _titleController.text.trim();
    final amountStr = _amountController.text.trim();
    final amount = double.tryParse(amountStr);

    if (title.isEmpty) {
      _toast('Please enter a product or service title.');
      return;
    }
    if (amount == null || amount <= 0) {
      _toast('Please enter a valid amount.');
      return;
    }

    setState(() => _creating = true);
    final res = await ApiService().post(
      '/dashboard/payment-links',
      {
        'title': title,
        'amount': amount,
        'product_name': title,
      },
      auth: true,
    );
    setState(() => _creating = false);

    if (!mounted) return;
    if (res.isSuccess) {
      _titleController.clear();
      _amountController.clear();
      setState(() => _showCreateForm = false);
      _toast('Payment Link created successfully!');
      _load();
    } else {
      _toast(res.message.isNotEmpty ? res.message : 'Failed to create payment link.');
    }
  }

  void _toast(String msg) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(msg),
        behavior: SnackBarBehavior.floating,
        duration: const Duration(seconds: 2),
      ),
    );
  }

  void _copyToClipboard(String text) {
    Clipboard.setData(ClipboardData(text: text));
    _toast('Payment Link copied to clipboard!');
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
            // Page Heading & Create Action
            _buildHeading(),
            const SizedBox(height: 12),

            // Collapsible Create Link Form Card
            if (_showCreateForm) ...[
              _buildCreateFormCard(),
              const SizedBox(height: 14),
            ],

            // Search & Filter Section
            _buildFilterControls(),
            const SizedBox(height: 14),

            // Links List
            if (_loading)
              ...List.generate(
                3,
                (_) => const Padding(
                  padding: EdgeInsets.only(bottom: 10),
                  child: LoadingCard(height: 90),
                ),
              )
            else if (_filteredLinks.isEmpty)
              EmptyState(
                icon: Icons.link_off_outlined,
                message: _searchQuery.isNotEmpty || _activeFilter != 'all'
                    ? 'No matching payment links'
                    : 'No payment links created yet',
                subtitle: 'Tap "+ Create Link" to generate an instant payment link.',
              )
            else
              ...List.generate(_filteredLinks.length, (i) {
                final l = _filteredLinks[i] as Map<String, dynamic>;
                return _buildLinkCard(l);
              }),
            const SizedBox(height: 16),
          ],
        ),
      ),
    );
  }

  /// Page Heading with LINKS PORTAL pill & Create Link button
  Widget _buildHeading() {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: AppColors.primaryLight,
                  borderRadius: BorderRadius.circular(5),
                ),
                child: Text(
                  'LINKS PORTAL',
                  style: GoogleFonts.inter(
                    fontSize: 9.5,
                    fontWeight: FontWeight.w700,
                    color: AppColors.primary,
                    letterSpacing: 0.6,
                  ),
                ),
              ),
              const SizedBox(height: 6),
              Text(
                'Payment Links',
                style: GoogleFonts.inter(
                  fontSize: 20,
                  fontWeight: FontWeight.w800,
                  color: AppColors.textPrimary,
                  letterSpacing: -0.4,
                ),
              ),
              const SizedBox(height: 2),
              Text(
                'Create and share instant checkout links',
                style: GoogleFonts.inter(
                  fontSize: 12,
                  color: AppColors.textSecondary,
                ),
              ),
            ],
          ),
        ),
        ElevatedButton.icon(
          onPressed: () => setState(() => _showCreateForm = !_showCreateForm),
          icon: Icon(
            _showCreateForm ? Icons.close : Icons.add_circle_outline,
            size: 16,
          ),
          label: Text(_showCreateForm ? 'Cancel' : 'Create Link'),
          style: ElevatedButton.styleFrom(
            backgroundColor: AppColors.primary,
            foregroundColor: Colors.white,
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(10),
            ),
            elevation: 0,
          ),
        ),
      ],
    );
  }

  /// Collapsible Create Link Form
  Widget _buildCreateFormCard() {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.primary.withOpacity(0.35), width: 1.5),
        boxShadow: const [
          BoxShadow(
            color: Color(0x0C5146E5),
            blurRadius: 14,
            offset: Offset(0, 4),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Create New Payment Link',
            style: GoogleFonts.inter(
              fontSize: 14.5,
              fontWeight: FontWeight.w700,
              color: AppColors.textPrimary,
            ),
          ),
          const SizedBox(height: 12),
          Text(
            'Product or Service Name',
            style: GoogleFonts.inter(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: AppColors.textSecondary,
            ),
          ),
          const SizedBox(height: 6),
          TextField(
            controller: _titleController,
            decoration: const InputDecoration(
              hintText: 'e.g. Web Hosting 1 Year',
            ),
          ),
          const SizedBox(height: 12),
          Text(
            'Amount in BDT (৳)',
            style: GoogleFonts.inter(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: AppColors.textSecondary,
            ),
          ),
          const SizedBox(height: 6),
          TextField(
            controller: _amountController,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            decoration: const InputDecoration(
              hintText: '550.00',
            ),
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: ElevatedButton(
                  onPressed: _creating ? null : _handleCreateLink,
                  child: _creating
                      ? const SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: Colors.white,
                          ),
                        )
                      : const Text('Generate Payment Link'),
                ),
              ),
              const SizedBox(width: 8),
              OutlinedButton(
                onPressed: () => setState(() => _showCreateForm = false),
                child: const Text('Cancel'),
              ),
            ],
          ),
        ],
      ),
    );
  }

  /// Search input, Filter chips, and Sort dropdown
  Widget _buildFilterControls() {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.surface,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: AppColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Search input
          TextField(
            controller: _searchController,
            onChanged: (v) {
              _searchQuery = v.trim();
              _applyFilter();
            },
            decoration: InputDecoration(
              hintText: 'Search by product name or link ID...',
              prefixIcon: const Icon(Icons.search, size: 18, color: AppColors.textSecondary),
              suffixIcon: _searchQuery.isNotEmpty
                  ? IconButton(
                      icon: const Icon(Icons.clear, size: 16),
                      onPressed: () {
                        _searchController.clear();
                        _searchQuery = '';
                        _applyFilter();
                      },
                    )
                  : null,
              contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            ),
          ),
          const SizedBox(height: 10),

          // Filter chips row
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                _filterChip('all', 'All Links'),
                const SizedBox(width: 6),
                _filterChip('verified', 'Verified'),
                const SizedBox(width: 6),
                _filterChip('pending', 'Pending'),
                const SizedBox(width: 6),
                _filterChip('expired', 'Expired'),
                const SizedBox(width: 12),
                // Sort dropdown
                DropdownButtonHideUnderline(
                  child: DropdownButton<String>(
                    value: _sortOrder,
                    isDense: true,
                    style: GoogleFonts.inter(fontSize: 11.5, color: AppColors.textPrimary, fontWeight: FontWeight.w600),
                    items: const [
                      DropdownMenuItem(value: 'newest', child: Text('Newest First')),
                      DropdownMenuItem(value: 'oldest', child: Text('Oldest First')),
                      DropdownMenuItem(value: 'amount_high', child: Text('Amount: High-Low')),
                      DropdownMenuItem(value: 'amount_low', child: Text('Amount: Low-High')),
                    ],
                    onChanged: (val) {
                      if (val != null) {
                        setState(() {
                          _sortOrder = val;
                          _applyFilter();
                        });
                      }
                    },
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _filterChip(String key, String label) {
    final active = _activeFilter == key;
    return InkWell(
      onTap: () {
        setState(() {
          _activeFilter = key;
          _applyFilter();
        });
      },
      borderRadius: BorderRadius.circular(20),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(
          color: active ? AppColors.primary : AppColors.surfaceAlt,
          borderRadius: BorderRadius.circular(20),
        ),
        child: Text(
          label,
          style: GoogleFonts.inter(
            fontSize: 11,
            fontWeight: active ? FontWeight.w700 : FontWeight.w500,
            color: active ? Colors.white : AppColors.textSecondary,
          ),
        ),
      ),
    );
  }

  /// Compact, elegant Payment Link Card
  Widget _buildLinkCard(Map<String, dynamic> l) {
    final title = l['title'] ?? l['product_name'] ?? 'Payment Link';
    final stat = l['status']?.toString() ?? 'pending';
    final amount = parseDouble(l['amount']);
    final linkId = l['id']?.toString() ?? '';
    final url = l['url']?.toString() ?? 'http://localhost:4000/pay/$linkId';

    return Container(
      margin: const EdgeInsets.only(bottom: 10),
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
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Header Row: Title & Amount
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Expanded(
                child: Text(
                  title.toString(),
                  style: GoogleFonts.inter(
                    fontSize: 14.5,
                    fontWeight: FontWeight.w700,
                    color: AppColors.textPrimary,
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
              const SizedBox(width: 8),
              Text(
                '৳${amount.toStringAsFixed(2)}',
                style: GoogleFonts.inter(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  color: AppColors.textPrimary,
                  letterSpacing: -0.3,
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),

          // Status Badge + Metadata
          Row(
            children: [
              StatusBadge(status: stat),
              const SizedBox(width: 8),
              Text(
                'ID: ${linkId.length > 8 ? linkId.substring(0, 8) : linkId}',
                style: GoogleFonts.inter(
                  fontSize: 11,
                  color: AppColors.textSecondary,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          const Divider(height: 1, color: AppColors.border),
          const SizedBox(height: 10),

          // Footer Row: URL Snippet + Copy & Action Buttons
          Row(
            children: [
              Expanded(
                child: Text(
                  url,
                  style: GoogleFonts.inter(
                    fontSize: 11,
                    color: AppColors.textSecondary,
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
              ),
              const SizedBox(width: 8),
              InkWell(
                onTap: () => _copyToClipboard(url),
                borderRadius: BorderRadius.circular(8),
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                  decoration: BoxDecoration(
                    color: AppColors.primary,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(Icons.copy_outlined, size: 13, color: Colors.white),
                      const SizedBox(width: 4),
                      Text(
                        'Copy',
                        style: GoogleFonts.inter(
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          color: Colors.white,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
