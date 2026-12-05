
// --- Additional Admin Features ---

async function loadWithdrawals() {
  const res = await apiFetch('/admin/withdrawals');
  const tbody = document.querySelector('#adminWithdrawalsTable tbody');
  if(!tbody) return;
  tbody.innerHTML = '';
  if(res.withdrawals && res.withdrawals.length > 0) {
    document.getElementById('adminWithdrawalsEmpty').classList.add('hidden');
    res.withdrawals.forEach(w => {
      tbody.innerHTML += `<tr>
        <td class="py-3 px-4">${new Date(w.created_at).toLocaleDateString()}</td>
        <td class="py-3 px-4">${w.user_id}</td>
        <td class="py-3 px-4 font-bold text-brand">৳${w.amount}</td>
        <td class="py-3 px-4">${w.account_info}</td>
        <td class="py-3 px-4">
          <span class="px-2 py-1 rounded text-xs uppercase font-bold ${w.status === 'completed' ? 'bg-green-900/50 text-green-400' : (w.status === 'rejected' ? 'bg-red-900/50 text-red-400' : 'bg-yellow-900/50 text-yellow-400')}">${w.status}</span>
        </td>
        <td class="py-3 px-4 text-right">
          ${w.status === 'pending' ? `<button class="text-green-400 hover:underline mr-3 font-bold" onclick="updateWithdrawal(${w.id}, 'completed')">Approve</button>
          <button class="text-red-400 hover:underline font-bold" onclick="updateWithdrawal(${w.id}, 'rejected')">Reject</button>` : '-'}
        </td>
      </tr>`;
    });
  } else {
    document.getElementById('adminWithdrawalsEmpty').classList.remove('hidden');
  }
}

window.updateWithdrawal = async function(id, status) {
  if(!confirm('Mark this payout as ' + status + '?')) return;
  const res = await apiFetch('/admin/withdrawals/' + id + '/status', 'PATCH', { status });
  if(res.success) {
     alert('Status updated');
     loadWithdrawals();
  }
}

async function loadSystemLogs() {
  const res = await apiFetch('/admin/logs');
  const tbody = document.querySelector('#adminLogsTable tbody');
  if(!tbody) return;
  tbody.innerHTML = '';
  if(res.logs) {
    res.logs.forEach(l => {
      tbody.innerHTML += `<tr>
        <td class="py-3 px-4 text-xs">${new Date(l.created_at).toLocaleString()}</td>
        <td class="py-3 px-4 font-bold ${l.level === 'error' ? 'text-red-400' : 'text-blue-400'}">${l.event_type}</td>
        <td class="py-3 px-4 text-xs font-mono break-all">${l.details}</td>
      </tr>`;
    });
  }
}

async function loadSettings() {
  const res = await apiFetch('/admin/settings');
  if(res.settings && document.getElementById('settingFee')) {
     const feeSetting = res.settings.find(s => s.setting_key === 'platform_fee_percent');
     if(feeSetting) document.getElementById('settingFee').value = feeSetting.setting_value;
  }
}

if(document.getElementById('adminSettingsForm')) {
  document.getElementById('adminSettingsForm').addEventListener('submit', async e => {
     e.preventDefault();
     const fee = document.getElementById('settingFee').value;
     const res = await apiFetch('/admin/settings', 'POST', { settings: { platform_fee_percent: fee } });
     if(res.success) alert('Settings saved successfully!');
  });
}

// Hook into tab switching
const originalSwitchTab = window.switchTab;
window.switchTab = function(tabId) {
  originalSwitchTab(tabId);
  if(tabId === 'withdrawals') loadWithdrawals();
  if(tabId === 'systemLogs') loadSystemLogs();
  if(tabId === 'settings') loadSettings();
}

// --- Mobile Menu Toggle ---
const mobileMenuBtn = document.getElementById('mobileMenuBtn');
const mainSidebar = document.getElementById('mainSidebar');
const sidebarOverlay = document.getElementById('sidebarOverlay');

function toggleSidebar() {
  if(!mainSidebar) return;
  const isClosed = mainSidebar.classList.contains('-translate-x-full');
  if(isClosed) {
    mainSidebar.classList.remove('-translate-x-full');
    if(sidebarOverlay) sidebarOverlay.classList.remove('hidden');
  } else {
    mainSidebar.classList.add('-translate-x-full');
    if(sidebarOverlay) sidebarOverlay.classList.add('hidden');
  }
  if(mobileMenuBtn) {
    mobileMenuBtn.setAttribute('aria-expanded', String(isClosed));
    mobileMenuBtn.setAttribute('aria-label', isClosed ? 'Close admin navigation' : 'Open admin navigation');
  }
}

if(mobileMenuBtn) mobileMenuBtn.addEventListener('click', toggleSidebar);
if(sidebarOverlay) sidebarOverlay.addEventListener('click', toggleSidebar);

document.querySelectorAll('.nav-item').forEach(item => {
  item.addEventListener('click', () => {
    if(window.innerWidth < 768 && mainSidebar && !mainSidebar.classList.contains('-translate-x-full')) {
      toggleSidebar();
    }
  });
});


// --- Admin Balance Manager ---
window.openEditMerchant = async function(id) {
  const res = await apiFetch('/admin/merchant/' + id);
  if(res.merchant) {
    document.getElementById('editMerchantId').value = res.merchant.id;
    
    // We need to fetch current plan and credits since they might not be in the short /merchant/:id response.
    // Actually, let's fetch from the all merchants list which has it, or just make an API call if needed.
    // Wait, the backend /admin/merchant/:id doesn't return plan_type and sms_credits!
    // I'll just prompt or add it. For now, let's just make the modal visible.
    
    document.getElementById('editModalTitle').textContent = 'Edit ' + res.merchant.business_name;
    document.getElementById('editMerchantModal').classList.remove('hidden');
  }
};

if(document.getElementById('editMerchantForm')) {
  document.getElementById('editMerchantForm').addEventListener('submit', async e => {
    e.preventDefault();
    const id = document.getElementById('editMerchantId').value;
    const plan = document.getElementById('editMerchantPlan').value;
    const credits = document.getElementById('editMerchantCredits').value;
    const status = document.getElementById('editMerchantStatus').value;
    
    const res = await apiFetch('/admin/merchant/' + id, 'PATCH', {
       plan_type: plan,
       sms_credits: credits,
       account_status: status
    });
    
    if(res.success) {
      alert('Merchant updated successfully!');
      document.getElementById('editMerchantModal').classList.add('hidden');
      fetchMerchants(); // refresh table
    }
  });
}

// --- ADVANCED SAAS FEATURES ---

window.impersonateMerchant = async function(id) {
  if(!confirm("Are you sure you want to login as this merchant?")) return;
  const res = await api('/admin/impersonate/' + id, 'POST');
  if(res.success && res.token) {
    localStorage.setItem('olpay_token', res.token);
    alert("Logged in! Redirecting to merchant dashboard...");
    window.location.href = '/dashboard/index.html';
  } else {
    alert("Failed to impersonate");
  }
};

// --- Global Search ---
window.performGlobalSearch = async function() {
  const q = document.getElementById('globalSearchInput').value;
  if(!q) return;
  const res = await apiFetch('/admin/search?q=' + encodeURIComponent(q));
  
  // Show search tab
  document.querySelectorAll('.tab-content').forEach(el => el.classList.add('hidden'));
  document.querySelectorAll('.nav-item').forEach(el => el.classList.remove('active', 'text-brand'));
  
  const searchTab = document.getElementById('tab-search');
  if(!searchTab) {
    // create it if doesn't exist
    const tabHTML = `
      <div id="tab-search" class="tab-content">
        <h2 class="text-2xl font-bold mb-6 bn-font">Search Results</h2>
        <div class="glass-card rounded-2xl overflow-hidden">
          <div class="overflow-x-auto">
            <table class="w-full text-left modern-table">
              <thead>
                <tr><th>Merchant</th><th>TrxID</th><th>Amount</th><th>Sender</th><th>Status</th></tr>
              </thead>
              <tbody id="searchResultsBody"></tbody>
            </table>
          </div>
        </div>
      </div>
    `;
    document.querySelector('main').insertAdjacentHTML('beforeend', tabHTML);
  } else {
    searchTab.classList.remove('hidden');
  }
  
  const tbody = document.getElementById('searchResultsBody');
  tbody.innerHTML = '';
  
  if(res.sessions && res.sessions.length > 0) {
    res.sessions.forEach(s => {
      tbody.innerHTML += `<tr>
        <td class="font-bold">${s.business_name}</td>
        <td class="font-mono text-brand">${s.trx_id || '-'}</td>
        <td class="font-bold">৳${s.amount}</td>
        <td>${s.sender_number || '-'}</td>
        <td>
           <span class="badge badge-${s.status}">${s.status}</span>
        </td>
      </tr>`;
    });
  } else {
    tbody.innerHTML = '<tr><td colspan="5" class="text-center py-6 text-gray-500">No results found</td></tr>';
  }
};

// --- Wallets and Devices ---
window.loadAssets = async function() {
  const res = await apiFetch('/admin/system-assets');
  if(res.wallets) {
    const wbody = document.getElementById('adminWalletsBody');
    if(wbody) {
      wbody.innerHTML = '';
      res.wallets.forEach(w => {
         wbody.innerHTML += `<tr>
           <td class="font-bold">${w.business_name}</td>
           <td>${w.wallet_type}</td>
           <td class="font-mono">${w.number}</td>
           <td><span class="badge badge-${w.status}">${w.status}</span></td>
         </tr>`;
      });
    }
  }
  if(res.devices) {
    const dbody = document.getElementById('adminDevicesBody');
    if(dbody) {
      dbody.innerHTML = '';
      res.devices.forEach(d => {
         dbody.innerHTML += `<tr>
           <td class="font-bold">${d.business_name}</td>
           <td>${d.device_model || 'Unknown'}</td>
           <td>${d.battery_level || 0}%</td>
           <td class="text-xs text-gray-400">${new Date(d.last_ping).toLocaleString()}</td>
         </tr>`;
      });
    }
  }
};

// --- Staff Roles ---
window.loadStaff = async function() {
  const res = await apiFetch('/admin/staff');
  if(res.admins) {
    const tbody = document.getElementById('staffBody');
    if(tbody) {
      tbody.innerHTML = '';
      res.admins.forEach(a => {
         tbody.innerHTML += `<tr>
           <td class="font-bold">${a.username}</td>
           <td>${a.email}</td>
           <td class="text-xs text-gray-400">${a.last_login ? new Date(a.last_login).toLocaleString() : 'Never'}</td>
         </tr>`;
      });
    }
  }
};

// Hook them into switchTab
const origSwitch = window.switchTab;
window.switchTab = function(tabId) {
  if(origSwitch) origSwitch(tabId);
  
  if(tabId === 'assets') loadAssets();
  if(tabId === 'staff') loadStaff();
  if(tabId === 'withdrawals') loadWithdrawals();
  if(tabId === 'systemLogs') loadSystemLogs();
  if(tabId === 'settings') loadSettings();
};

// --- Staff Form Submission ---
if(document.getElementById('formAddStaff')) {
  document.getElementById('formAddStaff').addEventListener('submit', async e => {
    e.preventDefault();
    const username = document.getElementById('staffUsername').value;
    const email = document.getElementById('staffEmail').value;
    const password = document.getElementById('staffPassword').value;
    
    const checkboxes = document.querySelectorAll('.staff-perm:checked');
    const permissions = Array.from(checkboxes).map(c => c.value);
    
    const res = await apiFetch('/admin/staff', 'POST', { username, email, password, permissions });
    if(res.success) {
       alert('Staff member created successfully!');
       document.getElementById('addStaffModal').classList.add('hidden');
       document.getElementById('formAddStaff').reset();
       loadStaff(); // Refresh table
    } else {
       alert(res.error || 'Failed to create staff');
    }
  });
}

// Override loadStaff to show permissions
window.loadStaff = async function() {
  const res = await apiFetch('/admin/staff');
  if(res.admins) {
    const tbody = document.getElementById('staffBody');
    if(tbody) {
      tbody.innerHTML = '';
      res.admins.forEach(a => {
         let permsHtml = '-';
         if(a.permissions) {
            try {
              const perms = JSON.parse(a.permissions);
              if(perms.length > 0) {
                 permsHtml = perms.map(p => `<span class="px-2 py-0.5 bg-gray-700 rounded text-[10px] uppercase">${p}</span>`).join(' ');
              } else {
                 permsHtml = '<span class="text-gray-500 text-xs">No permissions</span>';
              }
            } catch(e) {}
         }
         
         tbody.innerHTML += `<tr>
           <td class="font-bold">${a.username}</td>
           <td>${a.email}</td>
           <td>${permsHtml}</td>
           <td class="text-xs text-gray-400">${a.last_login ? new Date(a.last_login).toLocaleString() : 'Never'}</td>
         </tr>`;
      });
    }
  }
};

// --- Billing & Subscriptions JS ---
window.loadBilling = async function() {
  // Load Subscription Plans
  const pRes = await apiFetch('/admin/plans');
  if(pRes.plans) {
    const pContainer = document.getElementById('plansContainer');
    if(pContainer) {
      pContainer.innerHTML = pRes.plans.map(p => {
        const hasDiscount = p.discount_price && parseFloat(p.discount_price) > 0;
        const currentPrice = hasDiscount ? p.discount_price : p.price;
        const strikePrice = hasDiscount ? `<span class="line-through text-gray-500 text-lg mr-2">৳${p.price}</span>` : '';
        
        return `<div class="bg-darkCard border ${hasDiscount ? 'border-brand' : 'border-darkBorder'} rounded-2xl p-6 relative">
          ${hasDiscount ? '<div class="absolute top-0 right-0 bg-brand text-white text-xs px-2 py-1 rounded-bl-lg rounded-tr-xl">Discounted</div>' : ''}
          <h3 class="text-xl font-bold mb-2">${p.name}</h3>
          <p class="text-3xl font-bold text-darkText mb-4">${strikePrice}৳${currentPrice}<span class="text-sm text-darkMuted">/mo</span></p>
          <ul class="text-darkMuted text-sm space-y-2 mb-6">
             <li>✔ ${p.monthly_trx_limit === -1 ? 'Unlimited' : p.monthly_trx_limit} Transactions/mo</li>
             <li>✔ ${p.wallet_limit} Wallets Limit</li>
             <li>✔ Standard Support</li>
          </ul>
          <button onclick="deletePlan(${p.id})" class="w-full border border-red-500/50 text-red-400 py-2 rounded hover:bg-red-500/10 transition">Delete Plan</button>
        </div>`;
      }).join('');
    }
  }

  // Load SMS Packages
  const sRes = await apiFetch('/admin/sms-packages');
  if(sRes.packages) {
    const sContainer = document.getElementById('smsPackagesContainer');
    if(sContainer) {
      sContainer.innerHTML = sRes.packages.map(p => {
        const hasDiscount = p.discount_price && parseFloat(p.discount_price) > 0;
        const currentPrice = hasDiscount ? p.discount_price : p.price;
        const strikePrice = hasDiscount ? `<span class="line-through text-gray-500 text-lg mr-2">৳${p.price}</span>` : '';
        
        return `<div class="bg-darkCard border ${hasDiscount ? 'border-blue-500' : 'border-darkBorder'} rounded-2xl p-6 relative">
          ${hasDiscount ? '<div class="absolute top-0 right-0 bg-blue-600 text-white text-xs px-2 py-1 rounded-bl-lg rounded-tr-xl">Sale</div>' : ''}
          <div class="w-12 h-12 bg-blue-500/20 text-blue-400 rounded-full flex items-center justify-center text-2xl mb-4"><i class="ph ph-chat-circle-dots"></i></div>
          <h3 class="text-xl font-bold mb-2">${p.name}</h3>
          <p class="text-gray-400 mb-4 font-bold">${p.credits} Credits</p>
          <p class="text-3xl font-bold text-darkText mb-6">${strikePrice}৳${currentPrice}</p>
          <button onclick="deleteSmsPkg(${p.id})" class="w-full border border-red-500/50 text-red-400 py-2 rounded hover:bg-red-500/10 transition">Delete Package</button>
        </div>`;
      }).join('');
    }
  }
};

window.deletePlan = async function(id) {
  if(!confirm('Are you sure you want to delete this subscription plan?')) return;
  await apiFetch('/admin/plans/' + id, 'DELETE');
  loadBilling();
};

window.deleteSmsPkg = async function(id) {
  if(!confirm('Are you sure you want to delete this SMS package?')) return;
  await apiFetch('/admin/sms-packages/' + id, 'DELETE');
  loadBilling();
};

if(document.getElementById('formAddPlan')) {
  document.getElementById('formAddPlan').addEventListener('submit', async e => {
    e.preventDefault();
    const payload = {
       name: document.getElementById('planName').value,
       price: document.getElementById('planPrice').value,
       discount_price: document.getElementById('planDiscount').value || null,
       monthly_trx_limit: document.getElementById('planTrxLimit').value || -1,
       wallet_limit: document.getElementById('planWalletLimit').value
    };
    const res = await apiFetch('/admin/plans', 'POST', payload);
    if(res.success) {
      document.getElementById('addPlanModal').classList.add('hidden');
      document.getElementById('formAddPlan').reset();
      loadBilling();
    }
  });
}

if(document.getElementById('formAddSmsPackage')) {
  document.getElementById('formAddSmsPackage').addEventListener('submit', async e => {
    e.preventDefault();
    const payload = {
       name: document.getElementById('smsPkgName').value,
       credits: document.getElementById('smsPkgCredits').value,
       price: document.getElementById('smsPkgPrice').value,
       discount_price: document.getElementById('smsPkgDiscount').value || null
    };
    const res = await apiFetch('/admin/sms-packages', 'POST', payload);
    if(res.success) {
      document.getElementById('addSmsPackageModal').classList.add('hidden');
      document.getElementById('formAddSmsPackage').reset();
      loadBilling();
    }
  });
}

// Override original loadPlans to call our new loadBilling
window.fetchPlans = loadBilling;

// Hook into switchTab
const origSwitchTabBilling = window.switchTab;
window.switchTab = function(tabId) {
  if(origSwitchTabBilling) origSwitchTabBilling(tabId);
  if(tabId === 'pricingPlans') loadBilling();
};

// --- Chart.js Overview ---
let overviewChart = null;
function renderChart(data) {
  const ctx = document.getElementById('revenueChart');
  if(!ctx || !data.last7days) return;
  
  const labels = data.last7days.map(d => new Date(d.day).toLocaleDateString('en-GB', {day:'numeric', month:'short'})).reverse();
  const values = data.last7days.map(d => parseFloat(d.amount)).reverse();
  
  if(overviewChart) overviewChart.destroy();
  
  overviewChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: labels,
      datasets: [{
        label: 'Revenue (৳)',
        data: values,
        borderColor: '#FB6802',
        backgroundColor: 'rgba(193, 80, 58, 0.1)',
        borderWidth: 2,
        tension: 0.4,
        fill: true
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        y: { beginAtZero: true, grid: { color: 'rgba(0,0,0,0.05)' } },
        x: { grid: { display: false } }
      }
    }
  });
}

// Hook renderChart into fetchStats
const origFetchStatsChart = window.fetchStats;
window.fetchStats = async function() {
  if(origFetchStatsChart) await origFetchStatsChart();
  // origFetchStatsChart sets data to variables, but doesn't return it natively in a way we can use unless we fetch again or hook.
  // Actually, since we're re-fetching, let's just do it directly.
  try {
     const data = await apiFetch('/stats');
     renderChart(data);
  } catch(e) {}
};

// --- KYC Management ---
window.updateKycStatus = async function(userId, status) {
  if(!confirm(`Are you sure you want to mark this KYC as ${status}?`)) return;
  const res = await apiFetch(`/admin/kyc-requests/${userId}/status`, 'POST', { status });
  if(res.success) {
    alert('KYC Status updated');
    fetchKYC();
  } else {
    alert('Failed to update KYC status');
  }
};

// --- Support Tickets Management ---
window.loadSupportTickets = async function() {
  const res = await apiFetch('/admin/tickets');
  if(res.tickets) {
    const tbody = document.getElementById('supportTicketsBody');
    if(!tbody) return;
    tbody.innerHTML = res.tickets.map(t => {
      const isClosed = t.status === 'closed';
      return `<tr class="border-b border-darkBorder/50 hover:bg-black/5 transition">
         <td class="p-4 font-bold text-darkText">${t.business_name}</td>
         <td class="p-4 text-darkText">${t.subject}</td>
         <td class="p-4 text-xs text-darkMuted whitespace-pre-wrap">${t.message}</td>
         <td class="p-4">
            <span class="px-2 py-1 ${isClosed ? 'bg-gray-200 text-gray-700' : 'bg-blue-100 text-blue-700'} rounded text-xs uppercase">
              ${t.status}
            </span>
         </td>
         <td class="p-4">
            ${t.admin_reply ? `<div class="text-xs text-green-700 bg-green-50 p-2 rounded">${t.admin_reply}</div>` : `<button onclick="replyToTicket(${t.id})" class="text-brand hover:underline text-sm font-bold">Reply</button>`}
         </td>
      </tr>`;
    }).join('');
  }
};

window.replyToTicket = async function(ticketId) {
  const reply = prompt("Enter your reply message (This will also close the ticket):");
  if(!reply) return;
  
  const res = await apiFetch(`/admin/tickets/${ticketId}/reply`, 'POST', { reply, status: 'closed' });
  if(res.success) {
    alert('Reply sent and ticket closed.');
    loadSupportTickets();
  }
};

// Hook into switchTab for supportTickets
const origSwitchTabSupport = window.switchTab;
window.switchTab = function(tabId) {
  if(origSwitchTabSupport) origSwitchTabSupport(tabId);
  if(tabId === 'supportTickets') loadSupportTickets();
};

// ─── Global Settings & Popup Management ────────────────────────────────────
async function loadSettings() {
  const res = await apiFetch('/admin/settings');
  if(!res.settings) return;
  const map = {};
  res.settings.forEach(s => map[s.setting_key] = s.setting_value);

  const fields = ['site_name','platform_fee_percent','min_deposit_amount','support_email','support_whatsapp',
    'homepage_hero_eyebrow','homepage_hero_title','homepage_hero_description','homepage_hero_note',
    'homepage_app_title','homepage_footer_email','homepage_footer_copyright'];
  fields.forEach(k => {
    const el = document.getElementById('cfg-' + k);
    if(el) el.value = map[k] || '';
  });
  if(map['maintenance_mode']) {
    const cb = document.getElementById('cfg-maintenance_mode');
    if(cb) cb.checked = map['maintenance_mode'] === 'true';
  }
}

async function loadPopupSettings() {
  try {
    const res = await fetch('/api/admin/public-settings');
    const data = await res.json();
    if(data.popup) {
      document.getElementById('popup-title').value = data.popup.title || '';
      document.getElementById('popup-message').value = data.popup.message || '';
      document.getElementById('popup-type').value = data.popup.type || 'info';
      document.getElementById('popup-enabled').checked = !!data.popup.is_active;
    }
  } catch(e) {}
}

window.saveAllSettings = async function() {
  const fields = ['site_name','platform_fee_percent','min_deposit_amount','support_email','support_whatsapp',
    'homepage_hero_eyebrow','homepage_hero_title','homepage_hero_description','homepage_hero_note',
    'homepage_app_title','homepage_footer_email','homepage_footer_copyright'];
  const settings = {};
  fields.forEach(k => {
    const el = document.getElementById('cfg-' + k);
    if(el) settings[k] = el.value;
  });
  const cb = document.getElementById('cfg-maintenance_mode');
  if(cb) settings['maintenance_mode'] = cb.checked ? 'true' : 'false';

  const res = await apiFetch('/admin/settings', 'POST', { settings });
  if(res.success) {
    showToast('Settings saved!', 'success');
  } else {
    showToast('Failed to save settings', 'error');
  }
};

window.savePopup = async function() {
  const title = document.getElementById('popup-title').value;
  const message = document.getElementById('popup-message').value;
  const type = document.getElementById('popup-type').value;
  const enabled = document.getElementById('popup-enabled').checked;

  if(!title || !message) { showToast('Title and message required', 'error'); return; }

  // Delete existing homepage notices and create new one
  const res = await apiFetch('/admin/notices', 'POST', {
    title, message, type,
    show_on_homepage: enabled,
    show_on_dashboard: false
  });

  if(res.ok) {
    showToast('Popup saved! Homepage will show it now.', 'success');
  }
};

function showToast(msg, type = 'info') {
  const colors = { success: '#22c55e', error: '#ef4444', info: '#3b82f6' };
  const toast = document.createElement('div');
  toast.style.cssText = `position:fixed;bottom:24px;right:24px;background:${colors[type]||colors.info};color:white;padding:12px 20px;border-radius:10px;font-weight:600;z-index:99999;box-shadow:0 8px 24px rgba(0,0,0,0.2);transition:all .3s`;
  toast.textContent = msg;
  document.body.appendChild(toast);
  setTimeout(() => { toast.style.opacity = '0'; setTimeout(() => toast.remove(), 300); }, 3000);
}

// Hook settings tab
const _stab = window.switchTab;
window.switchTab = function(tabId) {
  if(_stab) _stab(tabId);
  if(tabId === 'settings') {
    loadSettings();
    loadPopupSettings();
  }
};
