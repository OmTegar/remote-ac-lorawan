const state = { user: null, rooms: [], deviceTypes: [], selectedRoomId: null, toastTimer: null };
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

async function api(url, options = {}) {
  const response = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...options.headers }
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Permintaan gagal (${response.status}).`);
  return data;
}

function toast(message, error = false) {
  const element = $('#toast');
  element.textContent = message;
  element.classList.toggle('is-error', error);
  element.classList.add('is-visible');
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => element.classList.remove('is-visible'), 2800);
}

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

function formatDate(value) {
  if (!value) return 'Belum ada data';
  return new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
}

function telemetryLabel(value) {
  if (!value) return 'Belum ada telemetri';
  const age = Math.max(0, Date.now() - new Date(value).getTime());
  if (age < 60_000) return 'Baru saja';
  if (age < 3_600_000) return `${Math.floor(age / 60_000)} mnt lalu`;
  if (age < 86_400_000) return `${Math.floor(age / 3_600_000)} jam lalu`;
  return `${Math.floor(age / 86_400_000)} hari lalu`;
}

function setConnection(connected) {
  $('#connection-label').textContent = connected ? 'Database tersambung' : 'Database terputus';
  $('.connection-light').classList.toggle('connected', connected);
  $('.connection-light').classList.toggle('disconnected', !connected);
}

async function checkConnection() {
  try { await api('/api/health'); setConnection(true); }
  catch { setConnection(false); }
}

async function loadDashboard() {
  const data = await api('/api/rooms');
  state.rooms = data.rooms;
  renderDashboard();
  $('#updated-label').textContent = `Diperbarui ${new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' }).format(new Date())}`;
  await checkConnection();
}

function renderDashboard() {
  const query = $('#room-search').value.trim().toLocaleLowerCase('id');
  const rooms = state.rooms.filter((room) => `${room.name} ${room.code} ${room.floor_or_location || ''}`.toLocaleLowerCase('id').includes(query));
  const temps = state.rooms.map((room) => Number(room.room_temp)).filter(Number.isFinite);
  const activeProjectors = state.rooms.filter((room) => room.projector_status === 'ON' || room.projector_status === 'WARMING_UP').length;
  const deviceCount = state.rooms.reduce((total, room) => total + (room.remotes?.length || 0), 0);
  $('#metric-rooms').textContent = state.rooms.length;
  $('#metric-temp').textContent = temps.length ? (temps.reduce((sum, temp) => sum + temp, 0) / temps.length).toFixed(1) : '—';
  $('#metric-projectors').textContent = activeProjectors;
  $('#metric-devices').textContent = deviceCount;
  $('#room-count').textContent = `${rooms.length} RUANGAN`;
  $('#room-list').innerHTML = rooms.map(renderRoomRow).join('');
  $('#empty-state').hidden = rooms.length > 0;
}

function renderRoomRow(room) {
  const roomTemp = Number(room.room_temp);
  const acTemp = Number(room.ac_temp);
  const roomWidth = Number.isFinite(roomTemp) ? Math.min(100, Math.max(0, ((roomTemp - 16) / 16) * 100)) : 0;
  const acWidth = Number.isFinite(acTemp) ? Math.min(100, Math.max(0, ((acTemp - 16) / 16) * 100)) : 0;
  const status = room.projector_status || 'OFF';
  const statusClass = status === 'ON' || status === 'WARMING_UP' ? 'on' : status === 'STANDBY' ? 'standby' : '';
  return `<article class="room-row" data-room-id="${room.id}" tabindex="0" role="button" aria-label="Buka detail ${escapeHtml(room.name)}">
    <div class="room-name"><span class="room-icon">⌂</span><span><strong>${escapeHtml(room.name)}</strong><small>${escapeHtml(room.code)} · ${escapeHtml(room.floor_or_location || 'Lokasi belum diatur')}</small></span></div>
    <div class="bar-block" aria-label="Suhu ruangan ${Number.isFinite(roomTemp) ? roomTemp.toFixed(1) : 'tidak tersedia'} derajat, setpoint ${Number.isFinite(acTemp) ? acTemp.toFixed(1) : 'tidak tersedia'} derajat">
      <div class="bar-line"><span>ROOM</span><div class="bar-track"><div class="bar-fill room-fill" style="width:${roomWidth}%"></div></div><span class="bar-value">${Number.isFinite(roomTemp) ? roomTemp.toFixed(1) : '—'}°</span></div>
      <div class="bar-line"><span>AC SET</span><div class="bar-track"><div class="bar-fill ac-fill" style="width:${acWidth}%"></div></div><span class="bar-value">${Number.isFinite(acTemp) ? acTemp.toFixed(1) : '—'}°</span></div>
    </div>
    <div class="projector-state"><i class="state-indicator ${statusClass}"></i>${escapeHtml(status.replaceAll('_', ' '))}</div>
    <div class="telemetry-age">${escapeHtml(telemetryLabel(room.last_telemetry_at))}</div><span class="row-open">↗</span>
  </article>`;
}

function showLogin() {
  $('#login-view').hidden = false;
  $('#app-view').hidden = true;
}

function showApp() {
  $('#login-view').hidden = true;
  $('#app-view').hidden = false;
  $('#user-name').textContent = state.user.name;
  $('#user-role').textContent = state.user.usertype.toUpperCase();
  $('#user-initial').textContent = (state.user.name || 'R').trim().charAt(0).toUpperCase();
  $('#add-room-button').hidden = state.user.usertype !== 'admin';
  $('#manage-types-button').hidden = state.user.usertype !== 'admin';
}

async function initialize() {
  try {
    const { user } = await api('/api/auth/me');
    if (!user) return showLogin();
    state.user = user;
    showApp();
    await Promise.all([loadDashboard(), loadDeviceTypes()]);
  } catch (error) {
    showLogin();
  }
}

async function loadDeviceTypes() {
  try {
    const { deviceTypes } = await api('/api/device-types');
    state.deviceTypes = deviceTypes;
  } catch (error) { toast(error.message, true); }
}

async function openRoom(roomId) {
  state.selectedRoomId = Number(roomId);
  try {
    const { room } = await api(`/api/rooms/${roomId}`);
    renderRoomDetail(room);
    $('#room-dialog').hidden = false;
    document.body.style.overflow = 'hidden';
  } catch (error) { toast(error.message, true); }
}

function activeRemote(room, category) {
  return room.remotes.find((remote) => remote.remote_category === category && remote.is_active);
}

function remoteTypeOptions(category, selectedTypeId) {
  const types = state.deviceTypes.filter((type) => type.category === category);
  const prompt = `<option value="">${selectedTypeId ? 'Pilih model remote' : 'Pilih model untuk ruangan ini'}</option>`;
  return `${prompt}${types.map((type) => {
    const typeLabel = [type.brand_model, type.type_name].filter(Boolean).join(' · ');
    const selected = String(type.id) === String(selectedTypeId);
    return `<option value="${type.id}" ${selected ? 'selected' : ''}>${escapeHtml(typeLabel)}${selected ? ' · sedang digunakan' : ''}</option>`;
  }).join('')}`;
}

function renderRoomDetail(room) {
  const ac = activeRemote(room, 'AC');
  const projector = activeRemote(room, 'PROJECTOR');
  const acState = ac?.state || { power: false, temp: Number(room.ac_temp) || 22, mode: 'COOL', fan: 'AUTO', swing: false, eco: false, timer: null };
  const projectorState = projector?.state || { power: false };
  const status = room.projector_status || 'OFF';
  const history = room.logs.length ? room.logs.map((log) => `<div class="history-item"><span><strong>${escapeHtml(log.action.replaceAll('_', ' '))}</strong> | ${escapeHtml(log.remote_label || room.name)} | ${escapeHtml(log.user_name || 'Sistem')}</span><time>${escapeHtml(formatDate(log.created_at))}</time></div>`).join('') : '<div class="history-item">Belum ada aktivitas kontrol.</div>';
  const telemetry = [...room.telemetry].reverse();
  const values = telemetry.map((item) => Number(item.room_temp)).filter(Number.isFinite);
  const min = Math.min(16, ...values);
  const max = Math.max(32, ...values);
  const bars = telemetry.map((item) => {
    const value = Number(item.room_temp);
    const height = Number.isFinite(value) ? Math.max(12, Math.min(100, ((value - min) / (max - min || 1)) * 100)) : 12;
    return `<i class="spark-bar" title="${value.toFixed(1)} C - ${escapeHtml(formatDate(item.recorded_at))}" style="height:${height}%"></i>`;
  }).join('');
  const connected = room.last_telemetry_at && Date.now() - new Date(room.last_telemetry_at).getTime() < 15 * 60 * 1000;
  $('#room-detail-content').innerHTML = `
    <header class="detail-head"><p class="eyebrow">RUANGAN / ${escapeHtml(room.code)}</p><div class="detail-title-line"><div><h2 id="detail-title">${escapeHtml(room.name)}</h2><div class="detail-location">${escapeHtml(room.floor_or_location || 'Lokasi belum diatur')}</div></div><span class="detail-status"><i class="state-indicator ${connected ? 'on' : ''}"></i>${connected ? 'SENSOR TERHUBUNG' : 'DATA TERAKHIR'}</span></div>
      <div class="detail-metrics"><div class="detail-metric"><label>SUHU RUANG</label><strong>${room.room_temp ?? '-'}<small>&deg;C</small></strong></div><div class="detail-metric"><label>SETPOINT AC</label><strong>${room.ac_temp ?? '-'}<small>&deg;C</small></strong></div><div class="detail-metric"><label>PROYEKTOR</label><strong>${escapeHtml(status.replaceAll('_', ' '))}</strong><small>Status tersimpan di aplikasi</small></div><div class="detail-metric"><label>PEMBARUAN</label><strong>${escapeHtml(telemetryLabel(room.last_telemetry_at))}</strong></div></div></header>
    <div class="detail-body"><div class="remote-panels">
      <section class="remote-panel" aria-label="Kontrol remote AC"><div class="panel-top"><div><span class="panel-kicker">01 / CLIMATE</span><h3>Remote AC</h3><span class="device-profile">${ac ? escapeHtml(ac.brand_model || ac.type_name) : 'Belum dipilih'}<small>${ac ? `${escapeHtml(ac.type_name)} · ${escapeHtml(ac.label)}` : 'Pilih model dari katalog'}</small></span></div><form class="remote-replacement-form" data-remote-replacement="AC"><label class="control-field">Ganti model<select data-replacement-type>${remoteTypeOptions('AC', ac?.device_type_id)}</select></label><button class="button button-secondary" type="submit" ${state.deviceTypes.some((type) => type.category === 'AC') ? '' : 'disabled'}>Gunakan remote</button></form></div>
        ${ac ? `<div class="remote-device"><div class="device-profile">${escapeHtml(ac.type_name)}<small>${escapeHtml(ac.brand_model || ac.label)} | ${escapeHtml(ac.label)}</small></div><button class="power-button ${acState.power ? 'is-on' : ''}" data-control="${ac.id}" data-action="POWER" data-value="${!acState.power}" type="button"><i class="power-light"></i>${acState.power ? 'MENYALA' : 'MATI'}</button></div>
        <div class="temperature-control"><button class="round-control" data-control="${ac.id}" data-action="SET_TEMP" data-value="${Number(acState.temp) - 1}" type="button" aria-label="Turunkan suhu">-</button><div class="temperature-readout"><strong>${Number(acState.temp).toFixed(0)}</strong><small>&deg;C</small><span>SETPOINT</span></div><button class="round-control" data-control="${ac.id}" data-action="SET_TEMP" data-value="${Number(acState.temp) + 1}" type="button" aria-label="Naikkan suhu">+</button></div>
        <div class="control-grid"><label class="control-field">MODE<select data-control-select="${ac.id}" data-action="SET_MODE">${['COOL','DRY','FAN','AUTO','HEAT'].map((value) => `<option ${acState.mode === value ? 'selected' : ''}>${value}</option>`).join('')}</select></label><label class="control-field">FAN SPEED<select data-control-select="${ac.id}" data-action="SET_FAN">${['AUTO','LOW','MED','HIGH'].map((value) => `<option ${acState.fan === value ? 'selected' : ''}>${value}</option>`).join('')}</select></label></div>
        <div class="toggle-row"><span>Swing louver</span><input class="switch" type="checkbox" data-control-toggle="${ac.id}" data-action="SET_SWING" ${acState.swing ? 'checked' : ''} aria-label="Swing louver"></div><div class="toggle-row"><span>Eco mode</span><input class="switch" type="checkbox" data-control-toggle="${ac.id}" data-action="SET_ECO" ${acState.eco ? 'checked' : ''} aria-label="Eco mode"></div>
        ` : `<div class="empty-state">Pilih model dari katalog, lalu tekan “Gunakan remote”.</div>`}</section>
      <section class="remote-panel" aria-label="Kontrol remote proyektor"><div class="panel-top"><div><span class="panel-kicker">02 / PRESENTATION</span><h3>Remote Proyektor</h3><span class="device-profile">${projector ? escapeHtml(projector.brand_model || projector.type_name) : 'Belum dipilih'}<small>${projector ? `${escapeHtml(projector.type_name)} · ${escapeHtml(projector.label)}` : 'Pilih model dari katalog'}</small></span></div><form class="remote-replacement-form" data-remote-replacement="PROJECTOR"><label class="control-field">Ganti model<select data-replacement-type>${remoteTypeOptions('PROJECTOR', projector?.device_type_id)}</select></label><button class="button button-secondary" type="submit" ${state.deviceTypes.some((type) => type.category === 'PROJECTOR') ? '' : 'disabled'}>Gunakan remote</button></form></div>
        ${projector ? `<div class="remote-device"><div class="device-profile">${escapeHtml(projector.type_name)}<small>${escapeHtml(projector.brand_model || projector.label)} | ${escapeHtml(projector.label)}</small></div><span class="panel-kicker">Status tersimpan: ${projectorState.power ? 'ON' : 'OFF'}</span></div>
        <div class="projector-power-row"><button class="power-button ${projectorState.power ? 'is-on' : ''}" data-control="${projector.id}" data-action="POWER" data-value="true" type="button" ${projectorState.power ? 'disabled' : ''}><i class="power-light"></i>Nyalakan</button><button class="button button-quiet" data-control="${projector.id}" data-action="POWER" data-value="false" type="button" ${!projectorState.power ? 'disabled' : ''}>Matikan</button></div><p class="muted">Perubahan hanya tersimpan di aplikasi; kondisi fisik proyektor belum dapat dikonfirmasi.</p>
        ` : `<div class="empty-state">Pilih model dari katalog, lalu tekan “Gunakan remote”.</div>`}</section>
      </div>
      <div class="detail-lower"><section class="detail-info-block"><h3>Aktivitas terakhir</h3><div class="history-list">${history}</div></section><section class="detail-info-block"><h3>Riwayat suhu ruang</h3><div class="telemetry-spark">${bars || '<span class="muted">Belum ada telemetri</span>'}</div><div class="spark-labels"><span>${escapeHtml(telemetry.length ? formatDate(telemetry[0].recorded_at) : '-')}</span><span>${escapeHtml(telemetry.length ? formatDate(telemetry.at(-1).recorded_at) : '-')}</span></div></section></div>
    </div>`;
}
async function sendControl(remoteId, action, value) {
  try {
    await api(`/api/remotes/${remoteId}/control`, { method: 'PATCH', body: JSON.stringify({ action, value }) });
    await Promise.all([loadDashboard(), openRoom(state.selectedRoomId)]);
    toast(action === 'POWER'
      ? 'Status perintah tersimpan di aplikasi; kondisi fisik perangkat belum dapat dikonfirmasi.'
      : 'Perubahan berhasil disimpan di aplikasi.');
  } catch (error) { toast(error.message, true); }
}

async function replaceRemote(roomId, deviceTypeId, category) {
  if (!deviceTypeId) {
    toast('Pilih tipe remote yang ingin digunakan.', true);
    return;
  }
  try {
    const result = await api(`/api/rooms/${roomId}/remotes/replace`, {
      method: 'PATCH',
      body: JSON.stringify({ category, device_type_id: Number(deviceTypeId) })
    });
    await openRoom(roomId);
    await loadDashboard();
    toast(result.created
      ? 'Remote baru dari katalog berhasil dipilih untuk ruangan ini.'
      : 'Remote yang dipilih berhasil diaktifkan kembali.');
  } catch (error) { toast(error.message, true); }
}

function openAdminDialog(kind) {
  const dialog = $('#admin-dialog');
  const content = $('#admin-dialog-content');
  if (kind === 'room') {
    content.innerHTML = `<p class="eyebrow">ADMIN / RUANGAN</p><h2>Tambah ruangan</h2><p class="muted">Daftarkan ruang baru untuk pemantauan dan kontrol perangkat.</p><form id="create-room-form" class="form-stack"><label>Kode ruangan<input class="form-input" name="code" maxlength="40" placeholder="R-305" required></label><label>Nama ruangan<input class="form-input" name="name" maxlength="120" placeholder="Ruang diskusi" required></label><label>Lantai / lokasi<input class="form-input" name="floor_or_location" maxlength="120" placeholder="Lantai 3 · Timur"></label><p class="form-error" id="admin-error"></p><button class="button button-primary" type="submit">Simpan ruangan</button></form>`;
    $('#create-room-form').addEventListener('submit', createRoom);
  } else {
    content.innerHTML = `<p class="eyebrow">ADMIN / KATALOG</p><h2>Tambah tipe perangkat</h2><p class="muted">Tipe yang dibuat tersedia sebagai pilihan remote di seluruh ruangan.</p><form id="create-type-form" class="form-stack"><label>Kategori<select class="form-select" name="category"><option>AC</option><option>PROJECTOR</option></select></label><label>Jenis perangkat<input class="form-input" name="type_name" maxlength="100" placeholder="Split Wall" required></label><label>Merek / model<input class="form-input" name="brand_model" maxlength="120" placeholder="Merek dan model"></label><p class="form-error" id="admin-error"></p><button class="button button-primary" type="submit">Simpan tipe</button></form>`;
    $('#create-type-form').addEventListener('submit', createDeviceType);
  }
  dialog.showModal();
}

async function createRoom(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const body = Object.fromEntries(new FormData(form));
  try {
    await api('/api/rooms', { method: 'POST', body: JSON.stringify(body) });
    $('#admin-dialog').close();
    form.reset();
    await loadDashboard();
    toast('Ruangan berhasil ditambahkan.');
  } catch (error) { $('#admin-error').textContent = error.message; }
}

async function createDeviceType(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const body = Object.fromEntries(new FormData(form));
  body.capabilities = {};
  try {
    await api('/api/device-types', { method: 'POST', body: JSON.stringify(body) });
    $('#admin-dialog').close();
    await loadDeviceTypes();
    toast('Tipe perangkat berhasil ditambahkan.');
  } catch (error) { $('#admin-error').textContent = error.message; }
}

$('#login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const errorLabel = $('#login-error');
  errorLabel.textContent = '';
  const submit = $('button[type=submit]', form);
  submit.disabled = true;
  try {
    const { user } = await api('/api/auth/login', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(form))) });
    state.user = user;
    showApp();
    await Promise.all([loadDashboard(), loadDeviceTypes()]);
    form.reset();
  } catch (error) { errorLabel.textContent = error.message; }
  finally { submit.disabled = false; }
});

$('#logout-button').addEventListener('click', async () => {
  try { await api('/api/auth/logout', { method: 'POST' }); } catch { /* Continue clearing the local view. */ }
  state.user = null;
  showLogin();
});
$('#room-search').addEventListener('input', renderDashboard);
$('#room-list').addEventListener('click', (event) => {
  const row = event.target.closest('[data-room-id]');
  if (row) openRoom(row.dataset.roomId);
});
$('#room-list').addEventListener('keydown', (event) => {
  if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('[data-room-id]')) {
    event.preventDefault();
    openRoom(event.target.dataset.roomId);
  }
});
$('#room-detail-content').addEventListener('click', (event) => {
  const button = event.target.closest('[data-control]');
  if (button) sendControl(button.dataset.control, button.dataset.action, JSON.parse(button.dataset.value));
});
$('#room-detail-content').addEventListener('change', (event) => {
  const controlSelect = event.target.closest('[data-control-select]');
  if (controlSelect) return sendControl(controlSelect.dataset.controlSelect, controlSelect.dataset.action, controlSelect.value);
  const toggle = event.target.closest('[data-control-toggle]');
  if (toggle) return sendControl(toggle.dataset.controlToggle, toggle.dataset.action, toggle.checked);
  const input = event.target.closest('[data-control-input]');
  if (input) sendControl(input.dataset.controlInput, input.dataset.action, Number(input.value));
});
$('#room-detail-content').addEventListener('submit', (event) => {
  const form = event.target.closest('[data-remote-replacement]');
  if (!form) return;
  event.preventDefault();
  replaceRemote(
    state.selectedRoomId,
    form.querySelector('[data-replacement-type]').value,
    form.dataset.remoteReplacement
  );
});
$('#room-dialog').addEventListener('click', (event) => {
  if (event.target === $('#room-dialog') || event.target.closest('[data-close-dialog]')) {
    $('#room-dialog').hidden = true;
    document.body.style.overflow = '';
    state.selectedRoomId = null;
  }
});
$('#add-room-button').addEventListener('click', () => openAdminDialog('room'));
$('#manage-types-button').addEventListener('click', () => openAdminDialog('type'));
$('#admin-dialog').addEventListener('click', (event) => {
  if (event.target === $('#admin-dialog')) $('#admin-dialog').close();
});
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !$('#room-dialog').hidden) {
    $('#room-dialog').hidden = true;
    document.body.style.overflow = '';
    state.selectedRoomId = null;
  }
});

initialize();
setInterval(() => { if (state.user) loadDashboard().catch(() => setConnection(false)); }, 60_000);
