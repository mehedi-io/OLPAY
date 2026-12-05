(function () {
  const $ = (id) => document.getElementById(id);
  const setTxt = (id, txt) => {
    const el = $(id);
    if (el) el.textContent = (txt !== undefined && txt !== null) ? txt : '';
  };

  let session = null;
  let timerInterval = null;
  let pollInterval = null;
  let tryAgainTimeout = null;

  const THEMES = {
    'bkash': {
      name: 'bKash',
      bangla: 'বিকাশ',
      color: '#E2136E',
      logo: '/bkash.svg',
      border: 'border-pink-500',
      bg: 'bg-pink-50/40',
      hoverBg: 'hover:bg-pink-50',
      text: 'text-pink-600',
      boxBg: 'rgba(253, 242, 248, 0.7)',
      boxBorder: '#fbcfe8'
    },
    'nagad': {
      name: 'Nagad',
      bangla: 'নগদ',
      color: '#F97316',
      logo: '/nagad.svg',
      border: 'border-orange-500',
      bg: 'bg-orange-50/40',
      hoverBg: 'hover:bg-orange-50',
      text: 'text-orange-600',
      boxBg: 'rgba(255, 247, 237, 0.7)',
      boxBorder: '#fed7aa'
    },
    'rocket': {
      name: 'Rocket',
      bangla: 'রকেট',
      color: '#8C3494',
      logo: '/rocket.svg',
      border: 'border-purple-600',
      bg: 'bg-purple-50/40',
      hoverBg: 'hover:bg-purple-50',
      text: 'text-purple-600',
      boxBg: 'rgba(250, 245, 255, 0.7)',
      boxBorder: '#e9d5ff'
    },
    'upay': {
      name: 'Upay',
      bangla: 'উপায়',
      color: '#0284C7',
      logo: '/upay.svg',
      border: 'border-sky-500',
      bg: 'bg-sky-50/40',
      hoverBg: 'hover:bg-sky-50',
      text: 'text-sky-600',
      boxBg: 'rgba(240, 249, 255, 0.7)',
      boxBorder: '#bae6fd'
    },
    'pocket': {
      name: 'Pocket',
      bangla: 'পকেট',
      color: '#0D9488',
      logo: '/pocket.svg',
      border: 'border-teal-500',
      bg: 'bg-teal-50/40',
      hoverBg: 'hover:bg-teal-50',
      text: 'text-teal-600',
      boxBg: 'rgba(240, 253, 250, 0.7)',
      boxBorder: '#99f6e4'
    }
  };

  async function init() {
    const params = new URLSearchParams(location.search);
    let sessionId = params.get("session");

    try {
      // If demo mode is requested without session ID, spin up a demo session
      if (!sessionId && params.get("demo") === "1") {
        const demoRes = await fetch("/api/demo/session", { method: "POST" });
        const demoData = await demoRes.json();
        if (demoData.session_id) {
          sessionId = demoData.session_id;
          history.replaceState(null, "", `?session=${sessionId}&demo=1`);
        }
      }

      if (!sessionId) throw new Error("কোনো পেমেন্ট সেশন আইডি পাওয়া যায়নি।");

      const res = await fetch(`/api/v1/session/${sessionId}/public`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "পেমেন্ট সেশন লোড করতে ব্যর্থ হয়েছে");

      session = data.session;
      
      if (session.status === 'verified') {
        return doSuccessRedirect(session);
      }
      if (session.status !== 'pending') {
        throw new Error("এই সেশনটির মেয়াদ শেষ বা বন্ধ হয়ে গেছে।");
      }

      // Start countdown timer
      startSessionTimer(session.expires_at);

      // If session already has a wallet assigned AND only 1 wallet available, show PGW directly
      // Otherwise show selection gateway so user can choose their preferred wallet
      if (session.wallet_number_id && (!session.available_wallets || session.available_wallets.length <= 1)) {
        showPGW((session.wallet_type || 'bkash').toLowerCase());
      } else {
        showSelectionGateway();
      }
      
    } catch (err) {
      if ($('loadingState')) $('loadingState').classList.add('hidden');
      setTxt('errorMessage', err.message);
      if ($('errorState')) $('errorState').classList.remove('hidden');
    }
  }

  function startSessionTimer(expiresAt) {
    if (!expiresAt) return;
    const target = new Date(expiresAt).getTime();

    function update() {
      const now = Date.now();
      const diff = Math.max(0, Math.floor((target - now) / 1000));
      const mins = Math.floor(diff / 60);
      const secs = diff % 60;
      const str = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
      
      setTxt('sessionTimerBadge', str);

      if (diff <= 0) {
        clearInterval(timerInterval);
        alert("পেমেন্ট সেশনের সময় শেষ হয়ে গেছে। অনুগ্রহ করে আবার চেষ্টা করুন।");
        location.reload();
      }
    }

    update();
    timerInterval = setInterval(update, 1000);
  }

  function showSelectionGateway() {
    if ($('loadingState')) $('loadingState').classList.add('hidden');
    if ($('pgwContainer')) $('pgwContainer').classList.add('hidden');
    
    setTxt('selBusinessName', session.business_name || 'Merchant');
    setTxt('selAmount', session.amount);
    setTxt('selProductName', session.product_name || 'অর্ডার');
    document.querySelectorAll('.subAmt').forEach(el => el.textContent = session.amount);
    
    const grid = $('mfsGrid');
    if (grid) {
      grid.innerHTML = '';
      
      const list = (session.available_wallets && session.available_wallets.length > 0)
        ? session.available_wallets
        : [
            { id: null, wallet_type: 'bKash' },
            { id: null, wallet_type: 'Nagad' },
            { id: null, wallet_type: 'Rocket' },
            { id: null, wallet_type: 'Upay' },
            { id: null, wallet_type: 'Pocket' }
          ];

      list.forEach(w => {
        const typeKey = (w.wallet_type || 'bkash').toLowerCase();
        const t = THEMES[typeKey] || THEMES['bkash'];
        
        const card = document.createElement('div');
        card.className = `border-2 ${t.border} rounded-2xl p-4 sm:p-5 flex flex-col items-center justify-center ${t.bg} ${t.hoverBg} hover:shadow-lg cursor-pointer transition transform hover:-translate-y-1 group`;
        card.innerHTML = `
          <img src="${t.logo}" class="h-12 sm:h-14 w-auto object-contain mb-3 group-hover:scale-105 transition" alt="${t.name}">
          <span class="text-sm font-bold text-slate-800">${t.name} (${t.bangla})</span>
          <span class="text-xs ${t.text} font-semibold mt-1">ট্যাপ করে পেমেন্ট করুন →</span>
        `;
        card.onclick = () => selectWallet(w.id, w.wallet_type);
        grid.appendChild(card);
      });
    }
    
    if ($('selectionState')) $('selectionState').classList.remove('hidden');
  }

  async function selectWallet(walletId, type) {
    try {
      if ($('selectionState')) $('selectionState').classList.add('opacity-50', 'pointer-events-none');
      
      if (walletId) {
        const res = await fetch(`/api/v1/session/${session.id}/wallet`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ wallet_id: walletId })
        });
        if (!res.ok) throw new Error("ওয়ালেট নির্বাচন করতে সমস্যা হয়েছে");
        
        // Refresh session to load newly selected wallet number & QR code
        const refRes = await fetch(`/api/v1/session/${session.id}/public`);
        const refData = await refRes.json();
        if (refData.session) session = refData.session;
      }
      
      session.wallet_type = type;
      if ($('selectionState')) {
        $('selectionState').classList.add('hidden');
        $('selectionState').classList.remove('opacity-50', 'pointer-events-none');
      }
      
      showPGW((type || 'bkash').toLowerCase());
    } catch (err) {
      alert(err.message);
      if ($('selectionState')) $('selectionState').classList.remove('opacity-50', 'pointer-events-none');
    }
  }

  function showPGW(type) {
    type = (type || 'bkash').toLowerCase();
    const theme = THEMES[type] || THEMES['bkash'];

    if ($('loadingState')) $('loadingState').classList.add('hidden');
    if ($('selectionState')) $('selectionState').classList.add('hidden');
    if ($('pgwContainer')) $('pgwContainer').classList.remove('hidden');
    
    document.querySelectorAll('.pgwAmt').forEach(el => el.textContent = session.amount);
    
    // Header branding
    if ($('pgwHeaderBg')) $('pgwHeaderBg').style.backgroundColor = theme.color;
    if ($('pgwLogo')) $('pgwLogo').src = theme.logo;
    setTxt('pgwWalletTitle', `${theme.name} Payment`);
    setTxt('pgwBusinessName', session.business_name || 'Merchant');
    setTxt('pgwAccountTypeBadge', session.account_type || 'Personal');

    // Dynamic Bangla & English labels
    setTxt('pgwScanWalletName', theme.bangla);
    setTxt('pgwWalletNameLabel1', theme.bangla);
    setTxt('pgwWalletNameLabel2', theme.bangla);
    if ($('scanIcon')) $('scanIcon').style.color = theme.color;

    // Themed boxes and buttons
    if ($('pgwQuickNumberBox')) {
      $('pgwQuickNumberBox').style.backgroundColor = theme.boxBg;
      $('pgwQuickNumberBox').style.borderColor = theme.boxBorder;
    }
    if ($('pgwQuickNumberLabel')) $('pgwQuickNumberLabel').style.color = theme.color;
    if ($('pgwCopyBtn1')) $('pgwCopyBtn1').style.backgroundColor = theme.color;

    if ($('pgwNumberBox')) {
      $('pgwNumberBox').style.backgroundColor = theme.boxBg;
      $('pgwNumberBox').style.borderColor = theme.boxBorder;
    }
    if ($('pgwCopyBtn2')) $('pgwCopyBtn2').style.backgroundColor = theme.color;

    const senderLabel = $('pgwSenderLabel');
    if (senderLabel) {
      senderLabel.textContent = `যে ${theme.bangla} নাম্বার থেকে টাকা পাঠিয়েছেন (Sender Number):`;
    }

    // Numbers & Names
    const targetNumber = session.number || '01312304166';
    setTxt('pgwTargetNumber', targetNumber);
    setTxt('pgwTargetNumberLarge', targetNumber);

    // Corner accent color on QR frame
    const qrCorners = document.querySelectorAll('.qr-corner');
    qrCorners.forEach(c => c.style.color = theme.color);

    // QR Image: use backend qr_data_url or fallback endpoint
    const qrImg = $('pgwQrImage');
    if (qrImg) {
      if (session.qr_data_url) {
        qrImg.src = session.qr_data_url;
      } else {
        qrImg.src = `/api/v1/session/${session.id}/qr?t=` + Date.now();
      }
    }

    // Default to QR mode
    switchPgwMode('qr');
  }

  window.switchPgwMode = function(mode) {
    if (mode === 'qr') {
      if ($('tabQrBtn')) $('tabQrBtn').classList.add('active');
      if ($('tabNumberBtn')) $('tabNumberBtn').classList.remove('active');
      if ($('pgwQrView')) $('pgwQrView').classList.remove('hidden');
      if ($('pgwNumberView')) $('pgwNumberView').classList.add('hidden');
    } else {
      if ($('tabNumberBtn')) $('tabNumberBtn').classList.add('active');
      if ($('tabQrBtn')) $('tabQrBtn').classList.remove('active');
      if ($('pgwNumberView')) $('pgwNumberView').classList.remove('hidden');
      if ($('pgwQrView')) $('pgwQrView').classList.add('hidden');
    }
  };

  window.copyTargetNumber = function() {
    const num = session && session.number ? session.number : ($('pgwTargetNumber') ? $('pgwTargetNumber').textContent : '');
    if (!num) return;

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(num).then(showCopyToast).catch(() => fallbackCopy(num));
    } else {
      fallbackCopy(num);
    }
  };

  function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    showCopyToast();
  }

  function showCopyToast() {
    const toast = $('copyToast');
    if (!toast) return;
    toast.classList.remove('opacity-0', 'pointer-events-none', '-translate-y-2');
    toast.classList.add('opacity-100', 'translate-y-0');
    
    setTimeout(() => {
      toast.classList.add('opacity-0', 'pointer-events-none', '-translate-y-2');
      toast.classList.remove('opacity-100', 'translate-y-0');
    }, 2200);
  }

  window.backToSelection = function() {
    if ($('pgwContainer')) $('pgwContainer').classList.add('hidden');
    showSelectionGateway();
  };

  window.submitPgwPayment = async function() {
    const input = $('senderNumberInput');
    const number = input ? input.value.trim() : '';

    const currentTheme = THEMES[(session && session.wallet_type ? session.wallet_type : 'bkash').toLowerCase()] || THEMES['bkash'];

    if (!number || number.length < 11) {
      alert(`অনুগ্রহ করে সঠিক ১১ ডিজিটের প্রেরক ${currentTheme.bangla} নাম্বার দিন (যেমন: 017XXXXXXXX)`);
      if (input) input.focus();
      return;
    }

    const btn = $('btnPgwConfirm');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="ph ph-spinner-gap animate-spin text-lg"></i> <span>প্রসেসিং...</span>';
    }

    try {
      const res = await fetch(`/api/v1/session/${session.id}/pgw-pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customer_number: number })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "পেমেন্ট রেকর্ড করতে ব্যর্থ হয়েছে");

      if ($('pgwContainer')) $('pgwContainer').classList.add('hidden');
      if ($('verifyingState')) {
        $('verifyingState').classList.remove('hidden');
        $('verifyingState').classList.add('flex');
      }

      startPolling();
    } catch (err) {
      alert("Error: " + err.message);
      if (btn) {
        btn.disabled = false;
        btn.innerHTML = '<span>পেমেন্ট কনফার্ম করুন</span> <i class="ph ph-arrow-right font-bold"></i>';
      }
    }
  };

  window.resetToPGW = function() {
    if (tryAgainTimeout) clearTimeout(tryAgainTimeout);
    if ($('btnTryAgain')) $('btnTryAgain').classList.add('hidden');
    
    const p = $('verifyLoadingView') ? $('verifyLoadingView').querySelector('p') : null;
    if (p) p.innerHTML = '<span class="text-blue-600 font-bold">পুনরায় চেক করা হচ্ছে...</span> দয়া করে অপেক্ষা করুন।';
    
    tryAgainTimeout = setTimeout(() => {
      if ($('btnTryAgain')) $('btnTryAgain').classList.remove('hidden');
      if (p) p.innerHTML = 'আমরা এখনো SMS পাইনি। কিছুক্ষণের মধ্যে স্বয়ংক্রিয়ভাবে ভেরিফাই হবে।';
    }, 10000);
  };

  function startPolling() {
    if ($('verifyLoadingView')) $('verifyLoadingView').classList.remove('hidden');
    if ($('verifySuccessView')) $('verifySuccessView').classList.add('hidden');
    if ($('btnTryAgain')) $('btnTryAgain').classList.add('hidden');

    tryAgainTimeout = setTimeout(() => {
      if ($('btnTryAgain')) $('btnTryAgain').classList.remove('hidden');
    }, 10000);

    pollInterval = setInterval(async () => {
      try {
        const res = await fetch(`/api/v1/session/${session.id}/public`);
        const data = await res.json();
        if (data.session && data.session.status === 'verified') {
          clearInterval(pollInterval);
          if (tryAgainTimeout) clearTimeout(tryAgainTimeout);
          doSuccessRedirect(data.session);
        }
      } catch (e) {}
    }, 2500);
  }

  function doSuccessRedirect(s) {
    if ($('verifyLoadingView')) $('verifyLoadingView').classList.add('hidden');
    if ($('verifySuccessView')) $('verifySuccessView').classList.remove('hidden');
    
    setTimeout(() => {
      if (s.redirect_url) {
        try {
          const url = new URL(s.redirect_url);
          url.searchParams.append("status", "VALID");
          if (s.val_id) url.searchParams.append("val_id", s.val_id);
          window.location.href = url.toString();
        } catch (e) {
          window.location.href = s.redirect_url + (s.redirect_url.includes('?') ? '&' : '?') + "status=VALID&val_id=" + (s.val_id || "");
        }
      } else {
        if ($('verifyingState')) {
          $('verifyingState').innerHTML = `
            <div class="p-8 text-center">
              <div class="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4 text-3xl">
                <i class="ph ph-check-circle"></i>
              </div>
              <h2 class="text-2xl font-black text-emerald-600 mb-2">পেমেন্ট সফল হয়েছে!</h2>
              <p class="text-slate-500 text-sm">আপনার ট্রানজেকশন আইডি: <strong class="text-slate-800 font-num">${s.trx_id || 'N/A'}</strong></p>
            </div>
          `;
        }
      }
    }, 2000);
  }

  init();
})();
