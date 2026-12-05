(() => {
  const token = localStorage.getItem('olpay_token');
  const statusPanel = document.getElementById('kycStatus');
  const progressPanel = document.getElementById('kycProgress');
  const formLayout = document.getElementById('kycFormLayout');
  const form = document.getElementById('kycForm');
  const errorBox = document.getElementById('kycError');
  const submitButton = document.getElementById('kycSubmit');
  const navToggle = document.getElementById('kycNavToggle');
  const sidebar = document.getElementById('mainSidebar');
  const navBackdrop = document.getElementById('kycNavBackdrop');
  const images = { nidFront: null, nidBack: null, passportImage: null, tradeLicense: null };
  let documentType = 'NID Card';

  function setNavigationOpen(open) {
    sidebar.classList.toggle('open', open);
    navBackdrop.classList.toggle('open', open);
    navToggle.setAttribute('aria-expanded', String(open));
    navToggle.setAttribute('aria-label', open ? 'Close dashboard navigation' : 'Open dashboard navigation');
  }

  navToggle.addEventListener('click', () => setNavigationOpen(navToggle.getAttribute('aria-expanded') !== 'true'));
  navBackdrop.addEventListener('click', () => setNavigationOpen(false));
  sidebar.querySelectorAll('a').forEach(link => link.addEventListener('click', () => setNavigationOpen(false)));
  document.getElementById('logoutBtn').addEventListener('click', () => {
    localStorage.removeItem('olpay_token');
    window.location.href = '/auth.html';
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') setNavigationOpen(false);
  });

  if (!token) {
    window.location.replace('/auth.html');
    return;
  }

  function showError(message) {
    errorBox.textContent = message;
    errorBox.classList.remove('hidden');
    errorBox.focus?.();
  }

  function setStatus(status, title, description, icon) {
    statusPanel.dataset.status = status;
    statusPanel.innerHTML = `<span class="kyc-status-icon"><i class="ph ${icon}"></i></span><div><strong>${title}</strong><p>${description}</p></div>`;
  }

  function setProgress(status, rejectionReason = '') {
    const steps = [...progressPanel.querySelectorAll('[data-step]')];
    steps.forEach(step => step.classList.remove('active', 'complete', 'rejected'));
    const reasonPanel = document.getElementById('kycRejectionReason');
    const resultTitle = document.getElementById('kycResultTitle');
    const resultDescription = document.getElementById('kycResultDescription');
    reasonPanel.replaceChildren();
    reasonPanel.classList.add('hidden');

    if (status === 'unverified') {
      steps[0].querySelector('strong').textContent = 'Submit your documents';
      steps[0].querySelector('p').textContent = 'Start the KYC verification process by uploading your identity document.';
      steps[0].classList.add('active');
      resultTitle.textContent = 'Verification result';
      resultDescription.textContent = 'Submit your documents to start verification.';
    } else {
      steps[0].querySelector('strong').textContent = 'Documents submitted by you';
      steps[0].querySelector('p').textContent = 'Your identity documents have been received.';
      steps[0].classList.add('complete');
      steps[1].classList.add('complete');
      if (status === 'pending') {
        steps[1].classList.remove('complete');
        steps[1].classList.add('active');
        resultTitle.textContent = 'Verification result';
        resultDescription.textContent = 'The Admin will update your status after reviewing your documents.';
      } else if (status === 'verified') {
        steps[2].classList.add('complete');
        resultTitle.textContent = 'KYC verified';
        resultDescription.textContent = 'Your KYC is complete. You can now use the merchant dashboard.';
      } else {
        steps[2].classList.add('rejected');
        resultTitle.textContent = 'KYC rejected';
        resultDescription.textContent = 'Please review the Admin’s reason and submit your documents again.';
        const label = document.createElement('strong');
        label.textContent = 'Rejection reason';
        const reason = document.createElement('span');
        reason.textContent = rejectionReason || 'The Admin did not provide a reason. Please contact support.';
        reasonPanel.append(label, reason);
        reasonPanel.classList.remove('hidden');
      }
    }

    progressPanel.classList.remove('hidden');
  }

  async function loadStatus() {
    try {
      const response = await fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } });
      const data = await response.json();
      if (response.status === 401) {
        localStorage.removeItem('olpay_token');
        window.location.replace('/auth.html');
        return;
      }
      if (!response.ok) throw new Error(data.message || 'Could not load verification status.');
      const status = data.user?.kyc_status || 'unverified';
      const merchantName = data.user?.business_name || 'Merchant';
      document.getElementById('businessLabelSidebar').textContent = merchantName;
      document.getElementById('avatarImg').src = `https://ui-avatars.com/api/?name=${encodeURIComponent(merchantName)}&background=023d9a&color=fff&bold=true`;
      setProgress(status, data.user?.kyc_rejection_reason || '');
      if (status === 'pending') {
        statusPanel.classList.remove('hidden');
        setStatus('pending', 'Your KYC is under review by the Admin', 'Your documents were submitted by you and are waiting for Admin review.', 'ph-hourglass');
        formLayout.classList.add('hidden');
      } else if (status === 'verified') {
        statusPanel.classList.remove('hidden');
        setStatus('verified', 'Your KYC is complete', 'Your account is verified and dashboard features are now available.', 'ph-check-circle');
        formLayout.classList.add('hidden');
      } else {
        if (status === 'rejected') {
          statusPanel.classList.remove('hidden');
          setStatus('rejected', 'Your KYC was rejected', 'Read the Admin’s rejection reason below, then submit corrected documents for another review.', 'ph-warning-circle');
        } else {
          statusPanel.classList.add('hidden');
        }
        formLayout.classList.remove('hidden');
      }
    } catch (error) {
      setStatus('rejected', 'Could not load verification status', error.message || 'Please refresh and try again.', 'ph-warning-circle');
    }
  }

  function updateDocumentType(value) {
    documentType = value;
    document.querySelectorAll('[data-document-option]').forEach(option => {
      const selected = option.querySelector('input').value === value;
      option.classList.toggle('selected', selected);
    });
    document.getElementById('nidUploads').classList.toggle('hidden', value !== 'NID Card');
    document.getElementById('passportUpload').classList.toggle('hidden', value !== 'Passport');
  }

  function compressImage(file) {
    return new Promise((resolve, reject) => {
      const objectUrl = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => {
        URL.revokeObjectURL(objectUrl);
        const maxDimension = 2000;
        const scale = Math.min(1, maxDimension / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      image.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('Could not read this image. Please select another file.'));
      };
      image.src = objectUrl;
    });
  }

  document.querySelectorAll('[data-document-option] input').forEach(input => {
    input.addEventListener('change', () => updateDocumentType(input.value));
  });

  for (const id of Object.keys(images)) {
    const input = document.getElementById(id);
    input.addEventListener('change', async () => {
      errorBox.classList.add('hidden');
      const file = input.files?.[0];
      if (!file) return;
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        showError('Please choose a JPG, PNG, or WebP image.');
        input.value = '';
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        showError('Each image must be smaller than 10 MB.');
        input.value = '';
        return;
      }
      try {
        images[id] = await compressImage(file);
        const field = input.closest('.kyc-upload-field');
        const preview = field.querySelector('.kyc-preview');
        preview.querySelector('img').src = images[id];
        preview.classList.remove('hidden');
        field.querySelector('.kyc-remove').classList.remove('hidden');
      } catch (error) {
        showError(error.message);
        input.value = '';
      }
    });
  }

  document.querySelectorAll('[data-remove]').forEach(button => {
    button.addEventListener('click', () => {
      const id = button.dataset.remove;
      images[id] = null;
      const field = button.closest('.kyc-upload-field');
      field.querySelector('input').value = '';
      field.querySelector('.kyc-preview').classList.add('hidden');
      field.querySelector('.kyc-preview img').removeAttribute('src');
      button.classList.add('hidden');
    });
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    errorBox.classList.add('hidden');
    if (documentType === 'NID Card' && (!images.nidFront || !images.nidBack)) {
      showError('Upload both the front and back of your NID. Trade licence is optional.');
      return;
    }
    if (documentType === 'Passport' && !images.passportImage) {
      showError('Upload the photo information page of your passport. Trade licence is optional.');
      return;
    }

    submitButton.disabled = true;
    submitButton.innerHTML = '<i class="ph ph-spinner-gap"></i><span>Submitting securely…</span>';
    try {
      const payload = {
        document_type: documentType,
        front_image: documentType === 'NID Card' ? images.nidFront : null,
        back_image: documentType === 'NID Card' ? images.nidBack : null,
        single_image: documentType === 'Passport' ? images.passportImage : null,
        trade_license_image: images.tradeLicense
      };
      const response = await fetch('/api/dashboard/kyc', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const result = await response.json();
      if (response.status === 401) {
        localStorage.removeItem('olpay_token');
        window.location.replace('/auth.html');
        return;
      }
      if (!response.ok) throw new Error(result.message || 'KYC submission failed. Please try again.');
      setStatus('pending', 'Your documents are under review', result.message || 'Your documents have been submitted successfully.', 'ph-hourglass');
      setProgress('pending');
      formLayout.classList.add('hidden');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (error) {
      showError(error.message || 'Could not submit your documents. Please check your connection and try again.');
      submitButton.disabled = false;
      submitButton.innerHTML = '<span>Submit for verification</span><i class="ph ph-arrow-right"></i>';
    }
  });

  loadStatus();
  window.setInterval(loadStatus, 30000);
})();
