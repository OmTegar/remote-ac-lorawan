async function requestApi(url, options = {}) {
  const csrfToken = document.querySelector('meta[name="csrf-token"]')?.content;
  const startedAt = performance.now();
  const logTiming = (status) => {
    if (document.querySelector('meta[name="performance-logging"]')?.content !== 'true') return;
    console.info(JSON.stringify({
      type: 'performance.client_request',
      method: options.method || 'GET',
      route: new URL(url, window.location.href).pathname,
      status,
      durationMs: Number((performance.now() - startedAt).toFixed(2)),
      responseBytes: response?.headers.get('content-length') || null,
      serverTiming: response?.headers.get('server-timing') || null
    }));
  };
  let response;
  try {
    response = await fetch(url, {
      credentials: 'same-origin',
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
        ...options.headers
      }
    });
  } catch {
    logTiming('network_error');
    throw new Error('Koneksi ke server bermasalah. Periksa jaringan lalu coba lagi.');
  }
  logTiming(response.status);
  if (response.status === 204) return null;
  if (response.status === 401) {
    window.location.assign('/login?notice=session-expired');
    throw new Error('Sesi berakhir. Silakan masuk kembali.');
  }
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('Respons server tidak valid. Silakan coba lagi.');
  }
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error('Respons server tidak dapat dibaca. Silakan coba lagi.');
  }
  if (!response.ok) {
    const statusMessages = {
      400: 'Data yang dikirim belum valid.',
      403: 'Anda tidak memiliki izin untuk melakukan tindakan ini.',
      404: 'Data yang diminta tidak ditemukan.',
      422: 'Data tidak dapat diproses.',
      500: 'Terjadi gangguan pada server. Silakan coba lagi.'
    };
    throw new Error(data.error || statusMessages[response.status] || `Permintaan gagal (${response.status}).`);
  }
  return data;
}

function showToast(message, isError = false) {
  const toast = document.querySelector('[data-toast]');
  if (!toast) return;
  const content = toast.querySelector('[data-toast-message]');
  if (content) content.textContent = message;
  else toast.textContent = message;
  toast.classList.toggle('is-error', isError);
  toast.setAttribute('role', isError ? 'alert' : 'status');
  toast.classList.add('is-visible');
  window.clearTimeout(showToast.timeout);
  showToast.timeout = window.setTimeout(() => toast.classList.remove('is-visible'), 4200);
}

document.querySelector('[data-toast-close]')?.addEventListener('click', () => {
  const toast = document.querySelector('[data-toast]');
  toast?.classList.remove('is-visible');
  window.clearTimeout(showToast.timeout);
});

const sidebar = document.querySelector('[data-sidebar]');
const sidebarOpen = document.querySelector('[data-sidebar-open]');
const sidebarOverlay = document.querySelector('[data-sidebar-overlay]');
const mainContent = document.querySelector('.main-content');
const profileMenu = document.querySelector('[data-profile-menu]');
const profileToggle = document.querySelector('[data-profile-toggle]');
const profileDropdown = document.querySelector('[data-profile-dropdown]');
const logoutDialog = document.querySelector('[data-logout-dialog]');

function closeSidebar() {
  if (!sidebar || !sidebarOpen) return;
  sidebar.classList.remove('is-open');
  closeProfileDropdown();
  sidebarOpen.setAttribute('aria-expanded', 'false');
  sidebarOverlay.hidden = true;
  document.body.classList.remove('drawer-open');
  if (mainContent) mainContent.inert = false;
  sidebarOpen.focus();
}

function closeProfileDropdown() {
  if (!profileDropdown || !profileToggle) return;
  profileDropdown.hidden = true;
  profileToggle.setAttribute('aria-expanded', 'false');
}

sidebarOpen?.addEventListener('click', () => {
  sidebar.classList.add('is-open');
  sidebarOpen.setAttribute('aria-expanded', 'true');
  sidebarOverlay.hidden = false;
  document.body.classList.add('drawer-open');
  if (mainContent) mainContent.inert = true;
  sidebar.querySelector('[data-sidebar-close]')?.focus();
});
document.querySelector('[data-sidebar-close]')?.addEventListener('click', closeSidebar);
sidebarOverlay?.addEventListener('click', closeSidebar);
sidebar?.querySelectorAll('.nav-item').forEach((link) => link.addEventListener('click', closeSidebar));

profileToggle?.addEventListener('click', () => {
  const isExpanded = profileToggle.getAttribute('aria-expanded') === 'true';
  profileToggle.setAttribute('aria-expanded', String(!isExpanded));
  profileDropdown.hidden = isExpanded;
});

document.addEventListener('click', (event) => {
  if (profileMenu && !profileMenu.contains(event.target)) closeProfileDropdown();
  if (event.target.closest('[data-logout-open]')) {
    closeProfileDropdown();
    logoutDialog?.showModal();
  }
});

document.querySelector('[data-logout-cancel]')?.addEventListener('click', () => logoutDialog?.close());
document.querySelector('[data-logout-confirm]')?.addEventListener('click', async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    await requestApi('/api/auth/logout', { method: 'POST' });
    window.location.assign('/login');
  } catch (error) {
    button.disabled = false;
    showToast(`Tidak dapat keluar: ${error.message}`, true);
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    closeSidebar();
    closeProfileDropdown();
  }
});

document.querySelectorAll('[data-notice]').forEach((notice) => {
  const params = new URLSearchParams(window.location.search);
  const messages = {
    'admin-required': 'Halaman tersebut hanya tersedia untuk administrator.',
    'control-saved': 'Perubahan tersimpan di aplikasi. Kondisi fisik perangkat belum dikonfirmasi.',
    'remote-updated': 'Remote aktif berhasil diperbarui.',
    'remote-added': 'Remote berhasil ditambahkan.',
    'room-created': 'Ruangan berhasil ditambahkan.',
    'profile-updated': 'Informasi profil berhasil diperbarui.',
    'type-created': 'Tipe perangkat berhasil ditambahkan.',
    'control-failed': 'Perubahan tidak tersimpan. Periksa input dan coba lagi.',
    'room-failed': 'Ruangan tidak berhasil disimpan. Periksa data dan coba lagi.',
    'type-failed': 'Tipe perangkat tidak berhasil disimpan. Periksa data dan coba lagi.',
    'session-expired': 'Sesi Anda berakhir. Silakan masuk kembali.'
  };
  if (messages[params.get('notice')]) {
    notice.textContent = messages[params.get('notice')];
    notice.hidden = false;
    notice.classList.toggle('is-error', params.get('notice').endsWith('failed') || params.get('notice') === 'session-expired');
    window.history.replaceState({}, '', window.location.pathname);
  }
});
