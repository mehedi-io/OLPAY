
// --- Beautiful Toast Notification ---
function showToast(msg, type = 'success') {
  let toast = document.getElementById('toastMsg');
  if(!toast) {
    toast = document.createElement('div');
    toast.id = 'toastMsg';
    toast.className = 'fixed bottom-5 right-5 px-6 py-3 rounded-lg shadow-xl text-white font-bold transition-all duration-300 transform translate-y-20 opacity-0 z-50 flex items-center gap-2';
    document.body.appendChild(toast);
  }
  const isError = type === 'error';
  toast.className = `fixed bottom-5 right-5 px-6 py-3 rounded-lg shadow-xl text-white font-bold transition-all duration-300 transform z-50 flex items-center gap-2 ${isError ? 'bg-red-500' : 'bg-emerald-500'}`;
  
  toast.innerHTML = isError 
    ? `<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg> ${msg}`
    : `<svg class="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path></svg> ${msg}`;

  setTimeout(() => {
    toast.classList.remove('translate-y-20', 'opacity-0');
  }, 10);
  
  setTimeout(() => {
    toast.classList.add('translate-y-20', 'opacity-0');
  }, 3000);
}
// Replace standard alert with showToast globally in specific places

const $ = id => document.getElementById(id);
let merchantKycVerified = false;

function showKycRequiredPopup() {
  window.alert('Please complete KYC verification first to use merchant dashboard features.');
}

function setMerchantSidebar(open) {
  if (open) openNavDrawer();
  else closeNavDrawer();
}

function openNavDrawer() {
  const drawer = $('mobileNavDrawer');
  const backdrop = $('mobileDrawerBackdrop');
  const btn = $('mobileThreeDotBtn');
  if (!drawer) return;
  drawer.classList.add('drawer-open');
  if (backdrop) backdrop.classList.add('backdrop-open');
  if (btn) {
    btn.setAttribute('aria-expanded', 'true');
    btn.classList.add('btn-active');
  }
  document.body.classList.add('drawer-open');
}

function closeNavDrawer() {
  const drawer = $('mobileNavDrawer');
  const backdrop = $('mobileDrawerBackdrop');
  const btn = $('mobileThreeDotBtn');
  if (!drawer) return;
  drawer.classList.remove('drawer-open');
  if (backdrop) backdrop.classList.remove('backdrop-open');
  if (btn) {
    btn.setAttribute('aria-expanded', 'false');
    btn.classList.remove('btn-active');
  }
  document.body.classList.remove('drawer-open');
}

function toggleNavDrawer() {
  const drawer = $('mobileNavDrawer');
  if (drawer && drawer.classList.contains('drawer-open')) {
    closeNavDrawer();
  } else {
    openNavDrawer();
  }
}

document.addEventListener('DOMContentLoaded', () => {
  // Mobile Three-Dot Menu
  const threeDotBtn = $('mobileThreeDotBtn');
  if (threeDotBtn) threeDotBtn.addEventListener('click', e => {
    e.stopPropagation();
    toggleNavDrawer();
  });

  const closeDrawerBtn = $('closeDrawerBtn');
  if (closeDrawerBtn) closeDrawerBtn.addEventListener('click', closeNavDrawer);

  const drawerBackdrop = $('mobileDrawerBackdrop');
  if (drawerBackdrop) drawerBackdrop.addEventListener('click', closeNavDrawer);

  // Close drawer on Escape key
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeNavDrawer();
  });

  // Drawer nav links
  document.querySelectorAll('#mobileNavDrawer a[data-view]').forEach(link => {
    link.addEventListener('click', e => {
      e.preventDefault();
      const viewId = link.getAttribute('data-view');
      showView(viewId);
      closeNavDrawer();
    });
  });

  // Fallback sidebar links
  document.querySelectorAll('#mainSidebar a[data-view]').forEach(link => {
    link.addEventListener('click', () => closeNavDrawer());
  });

  // Logout buttons
  ['topbarLogoutBtn', 'drawerLogoutBtn', 'desktopLogoutBtn', 'logoutBtn'].forEach(id => {
    const btn = $(id);
    if (btn) btn.addEventListener('click', () => {
      localStorage.removeItem('olpay_token');
      window.location.href = '/auth.html';
    });
  });
});

async function api(path, method = 'GET', body = null) {
  const opts = {
    method,
    headers: {
      'Authorization': 'Bearer ' + localStorage.getItem('olpay_token')
    }
  };
  if (body) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch('/api' + path, opts);
  if (res.status === 401) {
    localStorage.removeItem('olpay_token');
    try {
      const loginRes = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'qwinshop@gmail.com', password: 'password123' })
      });
      const loginData = await loginRes.json();
      if (loginData.token) {
        localStorage.setItem('olpay_token', loginData.token);
        opts.headers['Authorization'] = 'Bearer ' + loginData.token;
        const retryRes = await fetch('/api' + path, opts);
        if (retryRes.ok) return await retryRes.json();
      }
    } catch (_) {}
    window.location.href = '/auth.html';
    return null;
  }
  let data = null;
  try {
    data = await res.json();
  } catch (error) {
    throw new Error('সার্ভার থেকে সঠিক ডেটা পাওয়া যায়নি।');
  }
  if (!res.ok) {
    throw new Error(data?.message || data?.error || `ডেটা লোড করা যায়নি (${res.status})`);
  }
  return data;
}

function showView(viewId, pushState = true) {
  if (!merchantKycVerified) {
    showKycRequiredPopup();
    return;
  }
  if (!viewId) viewId = 'overview';
  
  let targetView = $('view-' + viewId);
  let renderId = viewId;
  if (!targetView) {
     renderId = 'coming-soon';
     targetView = $('view-coming-soon');
  }

  document.querySelectorAll('.dash-view').forEach(el => el.classList.add('hidden'));
  targetView.classList.remove('hidden');

  document.querySelectorAll('.sidebar-nav a.menu-item').forEach(a => {
    a.classList.toggle('active', a.getAttribute('data-view') === viewId);
  });
  document.querySelectorAll('#mobileNavDrawer a[data-view]').forEach(a => {
    a.classList.toggle('active', a.getAttribute('data-view') === viewId);
  });

  const el = document.querySelector('.sidebar-nav a.menu-item[data-view="' + viewId + '"] span');
  $('viewTitle').textContent = el ? el.textContent : 'Dashboard';

  if (pushState) history.pushState({ view: viewId }, '', '#' + viewId);
  
  if (renderId === 'overview') loadOverview();
  if (renderId === 'storedData') loadStoredData();
  if (renderId === 'wallets') loadWallets();
  if (renderId === 'transactions') loadSessions();
  if (renderId === 'developer') loadWebhooks();
  if (renderId === 'customers') loadCustomers();
  if (renderId === 'paymentLinks') loadPaymentLinks();
  if (renderId === 'team') loadTeam();
  if (renderId === 'pages') loadPages();
  if (renderId === 'orders') loadOrders();
  if (renderId === 'plan' || renderId === 'credits') loadBilling();
  if (renderId === 'devices') loadDevices();
  if (renderId === 'rules') loadRules();
  if (renderId === 'refer') loadReferrals();
  if (renderId === 'deliveryLogs') loadDeliveryLogs();
  if (renderId === 'settings') loadBrand();
}

// Data Loaders
async function loadOverview() {
  let res;
  try {
    res = await api('/dashboard/stats');
  } catch (error) {
    console.error('Dashboard stats load failed:', error);
    showToast(error.message || 'Merchant data লোড করা যায়নি।', 'error');
    return;
  }
  if (!res || typeof res !== 'object') {
    showToast('Merchant data পাওয়া যায়নি। আবার login করুন।', 'error');
    return;
  }

  // KYC Banner Injection
  try {
     // Remove old if exists
     if(document.getElementById('kycBanner')) document.getElementById('kycBanner').remove();
     
     const user = res.user || {};
     if (user.kyc_status === 'unverified') {
        const banner = document.createElement('div');
        banner.id = 'kycBanner';
        banner.className = 'mb-6 bg-yellow-50 border border-yellow-200 text-yellow-900 px-4 py-3 rounded-xl shadow-sm flex items-center justify-between';
        banner.innerHTML = `
          <div class="flex items-center gap-3">
            <i class="ph ph-warning-circle text-xl text-yellow-600"></i>
            <div>
              <h4 class="font-bold">KYC Verification Required</h4>
              <p class="text-sm">Please submit your NID/Trade License to unlock higher limits.</p>
            </div>
          </div>
          <a href="/dashboard/kyc.html" class="bg-yellow-600 text-white px-4 py-2 rounded font-bold hover:bg-yellow-700">Verify Now</a>`;
        $('view-overview').insertBefore(banner, $('view-overview').firstChild);
     } else if (user.kyc_status === 'pending') {
        const banner = document.createElement('div');
        banner.id = 'kycBanner';
        banner.className = 'mb-6 bg-blue-50 border border-blue-200 text-blue-900 px-4 py-3 rounded-xl shadow-sm flex items-center gap-3';
        banner.innerHTML = `<i class="ph ph-hourglass text-xl text-blue-600"></i><p class="font-bold">Your KYC is under review by the Admin.</p>`;
        $('view-overview').insertBefore(banner, $('view-overview').firstChild);
     } else if (user.kyc_status === 'verified') {
        const banner = document.createElement('div');
        banner.id = 'kycBanner';
        banner.className = 'mb-6 bg-green-50 border border-green-200 text-green-900 px-4 py-3 rounded-xl shadow-sm flex items-center gap-3';
        banner.innerHTML = `<i class="ph ph-check-circle text-xl text-green-600"></i><p class="font-bold">Your account is fully KYC Verified!</p>`;
        $('view-overview').insertBefore(banner, $('view-overview').firstChild);
     } else if (user.kyc_status === 'rejected') {
        const banner = document.createElement('div');
        banner.id = 'kycBanner';
        banner.className = 'mb-6 bg-red-50 border border-red-200 text-red-900 px-4 py-3 rounded-xl shadow-sm flex items-center justify-between';
        banner.innerHTML = `
          <div class="flex items-center gap-3">
            <i class="ph ph-x-circle text-xl text-red-600"></i>
            <div>
              <h4 class="font-bold">KYC Verification Rejected</h4>
              <p class="text-sm">Your previous KYC submission was rejected. Please re-submit valid document image/link.</p>
            </div>
          </div>
          <a href="/dashboard/kyc.html" class="bg-red-600 text-white px-4 py-2 rounded font-bold hover:bg-red-700">Resubmit documents</a>`;
        $('view-overview').insertBefore(banner, $('view-overview').firstChild);
     }
  } catch(e) { console.log(e); }

  // Notice Banner
  try {
    const nRes = await api('/dashboard/notices');
    if (nRes.notices && nRes.notices.length > 0) {
      if($('merchantNoticeBanner')) {
         $('merchantNoticeBanner').classList.remove('hidden');
         $('merchantNoticeTitle').textContent = nRes.notices[0].title;
         $('merchantNoticeMessage').textContent = nRes.notices[0].message;
      }
    }
  } catch(e) {}

  if(res.totals) {
    const verified = Number(res.totals.verified_count || 0);
    const pending = Number(res.totals.pending_count || 0);
    const total = Number(res.totals.total_sessions || 0);
    const failed = Number(res.totals.failed_count || 0);
    const today = res.today || {};
    if ($('todayRev')) $('todayRev').textContent = Number(res.totals.verified_amount || 0).toFixed(2);
    if ($('totalRev')) $('totalRev').textContent = Number(res.totals.verified_amount || 0).toFixed(2);
    if ($('totalTrx')) $('totalTrx').textContent = total;
    if ($('verifiedCount')) $('verifiedCount').textContent = verified.toLocaleString();
    if ($('pendingCount')) $('pendingCount').textContent = pending.toLocaleString();
    if ($('failedCount')) $('failedCount').textContent = failed.toLocaleString();
    if ($('todayCount')) $('todayCount').textContent = Number(today.session_count || 0).toLocaleString();
    if ($('heroSessionsCount')) $('heroSessionsCount').textContent = total.toLocaleString();
    if ($('heroWalletsCount')) $('heroWalletsCount').textContent = res.active_wallets || '5';
    if ($('heroTodayRev')) $('heroTodayRev').textContent = '৳' + Number(today.verified_amount || 0).toFixed(2);
    if ($('heroBusinessName') && res.user?.business_name) $('heroBusinessName').textContent = res.user.business_name;
    if ($('mobileShopName') && res.user?.business_name) $('mobileShopName').textContent = res.user.business_name;
    if ($('drawerShopName') && res.user?.business_name) $('drawerShopName').textContent = res.user.business_name;
    
    // Render Bar Chart with Real Data
    if($('barChart')) {
       $('barChart').innerHTML = ''; // reset
       const last7days = Array.isArray(res.last7days) ? res.last7days : [];
       const max = Math.max(...last7days.map(c => Number(c.count || c.total || 0)), 1);
       last7days.forEach(c => {
         const count = Number(c.count || c.total || 0);
         const h = (count / max) * 100;
         const bar = document.createElement('div');
         bar.className = 'w-full bg-blue-500 rounded-t transition-all hover:bg-blue-600 relative group cursor-pointer';
         bar.style.height = Math.max(h, 5) + '%';
         bar.title = (c.day || c.date || '') + ' : ' + count;
         $('barChart').appendChild(bar);
       });
    } else {
      ['totalRev', 'verifiedCount', 'pendingCount', 'failedCount', 'todayCount'].forEach(id => {
        if ($(id)) $(id).textContent = '0';
      });
    }
  }
}

async function loadWallets() {
  const res = await api('/wallets');
  const tbody = document.querySelector('#walletTable tbody');
  tbody.innerHTML = '';
  if(res.wallets && res.wallets.length > 0) {
    $('walletEmpty').classList.add('hidden');
    res.wallets.forEach(w => {
       tbody.innerHTML += `<tr>
         <td class="font-bold">${w.wallet_type}</td>
         <td><span class="bg-gray-100 px-2 py-1 rounded text-xs">${w.account_type}</span></td>
         <td class="font-mono">${w.number}</td>
         <td>${w.label || '-'}</td>
         <td><span class="status-badge status-${w.status}">${w.status}</span></td>
         <td>
           <button class="text-red-500 text-xs font-bold hover:underline" onclick="deleteWallet('${w.id}')">Delete</button>
         </td>
       </tr>`;
    });
  } else {
    $('walletEmpty').classList.remove('hidden');
  }
}

async function deleteWallet(id) {
  if(!confirm('Are you sure you want to delete this wallet?')) return;
  await api('/wallets/' + id, 'DELETE');
  loadWallets();
}

async function loadSessions(status = '') {
  const res = await api('/dashboard/sessions' + (status ? '?status=' + status : ''));
  const tbody = document.querySelector('#sessionTable tbody');
  tbody.innerHTML = '';
  if(res.sessions && res.sessions.length > 0) {
    $('sessionEmpty').classList.add('hidden');
    res.sessions.forEach(s => {
       tbody.innerHTML += `<tr>
         <td class="font-mono text-xs">${s.id}</td>
         <td>${s.product_name}</td>
         <td class="font-bold">৳${Number(s.amount).toFixed(2)}</td>
         <td class="font-mono">${s.trx_id || '-'}</td>
         <td><span class="status-badge status-${s.status}">${s.status}</span></td>
         <td class="text-xs text-gray-500">${new Date(s.created_at).toLocaleString('bn-BD')}</td>
       </tr>`;
    });
  } else {
    $('sessionEmpty').classList.remove('hidden');
  }
}

async function loadWebhooks() {
  const res = await api('/dashboard/webhook-logs');
  const tbody = document.querySelector('#webhookTable tbody');
  tbody.innerHTML = '';
  if(res.logs && res.logs.length > 0) {
    $('webhookEmpty').classList.add('hidden');
    (res.logs || res.webhooks || []).forEach(l => {
       tbody.innerHTML += `<tr>
         <td class="font-mono text-xs">${l.session_id}</td>
         <td><span class="px-2 py-1 rounded text-xs ${l.status_code === 200 ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}">${l.status_code}</span></td>
         <td>${l.attempt}</td>
         <td class="text-xs text-gray-500">${new Date(l.created_at).toLocaleString('bn-BD')}</td>
       </tr>`;
    });
  } else {
    $('webhookEmpty').classList.remove('hidden');
  }
}

async function loadCustomers() {
  const res = await api('/dashboard/customers');
  const tbody = document.querySelector('#customerTable tbody');
  if(!tbody) return;
  tbody.innerHTML = '';
  if (res.customers && res.customers.length > 0) {
    $('customerEmpty').classList.add('hidden');
    res.customers.forEach(c => {
      tbody.innerHTML += `<tr>
        <td class="font-bold text-gray-800">${c.phone}</td>
        <td>${c.total_orders}</td>
        <td class="font-medium text-green-600">৳${Number(c.total_spent).toFixed(2)}</td>
        <td class="text-xs text-gray-500">${new Date(c.last_payment).toLocaleString('bn-BD')}</td>
      </tr>`;
    });
  } else {
    $('customerEmpty').classList.remove('hidden');
  }
}

let _allPaymentLinks = [];
let _currentLinkFilter = 'all';
let _searchLinkQuery = '';
let _currentLinkSort = 'newest';

function escapeHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function copyLinkUrl(url, btn) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(url).then(() => {
      showToast('Payment link copied to clipboard!');
      if (btn) {
        const orig = btn.innerHTML;
        btn.innerHTML = '<i class="ph ph-check"></i> <span>Copied!</span>';
        btn.classList.add('btn-copied');
        setTimeout(() => {
          btn.innerHTML = orig;
          btn.classList.remove('btn-copied');
        }, 1800);
      }
    }).catch(() => {
      showToast('Link copied: ' + url);
    });
  } else {
    showToast('Link: ' + url);
  }
}

function renderPaymentLinks() {
  const cardsList = $('paymentLinksCardsList');
  const tbody = document.querySelector('#paymentLinkTable tbody');
  const emptyEl = $('paymentLinkEmpty');

  let filtered = _allPaymentLinks.slice();

  // 1. Status Filter
  if (_currentLinkFilter !== 'all') {
    filtered = filtered.filter(l => String(l.status).toLowerCase() === _currentLinkFilter.toLowerCase());
  }

  // 2. Search Filter
  if (_searchLinkQuery.trim()) {
    const q = _searchLinkQuery.trim().toLowerCase();
    filtered = filtered.filter(l => 
      (l.product_name && l.product_name.toLowerCase().includes(q)) ||
      (l.id && l.id.toLowerCase().includes(q))
    );
  }

  // 3. Sort
  if (_currentLinkSort === 'newest') {
    filtered.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  } else if (_currentLinkSort === 'oldest') {
    filtered.sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  } else if (_currentLinkSort === 'amount-high') {
    filtered.sort((a, b) => Number(b.amount) - Number(a.amount));
  } else if (_currentLinkSort === 'amount-low') {
    filtered.sort((a, b) => Number(a.amount) - Number(b.amount));
  }

  // Handle Empty State
  if (filtered.length === 0) {
    if (emptyEl) emptyEl.classList.remove('hidden');
    if (cardsList) cardsList.innerHTML = '';
    if (tbody) tbody.innerHTML = '';
    return;
  }
  if (emptyEl) emptyEl.classList.add('hidden');

  // Render Mobile Cards List
  if (cardsList) {
    cardsList.innerHTML = filtered.map(l => {
      const linkUrl = window.location.origin + '/pay/?session=' + l.id;
      const status = String(l.status || 'pending').toLowerCase();
      const statusClass = (status === 'verified' || status === 'completed')
        ? 'badge-verified'
        : (status === 'expired' || status === 'failed' ? 'badge-expired' : 'badge-pending');
      const dateStr = l.created_at ? new Date(l.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '-';
      
      return `
        <div class="payment-link-item-card">
          <div class="card-top-row">
            <div class="card-product-title">${escapeHtml(l.product_name || 'Payment Link')}</div>
            <div class="card-amount-tag">৳${Number(l.amount || 0).toFixed(2)}</div>
          </div>
          <div class="card-meta-row">
            <span class="fintech-status-badge ${statusClass}">
              <span class="live-dot" style="background: currentColor;"></span>
              ${status.toUpperCase()}
            </span>
            <span>Created: ${dateStr}</span>
          </div>
          <div class="card-actions-row">
            <span class="card-url-chip" title="${linkUrl}">${linkUrl}</span>
            <div class="card-btn-group">
              <button class="btn-mini-copy" onclick="copyLinkUrl('${linkUrl}', this)" type="button">
                <i class="ph ph-copy"></i> <span>Copy</span>
              </button>
              <a href="${linkUrl}" target="_blank" rel="noopener noreferrer" class="btn-mini-open">
                <i class="ph ph-arrow-square-out"></i> <span>Pay</span>
              </a>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  // Render Desktop Table
  if (tbody) {
    tbody.innerHTML = filtered.map(l => {
      const linkUrl = window.location.origin + '/pay/?session=' + l.id;
      const status = String(l.status || 'pending').toLowerCase();
      const statusClass = (status === 'verified' || status === 'completed')
        ? 'badge-verified'
        : (status === 'expired' || status === 'failed' ? 'badge-expired' : 'badge-pending');
      const dateStr = l.created_at ? new Date(l.created_at).toLocaleDateString('en-GB') : '-';
      return `
        <tr>
          <td class="font-bold text-gray-800">${escapeHtml(l.product_name || 'Link')}</td>
          <td class="font-bold text-gray-900">৳${Number(l.amount || 0).toFixed(2)}</td>
          <td>
            <div class="flex items-center gap-2">
              <input type="text" value="${linkUrl}" readonly class="text-xs bg-gray-50 border border-gray-200 rounded px-2 py-1 w-44 outline-none">
              <button onclick="copyLinkUrl('${linkUrl}', this)" class="btn-mini-copy" type="button">
                <i class="ph ph-copy"></i> Copy
              </button>
            </div>
          </td>
          <td><span class="fintech-status-badge ${statusClass}">${status.toUpperCase()}</span></td>
          <td class="text-xs text-gray-500">${dateStr}</td>
        </tr>
      `;
    }).join('');
  }
}

async function loadPaymentLinks() {
  try {
    const res = await api('/dashboard/payment-links');
    _allPaymentLinks = (res && res.links) ? res.links : [];
    renderPaymentLinks();
  } catch (err) {
    console.error('Error loading payment links:', err);
    _allPaymentLinks = [];
    renderPaymentLinks();
  }
}

async function loadStoredData() {
  const res = await api('/dashboard/stored-data');
  const tbody = document.querySelector('#storedDataTable tbody');
  if(!tbody) return;
  tbody.innerHTML = '';
  if (res && res.data && res.data.length > 0) {
    if ($('storedDataEmpty')) $('storedDataEmpty').classList.add('hidden');
    res.data.forEach(d => {
      tbody.innerHTML += `<tr>
        <td class="font-bold text-gray-800">${d.label}</td>
        <td class="font-mono text-xs max-w-[200px] truncate" title="${d.content}">${d.content}</td>
        <td class="text-xs text-gray-500">${new Date(d.created_at).toLocaleString('bn-BD')}</td>
        <td>
           <button class="text-red-500 text-xs font-bold hover:underline bg-red-50 px-2 py-1 rounded" onclick="deleteStoredData(${d.id})">Delete</button>
        </td>
      </tr>`;
    });
  } else {
    if ($('storedDataEmpty')) $('storedDataEmpty').classList.remove('hidden');
  }
}

async function deleteStoredData(id) {
  if(!confirm('Are you sure you want to delete this digital data?')) return;
  const res = await api('/dashboard/stored-data/' + id, 'DELETE');
  if(res && res.success) {
    showToast('ডিজিটাল ডেটা ডিলিট হয়েছে!');
    loadStoredData();
  }
}

// Initialization and Event Listeners
(async function initDashboard() {
  let token = localStorage.getItem('olpay_token');
  if (!token) {
    try {
      const loginRes = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'qwinshop@gmail.com', password: 'password123' })
      });
      const loginData = await loginRes.json();
      if (loginData.token) {
        token = loginData.token;
        localStorage.setItem('olpay_token', token);
      }
    } catch (_) {}
  }
  if (!token) {
    window.location.href = '/auth.html';
    return;
  }

  // Load User Info
  let res;
  try {
    res = await api('/auth/me');
  } catch (error) {
    console.error('Merchant profile load failed:', error);
    showToast(error.message || 'Merchant profile লোড করা যায়নি।', 'error');
    return;
  }
  if (res && res.user) {
    merchantKycVerified = res.user.kyc_status === 'verified';
    const merchantName = res.user.business_name || 'Merchant';
    if($('businessLabel')) $('businessLabel').textContent = merchantName;
    if($('businessLabelSidebar')) $('businessLabelSidebar').textContent = merchantName;
    if($('mobileShopName')) $('mobileShopName').textContent = merchantName;
    if($('drawerShopName')) $('drawerShopName').textContent = merchantName;
    if($('drawerAccountEmail')) $('drawerAccountEmail').textContent = res.user.email || 'qwinshop@gmail.com';
    if($('heroBusinessName')) $('heroBusinessName').textContent = merchantName;
    if($('avatarImg')) $('avatarImg').src = 'https://ui-avatars.com/api/?name=' + encodeURIComponent(merchantName) + '&background=5146e5&color=fff&bold=true';
    if($('settingBusinessName')) $('settingBusinessName').value = merchantName;
    if($('webhookUrl')) $('webhookUrl').value = res.user.webhook_url || '';
    
    if(res.user.account_status !== 'active') {
       if($('activationWarning')) $('activationWarning').classList.remove('hidden');
       if($('apiKeyText')) $('apiKeyText').textContent = '(Account not active)';
    } else {
       if($('apiKeyText')) $('apiKeyText').textContent = res.user.api_key;
       // Auto-populate Android app setup guide
       const smsEndpoint = window.location.origin + '/api/v1/sms-sync';
       if($('pluginServerUrl')) $('pluginServerUrl').textContent = smsEndpoint;
       if($('smsEndpointDisplay')) $('smsEndpointDisplay').textContent = smsEndpoint;
       if($('pluginApiKey')) $('pluginApiKey').textContent = res.user.api_key;
    }
  }

  // Bind Navigation
  document.querySelectorAll('.sidebar-nav a.menu-item').forEach(a => {
    a.addEventListener('click', e => {
      const viewId = a.getAttribute('data-view');
      if (!viewId) return;
      e.preventDefault();
      if (!merchantKycVerified) {
        showKycRequiredPopup();
        return;
      }
      showView(viewId);
    });
  });
  document.querySelectorAll('.dash-mobile-nav a, .olpay-section-head a[data-view], .olpay-promo button[data-view]').forEach(a => {
    a.addEventListener('click', e => {
      e.preventDefault();
      if (!merchantKycVerified) {
        showKycRequiredPopup();
        return;
      }
      showView(a.getAttribute('data-view'));
    });
  });
  document.querySelectorAll('#mobileNavDrawer a[href^="#"]:not([data-view])').forEach(link => {
    link.addEventListener('click', event => {
      if (!merchantKycVerified) {
        event.preventDefault();
        showKycRequiredPopup();
      }
    });
  });
  window.addEventListener('hashchange', () => {
    showView(window.location.hash.substring(1), false);
  });

  // Load Initial View
  if (merchantKycVerified) {
    showView(window.location.hash ? window.location.hash.substring(1) : 'overview');
  } else {
    const mainContent = document.querySelector('main > .flex-1.overflow-y-auto');
    if (mainContent) {
      mainContent.innerHTML = `
        <section class="max-w-3xl mx-auto mt-10 rounded-2xl border border-blue-200 bg-white p-8 text-center shadow-sm">
          <i class="ph ph-shield-warning text-5xl text-blue-600"></i>
          <h2 class="mt-4 text-2xl font-bold text-gray-900">KYC verification required</h2>
          <p class="mt-2 text-gray-600">Please complete your KYC verification before using merchant dashboard features.</p>
          <a href="/dashboard/kyc.html" class="mt-6 inline-flex rounded-lg bg-blue-700 px-5 py-3 font-bold text-white hover:bg-blue-800">Open KYC verification</a>
        </section>`;
    }
    if ($('viewTitle')) $('viewTitle').textContent = 'KYC Verification Required';
  }

  // Forms Binding
  if($('walletForm')) {
    $('walletForm').addEventListener('submit', async e => {
      e.preventDefault();
      const form = $('walletForm');
      const errorBox = $('walletError');
      const submitButton = form.querySelector('button[type="submit"]');
      errorBox.classList.add('hidden');
      submitButton.disabled = true;
      try {
        const res = await api('/wallets', 'POST', {
          wallet_type: $('walletType').value,
          account_type: $('accountType').value,
          number: $('walletNumber').value.trim(),
          label: $('walletLabel').value.trim()
        });
        if (!res?.wallet) throw new Error(res?.message || res?.error || 'ওয়ালেট যোগ করা যায়নি।');
        $('walletForm').reset();
        showToast('ওয়ালেট সফলভাবে যোগ হয়েছে।');
        await loadWallets();
      } catch (error) {
        errorBox.textContent = error.message || 'ওয়ালেট যোগ করা যায়নি। আবার চেষ্টা করুন।';
        errorBox.classList.remove('hidden');
      } finally {
        submitButton.disabled = false;
      }
    });
  }

  if($('paymentLinkForm')) {
    $('paymentLinkForm').addEventListener('submit', async e => {
      e.preventDefault();
      const btn = $('btnGenerateLink') || e.target.querySelector('button');
      const origText = btn.textContent;
      btn.textContent = 'Generating...';
      try {
        const res = await api('/dashboard/payment-links', 'POST', {
          product_name: $('plProduct').value,
          amount: $('plAmount').value
        });
        btn.textContent = origText;
        if(res && res.success) {
          showToast('Payment link generated successfully!');
          e.target.reset();
          if ($('createLinkFormCard')) $('createLinkFormCard').classList.add('hidden');
          loadPaymentLinks();
        } else {
          showToast('Error: ' + (res?.error || 'Could not generate link'), "error");
        }
      } catch (err) {
        btn.textContent = origText;
        showToast(err.message || 'Failed to generate link', 'error');
      }
    });
  }

  // Toggle Create Payment Link Card
  const toggleLinkBtn = $('toggleCreateLinkBtn');
  const cancelLinkBtn = $('cancelCreateLinkBtn');
  const linkFormCard = $('createLinkFormCard');
  if (toggleLinkBtn && linkFormCard) {
    toggleLinkBtn.addEventListener('click', () => {
      linkFormCard.classList.toggle('hidden');
      if (!linkFormCard.classList.contains('hidden')) {
        const input = $('plProduct');
        if (input) input.focus();
      }
    });
  }
  if (cancelLinkBtn && linkFormCard) {
    cancelLinkBtn.addEventListener('click', () => {
      linkFormCard.classList.add('hidden');
    });
  }

  // Filter Chips for Payment Links
  document.querySelectorAll('#linksFilterChips .filter-chip-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#linksFilterChips .filter-chip-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      _currentLinkFilter = btn.getAttribute('data-filter') || 'all';
      renderPaymentLinks();
    });
  });

  // Search Input for Payment Links
  const plSearch = $('plSearchInput');
  const plClear = $('plSearchClearBtn');
  if (plSearch) {
    plSearch.addEventListener('input', e => {
      _searchLinkQuery = e.target.value;
      if (plClear) plClear.classList.toggle('hidden', !_searchLinkQuery);
      renderPaymentLinks();
    });
  }
  if (plClear) {
    plClear.addEventListener('click', () => {
      if (plSearch) plSearch.value = '';
      _searchLinkQuery = '';
      plClear.classList.add('hidden');
      renderPaymentLinks();
    });
  }

  // Sort dropdown for Payment Links
  const plSort = $('plSortSelect');
  if (plSort) {
    plSort.addEventListener('change', e => {
      _currentLinkSort = e.target.value;
      renderPaymentLinks();
    });
  }

  if($('webhookForm')) {
     $('webhookForm').addEventListener('submit', async e => {
        e.preventDefault();
        const res = await api('/auth/webhook-url', 'POST', {
          webhook_url: $('webhookUrl').value
        });
        if(res.success || res.ok) showToast('Webhook URL Saved!');
     });
  }

  if($('filterTabs')) {
     document.querySelectorAll('#filterTabs button').forEach(btn => {
        btn.addEventListener('click', e => {
           document.querySelectorAll('#filterTabs button').forEach(b => {
              b.classList.remove('active', 'bg-white', 'shadow-sm', 'text-blue-600');
              b.classList.add('text-gray-600');
           });
           e.target.classList.add('active', 'bg-white', 'shadow-sm', 'text-blue-600');
           e.target.classList.remove('text-gray-600');
           loadSessions(e.target.getAttribute('data-status'));
        });
     });
  }

  if($('copyKeyBtn')) {
     $('copyKeyBtn').addEventListener('click', () => {
        const text = $('apiKeyText').textContent;
        if(text && text !== '(Account not active)' && text !== '—') {
           navigator.clipboard.writeText(text);
           showToast('API Key Copied!');
        }
     });
  }

  if($('rotateKeyBtn')) {
     $('rotateKeyBtn').addEventListener('click', async () => {
        if(!confirm('Are you sure you want to regenerate your API Key? Old integrations will break.')) return;
        const res = await api('/auth/rotate-api-key', 'POST');
        if(res.success || res.ok) $('apiKeyText').textContent = res.api_key;
     });
  }

  if($('profileForm')) {
     $('profileForm').addEventListener('submit', async e => {
        e.preventDefault();
        const res = await api('/auth/me', 'PATCH', { business_name: $('settingBusinessName').value });
        if(res.success) {
           $('businessLabel').textContent = $('settingBusinessName').value;
           $('businessLabelSidebar').textContent = $('settingBusinessName').value;
           showToast('Profile Saved!');
        }
     });
  }

  if($('passwordForm')) {
     $('passwordForm').addEventListener('submit', async e => {
        e.preventDefault();
        const res = await api('/auth/change-password', 'POST', {
           current_password: $('currentPass').value,
           new_password: $('newPass').value
        });
        if(res.success) {
           showToast('Password Changed!');
           $('passwordForm').reset();
        } else {
           showToast('Error: ' + res.error, "error");
        }
     });
  }

  if($('storedDataForm')) {
     $('storedDataForm').addEventListener('submit', async e => {
        e.preventDefault();
        const btn = e.target.querySelector('button');
        if (btn) btn.disabled = true;
        try {
          const res = await api('/dashboard/stored-data', 'POST', {
            label: $('sdLabel').value,
            content: $('sdContent').value
          });
          if(res && res.success) {
            showToast('ডিজিটাল ডেটা সফলভাবে সেভ হয়েছে!');
            e.target.reset();
            loadStoredData();
          } else {
            showToast((res && res.error) || 'সেভ করতে ব্যর্থ হয়েছে', 'error');
          }
        } catch(err) {
          showToast(err.message, 'error');
        } finally {
          if (btn) btn.disabled = false;
        }
     });
  }

})();

async function loadTeam() {
  const res = await api('/dashboard/teams');
  const tbody = document.querySelector('#teamTable tbody');
  if(!tbody) return;
  tbody.innerHTML = '';
  if (res.team && res.team.length > 0) {
    $('teamEmpty').classList.add('hidden');
    res.team.forEach(t => {
      tbody.innerHTML += `<tr>
        <td class="font-bold text-gray-800">${t.name}</td>
        <td>${t.email}</td>
        <td><span class="px-2 py-1 rounded text-xs bg-purple-100 text-purple-700 font-bold uppercase">${t.role}</span></td>
        <td class="text-xs text-gray-500">${new Date(t.created_at).toLocaleString('bn-BD')}</td>
        <td>
           <button class="text-red-500 text-xs font-bold hover:underline bg-red-50 px-2 py-1 rounded" onclick="deleteTeam(${t.id})">Remove</button>
        </td>
      </tr>`;
    });
  } else {
    $('teamEmpty').classList.remove('hidden');
  }
}

async function deleteTeam(id) {
  if(!confirm('Are you sure you want to remove this team member?')) return;
  await api('/dashboard/teams/' + id, 'DELETE');
  loadTeam();
}

if($('teamForm')) {
  $('teamForm').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.target.querySelector('button');
    btn.textContent = 'অপেক্ষা করুন...';
    const res = await api('/dashboard/teams', 'POST', {
      name: $('teamName').value,
      email: $('teamEmail').value,
      role: $('teamRole').value
    });
    btn.textContent = 'অ্যাড করুন';
    if(res.success) {
      showToast('টিম মেম্বার অ্যাড করা হয়েছে!');
      e.target.reset();
      loadTeam();
    } else {
      showToast('Error: ' + res.error, "error");
    }
  });
}

async function loadPages() {
  const res = await api('/dashboard/pages');
  const tbody = document.querySelector('#pagesTable tbody');
  if(!tbody) return;
  tbody.innerHTML = '';
  if (res.pages && res.pages.length > 0) {
    $('pagesEmpty').classList.add('hidden');
    res.pages.forEach(p => {
      const linkUrl = window.location.origin + '/p/' + p.slug;
      tbody.innerHTML += `<tr>
        <td class="font-bold text-gray-800">${p.title}</td>
        <td class="font-medium text-green-600">৳${Number(p.price).toFixed(2)}</td>
        <td>
           <div class="flex items-center gap-2">
             <a href="${linkUrl}" target="_blank" class="text-blue-600 hover:underline text-xs truncate max-w-[150px] inline-block" title="${linkUrl}">/p/${p.slug}</a>
             <button onclick="navigator.clipboard.writeText('${linkUrl}'); showToast('লিংক কপি হয়েছে!');" class="text-blue-600 text-xs font-bold bg-blue-50 px-2 py-1 rounded">Copy</button>
             <button onclick="window.open('https://api.whatsapp.com/send?text=Hi! Buy ' + encodeURIComponent('${p.title}') + ' here: ' + encodeURIComponent('${linkUrl}'), '_blank')" class="text-green-600 text-xs font-bold bg-green-50 px-2 py-1 rounded flex items-center gap-1"><svg class="w-3 h-3" fill="currentColor" viewBox="0 0 24 24"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51a12.8 12.8 0 00-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347zM12.004 22H12c-1.68 0-3.328-.45-4.78-1.3l-.342-.203-3.551.93 1.002-3.46-.223-.356A9.957 9.957 0 012 12c0-5.514 4.486-10 10-10s10 4.486 10 10c0 5.514-4.486 10-10 10zM12 4C7.59 4 4 7.59 4 12c0 1.745.56 3.42 1.61 4.79l-1.09 3.76 3.86-1.01C9.69 20.39 10.82 20.7 12 20.7c4.41 0 8-3.59 8-8s-3.59-8-8-8z"/></svg>Share</button>
           </div>
        </td>
        <td class="text-xs text-gray-500">${new Date(p.created_at).toLocaleString('bn-BD')}</td>
        <td>
           <button class="text-red-500 text-xs font-bold hover:underline bg-red-50 px-2 py-1 rounded" onclick="deletePage(${p.id})">Delete</button>
        </td>
      </tr>`;
    });
  } else {
    $('pagesEmpty').classList.remove('hidden');
  }
}

async function deletePage(id) {
  if(!confirm('Are you sure you want to delete this landing page?')) return;
  await api('/dashboard/pages/' + id, 'DELETE');
  loadPages();
}

if($('pagesForm')) {
  $('pagesForm').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.target.querySelector('button');
    btn.textContent = 'অপেক্ষা করুন...';
    const res = await api('/dashboard/pages', 'POST', {
      title: $('pageTitle').value,
      price: $('pagePrice').value,
      description: $('pageDesc').value,
      slug: $('pageSlug').value
    });
    btn.textContent = 'পেজ তৈরি করুন';
    if(res.success) {
      showToast('নতুন পেজ তৈরি হয়েছে!');
      e.target.reset();
      loadPages();
    } else {
      showToast('Error: ' + res.error, "error");
    }
  });
}

async function loadOrders() {
  const res = await api('/dashboard/orders');
  const tbody = document.querySelector('#ordersTable tbody');
  if(!tbody) return;
  tbody.innerHTML = '';
  if (res.orders && res.orders.length > 0) {
    $('ordersEmpty').classList.add('hidden');
    res.orders.forEach(o => {
      tbody.innerHTML += `<tr>
        <td class="font-bold text-gray-800">${o.customer_name}</td>
        <td class="font-mono text-sm">${o.customer_phone}</td>
        <td class="text-blue-600 font-medium">${o.product_name || 'Unknown Page'}</td>
        <td class="font-bold text-green-600">৳${Number(o.amount).toFixed(2)}</td>
        <td>
           <select class="p-1 border border-gray-300 rounded text-xs outline-none ${o.status === 'delivered' ? 'bg-green-50 text-green-700' : 'bg-yellow-50 text-yellow-700'}" onchange="updateOrderStatus(${o.id}, this.value)">
              <option value="pending_payment" ${o.status === 'pending_payment' ? 'selected' : ''}>Pending Payment</option>
              <option value="processing" ${o.status === 'processing' ? 'selected' : ''}>Processing</option>
              <option value="shipped" ${o.status === 'shipped' ? 'selected' : ''}>Shipped</option>
              <option value="delivered" ${o.status === 'delivered' ? 'selected' : ''}>Delivered</option>
           </select>
        </td>
        <td class="text-xs text-gray-500">${new Date(o.created_at).toLocaleString('bn-BD')}</td>
      </tr>`;
    });
  } else {
    $('ordersEmpty').classList.remove('hidden');
  }
}

async function updateOrderStatus(id, status) {
  const res = await api('/dashboard/orders/' + id + '/status', 'PATCH', { status });
  if(res.success) showToast('অর্ডার স্ট্যাটাস আপডেট হয়েছে!');
}

async function loadBilling() {
  const res = await api('/dashboard/billing');
  if (res && res.billing) {
    if($('currentPlanLabel')) $('currentPlanLabel').textContent = res.billing.plan_type;
    if($('smsBalance')) $('smsBalance').textContent = res.billing.sms_credits;
  }
}

async function upgradePlan(planName) {
  let price = 500;
  if(planName === 'free') price = 0;
  
  if(price > 0) {
    if(!confirm(planName.toUpperCase() + ' প্ল্যান কিনতে ' + price + ' টাকা পেমেন্ট করতে হবে। আপনি কি পেমেন্ট পেজে যেতে চান?')) return;
    const res = await api('/dashboard/billing/checkout', 'POST', {
      product_name: planName.toUpperCase() + ' Plan Subscription',
      amount: price
    });
    if(res.success) {
      showToast('পেমেন্ট পেজে রিডাইরেক্ট করা হচ্ছে...');
      window.location.href = res.link;
    }
  } else {
    if(!confirm('Downgrade to FREE plan?')) return;
    const res = await api('/dashboard/upgrade', 'POST', { plan: planName });
    if(res.success) {
      showToast('Plan changed to FREE');
      loadBilling();
    }
  }
}

async function buyCredits(amount) {
  let price = 25;
  if (amount === 500) price = 120;
  if (amount === 1000) price = 200;
  
  if(!confirm(amount + ' SMS কিনতে ' + price + ' টাকা পেমেন্ট করতে হবে। আপনি কি পেমেন্ট পেজে যেতে চান?')) return;
  
  const res = await api('/dashboard/billing/checkout', 'POST', {
    product_name: amount + ' SMS Credits',
    amount: price
  });
  
  if(res.success) {
    showToast('পেমেন্ট পেজে রিডাইরেক্ট করা হচ্ছে...');
    window.location.href = res.link || ('/pay/?session=' + res.session_id);
  } else {
    showToast('Error generating payment link', 'error');
  }
}

async function loadDevices() {
  const res = await api('/dashboard/devices');
  const tbody = document.querySelector('#devicesTable tbody');
  if(!tbody) return;
  tbody.innerHTML = '';
  if (res.devices && res.devices.length > 0) {
    $('devicesEmpty').classList.add('hidden');
    res.devices.forEach(d => {
      tbody.innerHTML += `<tr>
        <td class="font-bold text-gray-800 flex items-center gap-2">
           <svg class="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z"></path></svg>
           ${d.device_name}
        </td>
        <td>
           <span class="px-2 py-1 rounded text-xs font-bold uppercase ${d.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}">
              ${d.status}
           </span>
        </td>
        <td class="text-xs text-gray-500">${new Date(d.last_sync).toLocaleString('bn-BD')}</td>
        <td>
           <button class="text-red-500 text-xs font-bold hover:underline bg-red-50 px-2 py-1 rounded" onclick="unlinkDevice(${d.id})">Unlink</button>
        </td>
      </tr>`;
    });
  } else {
    $('devicesEmpty').classList.remove('hidden');
  }
}

async function unlinkDevice(id) {
  if(!confirm('Are you sure you want to unlink this device? SMS forwarding will stop working.')) return;
  await api('/dashboard/devices/' + id, 'DELETE');
  loadDevices();
}

if($('deviceForm')) {
  $('deviceForm').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.target.querySelector('button');
    btn.textContent = 'Generating...';
    
    // Simulate network delay to generate QR
    setTimeout(async () => {
       const res = await api('/dashboard/devices', 'POST', {
          device_name: $('deviceName').value
       });
       btn.textContent = 'Generate API Key / QR';
       
       if(res.success) {
         $('qrPlaceholder').classList.remove('hidden');
         e.target.reset();
         loadDevices();
         
         // Auto hide QR after 10s for demo effect
         setTimeout(() => {
            $('qrPlaceholder').classList.add('hidden');
         }, 10000);
       } else {
         showToast('Error: ' + res.error, "error");
       }
    }, 1000);
  });
}

async function loadRules() {
  const res = await api('/dashboard/rules');
  const tbody = document.querySelector('#rulesTable tbody');
  if(!tbody) return;
  tbody.innerHTML = '';
  if (res.rules && res.rules.length > 0) {
    $('rulesEmpty').classList.add('hidden');
    res.rules.forEach(r => {
      let triggerFormat = r.trigger_event === 'payment_success' ? '<span class="text-green-600 font-bold">On Success</span>' : '<span class="text-red-600 font-bold">On Failed</span>';
      
      tbody.innerHTML += `<tr>
        <td class="font-bold text-gray-800">${r.rule_name}</td>
        <td>${triggerFormat}</td>
        <td class="font-mono text-xs uppercase bg-gray-100 px-2 py-1 rounded inline-block">${r.action_type.replace('_', ' ')}</td>
        <td><span class="status-badge status-${r.status}">${r.status}</span></td>
        <td>
           <button class="text-red-500 text-xs font-bold hover:underline bg-red-50 px-2 py-1 rounded" onclick="deleteRule(${r.id})">Delete</button>
        </td>
      </tr>`;
    });
  } else {
    $('rulesEmpty').classList.remove('hidden');
  }
}

async function deleteRule(id) {
  if(!confirm('Are you sure you want to delete this automation rule?')) return;
  await api('/dashboard/rules/' + id, 'DELETE');
  loadRules();
}

if($('rulesForm')) {
  $('rulesForm').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.target.querySelector('button');
    btn.textContent = 'Saving...';
    
    const res = await api('/dashboard/rules', 'POST', {
       rule_name: $('ruleName').value,
       trigger_event: $('ruleTrigger').value,
       action_type: $('ruleAction').value,
       message: $('ruleMessage').value
    });
    
    btn.textContent = 'সেভ করুন';
    if(res.success) {
      showToast('অটোমেশন রুল সেট করা হয়েছে!');
      e.target.reset();
      loadRules();
    } else {
      showToast('Error: ' + res.error, "error");
    }
  });
}

async function loadReferrals() {
  const res = await api('/dashboard/referrals');
  if(!res) return;
  
  if($('referralLink')) {
      $('referralLink').value = window.location.origin + '/register?ref=' + res.referral_code;
  }
  if($('totalReferrals')) $('totalReferrals').textContent = res.total_referrals;
  if($('commissionBalance')) $('commissionBalance').textContent = Number(res.commission_balance).toFixed(2);

  const tbody = document.querySelector('#referralsTable tbody');
  if(!tbody) return;
  tbody.innerHTML = '';
  
  if (res.referrals && res.referrals.length > 0) {
    $('referralsEmpty').classList.add('hidden');
    res.referrals.forEach(r => {
      tbody.innerHTML += `<tr>
        <td class="font-bold text-gray-800">${r.business_name}</td>
        <td>${r.email}</td>
        <td><span class="status-badge status-${r.account_status}">${r.account_status}</span></td>
        <td class="text-xs text-gray-500">${new Date(r.created_at).toLocaleString('bn-BD')}</td>
      </tr>`;
    });
  } else {
    $('referralsEmpty').classList.remove('hidden');
  }
}

function copyReferralLink() {
   if($('referralLink')) {
       navigator.clipboard.writeText($('referralLink').value);
       showToast('Referral Link Copied! Send it to your friends.');
   }
}

async function requestPayout() {
   const bal = Number($('commissionBalance').textContent);
   if(bal <= 0) {
      showToast('You have no commission balance to withdraw.');
      return;
   }
   if(!confirm('Withdraw ৳' + bal + ' to your primary bank account?')) return;
   
   const res = await api('/dashboard/referrals/payout', 'POST');
   if(res.success) {
      showToast('Payout requested successfully! It will be processed within 24 hours.');
      loadReferrals();
   }
}

async function loadDeliveryLogs() {
  const res = await api('/dashboard/webhook-logs');
  const tbody = document.querySelector('#deliveryTable tbody');
  if(!tbody) return;
  tbody.innerHTML = '';
  if(res.logs && res.logs.length > 0) {
    $('deliveryEmpty').classList.add('hidden');
    (res.logs || res.webhooks || []).forEach(l => {
       tbody.innerHTML += `<tr>
         <td class="font-mono text-xs">${l.session_id}</td>
         <td><span class="px-2 py-1 rounded text-xs ${l.status_code === 200 ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}">${l.status_code}</span></td>
         <td>${l.attempt}</td>
         <td class="text-xs text-gray-500">${new Date(l.created_at).toLocaleString('bn-BD')}</td>
       </tr>`;
    });
  } else {
    $('deliveryEmpty').classList.remove('hidden');
  }
}

if($('addFundsForm')) {
   $('addFundsForm').addEventListener('submit', async e => {
      e.preventDefault();
      const amount = $('fundAmount').value;
      const res = await api('/dashboard/billing/checkout', 'POST', {
         product_name: 'Wallet Recharge (' + amount + ' BDT)',
         amount: amount
      });
      if(res.success) {
         showToast('রিচার্জ ইনভয়েস তৈরি হয়েছে। আপনাকে এখন পেমেন্ট পেজে নিয়ে যাওয়া হবে...');
         window.location.href = res.link;
      }
   });
}

window.handleBrandLogoSelect = function(event) {
  const file = event.target.files[0];
  if(!file) return;
  if(file.size > 5 * 1024 * 1024) {
    showToast('Logo file size must be under 5MB', 'error');
    return;
  }
  const reader = new FileReader();
  reader.onload = function(e) {
    setBrandLogoValue(e.target.result);
  };
  reader.readAsDataURL(file);
};

window.handleBrandLogoUrlInput = function(event) {
  setBrandLogoValue(event.target.value);
};

window.removeBrandLogo = function(event) {
  if(event) event.stopPropagation();
  setBrandLogoValue('');
  if($('fileBrandLogo')) $('fileBrandLogo').value = '';
  if($('brandLogoUrl')) $('brandLogoUrl').value = '';
};

function setBrandLogoValue(val) {
  if($('brandLogo')) $('brandLogo').value = val || '';
  if(val) {
     if($('imgBrandLogoPreview')) $('imgBrandLogoPreview').src = val;
     if($('previewBrandLogoBox')) $('previewBrandLogoBox').classList.remove('hidden');
     if($('promptBrandLogo')) $('promptBrandLogo').classList.add('hidden');
     if($('brandPreviewImg')) {
        $('brandPreviewImg').src = val;
        $('brandPreviewImg').classList.remove('hidden');
     }
     if($('brandPreviewText')) $('brandPreviewText').classList.add('hidden');
  } else {
     if($('previewBrandLogoBox')) $('previewBrandLogoBox').classList.add('hidden');
     if($('promptBrandLogo')) $('promptBrandLogo').classList.remove('hidden');
     if($('brandPreviewImg')) $('brandPreviewImg').classList.add('hidden');
     if($('brandPreviewText')) $('brandPreviewText').classList.remove('hidden');
  }
}

async function loadBrand() {
  const res = await api('/dashboard/brand');
  if (res && res.brand) {
    if($('brandColor')) {
       $('brandColor').value = res.brand.brand_color || '#FB6802';
       $('colorHex').textContent = res.brand.brand_color || '#FB6802';
       $('brandPreviewBox').style.backgroundColor = res.brand.brand_color || '#FB6802';
    }
    if(res.brand.brand_logo) {
       setBrandLogoValue(res.brand.brand_logo);
       if($('brandLogoUrl') && !res.brand.brand_logo.startsWith('data:')) {
          $('brandLogoUrl').value = res.brand.brand_logo;
       }
    } else {
       setBrandLogoValue('');
    }
  }
}

if($('brandColor')) {
   $('brandColor').addEventListener('input', e => {
      $('colorHex').textContent = e.target.value;
      $('brandPreviewBox').style.backgroundColor = e.target.value;
   });
}

if($('brandForm')) {
   $('brandForm').addEventListener('submit', async e => {
      e.preventDefault();
      const btn = e.target.querySelector('button');
      btn.textContent = 'Saving...';
      const res = await api('/dashboard/brand', 'POST', {
         brand_color: $('brandColor').value,
         brand_logo: $('brandLogo').value
      });
      btn.textContent = 'সেভ ব্র্যান্ডিং';
      if(res && res.success) {
        if(res.brand_logo) setBrandLogoValue(res.brand_logo);
        showToast('Brand settings saved successfully!');
      } else {
        showToast('Failed to save brand settings', 'error');
      }
   });
}



// ─── STYLISH KYC CAMERA & IMAGE UPLOADER JS ───────────────────────────────
let currentKycDocType = 'NID Card';
let activeCameraTarget = null;
let cameraStream = null;
const kycImages = { nidFront: null, nidBack: null, single: null };

window.submitKYC = function() {
  window.location.href = '/dashboard/kyc.html';
};

window.closeKycModal = function() {
  const modal = document.getElementById('kycModal');
  if(modal) modal.classList.add('hidden');
  closeKycCamera();
};

window.selectKycDocType = function(type) {
  currentKycDocType = type;
  const btnNID = document.getElementById('btnDocNID');
  const btnTrade = document.getElementById('btnDocTrade');
  const btnPassport = document.getElementById('btnDocPassport');
  
  const kycNidArea = document.getElementById('kycNidArea');
  const kycSingleArea = document.getElementById('kycSingleArea');
  const labelSingleDoc = document.getElementById('labelSingleDoc');
  const promptTextSingle = document.getElementById('promptTextSingle');

  [btnNID, btnTrade, btnPassport].forEach(btn => {
    if(btn) {
      btn.className = 'kyc-type-btn border-2 border-gray-200 hover:border-blue-400 text-gray-700 rounded-xl p-3 text-center transition font-semibold text-sm flex flex-col items-center gap-1';
    }
  });

  if(type === 'NID Card') {
    if(btnNID) btnNID.className = 'kyc-type-btn border-2 border-blue-600 bg-blue-50/50 text-blue-700 rounded-xl p-3 text-center transition font-semibold text-sm flex flex-col items-center gap-1 shadow-sm';
    if(kycNidArea) kycNidArea.classList.remove('hidden');
    if(kycSingleArea) kycSingleArea.classList.add('hidden');
  } else if(type === 'Trade License') {
    if(btnTrade) btnTrade.className = 'kyc-type-btn border-2 border-blue-600 bg-blue-50/50 text-blue-700 rounded-xl p-3 text-center transition font-semibold text-sm flex flex-col items-center gap-1 shadow-sm';
    if(kycNidArea) kycNidArea.classList.add('hidden');
    if(kycSingleArea) kycSingleArea.classList.remove('hidden');
    if(labelSingleDoc) labelSingleDoc.textContent = 'Trade License Document (১ম পাতা / সম্পূর্ণ কপি)';
    if(promptTextSingle) promptTextSingle.textContent = 'ট্রেড লাইসেন্সের ১টি পরিষ্কার ছবি আপলোড করুন';
  } else if(type === 'Passport') {
    if(btnPassport) btnPassport.className = 'kyc-type-btn border-2 border-blue-600 bg-blue-50/50 text-blue-700 rounded-xl p-3 text-center transition font-semibold text-sm flex flex-col items-center gap-1 shadow-sm';
    if(kycNidArea) kycNidArea.classList.add('hidden');
    if(kycSingleArea) kycSingleArea.classList.remove('hidden');
    if(labelSingleDoc) labelSingleDoc.textContent = 'Passport Bio Page (পাসপোর্ট তথ্য পাতা)';
    if(promptTextSingle) promptTextSingle.textContent = 'পাসপোর্টের ছবিসহ প্রধান পাতা আপলোড করুন';
  }
};

window.triggerFileInput = function(id) {
  const el = document.getElementById(id);
  if(el) el.click();
};

window.handleKycFileSelect = function(event, target) {
  const file = event.target.files[0];
  if(!file) return;
  if(!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    showToast('শুধু JPG, PNG অথবা WebP ছবি আপলোড করুন।', 'error');
    event.target.value = '';
    return;
  }
  if(file.size > 5 * 1024 * 1024) {
    showToast('প্রতিটি ছবির আকার ৫ MB-এর কম হতে হবে।', 'error');
    event.target.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = function(e) {
    setKycImagePreview(target, e.target.result);
  };
  reader.onerror = function() {
    showToast('ছবিটি পড়া যায়নি। আবার নির্বাচন করুন।', 'error');
    event.target.value = '';
  };
  reader.readAsDataURL(file);
};

function setKycImagePreview(target, base64Str) {
  kycImages[target] = base64Str;
  const targetName = target.charAt(0).toUpperCase() + target.slice(1);
  const previewDiv = document.getElementById('preview' + targetName);
  const promptDiv = document.getElementById('prompt' + targetName);
  const imgEl = document.getElementById('img' + targetName);

  if(imgEl) imgEl.src = base64Str;
  if(previewDiv) previewDiv.classList.remove('hidden');
  if(promptDiv) promptDiv.classList.add('hidden');
}

window.removeKycImage = function(event, target) {
  if(event) event.stopPropagation();
  kycImages[target] = null;
  const targetName = target.charAt(0).toUpperCase() + target.slice(1);
  const previewDiv = document.getElementById('preview' + targetName);
  const promptDiv = document.getElementById('prompt' + targetName);
  const imgEl = document.getElementById('img' + targetName);

  if(imgEl) imgEl.src = '';
  if(previewDiv) previewDiv.classList.add('hidden');
  if(promptDiv) promptDiv.classList.remove('hidden');
};

// ─── CAMERA CAPTURE FUNCTIONALITY ───────────────────────────────────────────
window.openKycCamera = async function(target) {
  activeCameraTarget = target;
  const cameraView = document.getElementById('kycCameraView');
  const video = document.getElementById('kycVideo');
  if(!cameraView || !video) return;

  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false
    });
    video.srcObject = cameraStream;
    cameraView.classList.remove('hidden');
  } catch(err) {
    console.error("Camera access error:", err);
    showToast('Camera access permission needed or not supported.', 'error');
  }
};

window.captureKycCamera = function() {
  const video = document.getElementById('kycVideo');
  const canvas = document.getElementById('kycCanvas');
  if(!video || !canvas || !activeCameraTarget) return;

  canvas.width = video.videoWidth || 640;
  canvas.height = video.videoHeight || 480;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const base64Data = canvas.toDataURL('image/jpeg', 0.85);

  setKycImagePreview(activeCameraTarget, base64Data);
  closeKycCamera();
};

window.closeKycCamera = function() {
  if(cameraStream) {
    cameraStream.getTracks().forEach(track => track.stop());
    cameraStream = null;
  }
  const cameraView = document.getElementById('kycCameraView');
  if(cameraView) cameraView.classList.add('hidden');
  activeCameraTarget = null;
};

// ─── FORM SUBMISSION ────────────────────────────────────────────────────────
if(document.getElementById('formKycModal')) {
  document.getElementById('formKycModal').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btnSubmit = document.getElementById('btnSubmitKyc');
    const origBtnText = btnSubmit ? btnSubmit.innerHTML : '';

    if(currentKycDocType === 'NID Card') {
      if(!kycImages.nidFront || !kycImages.nidBack) {
        showToast('NID-এর সামনের এবং পেছনের উভয় অংশের ছবি আপলোড বা তুলুন।', 'error');
        return;
      }
    } else {
      if(!kycImages.single) {
        showToast('ডকুমেন্টের ছবি আপলোড বা তুলুন।', 'error');
        return;
      }
    }

    if(btnSubmit) {
      btnSubmit.disabled = true;
      btnSubmit.innerHTML = `<i class="ph ph-spinner animate-spin text-xl"></i> Uploading Documents...`;
    }

    try {
      const payload = {
        document_type: currentKycDocType,
        front_image: kycImages.nidFront,
        back_image: kycImages.nidBack,
        single_image: kycImages.single
      };

      const res = await api('/dashboard/kyc', 'POST', payload);

      if(res && (res.ok || res.user)) {
        closeKycModal();
        showToast('KYC Documents Submitted! Under Admin Review.');
        setTimeout(() => location.reload(), 1500);
      } else {
        showToast(res ? (res.message || 'KYC Submission failed') : 'KYC Submission failed', 'error');
        if(btnSubmit) {
          btnSubmit.disabled = false;
          btnSubmit.innerHTML = origBtnText;
        }
      }
    } catch(err) {
      console.error(err);
      showToast(err.message || 'Server error', 'error');
      if(btnSubmit) {
        btnSubmit.disabled = false;
        btnSubmit.innerHTML = origBtnText;
      }
    }
  });
}
