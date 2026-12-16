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

function deviceTypesFor(category) {
  return state.deviceTypes.filter((type) => type.category === category);
}

function activeRemote(room, category) {
  return room.remotes.find((remote) => remote.remote_category === category && remote.is_active)
    || room.remotes.find((remote) => remote.remote_category === category);
}

function remoteOptions(room, category, selectedId) {
  const remotes = room.remotes.filter((remote) => remote.remote_category === category);
  if (!remotes.length) return '<option value="">Belum terpasang</option>';
  return remotes.map((remote) => `<option value="${remote.id}" ${remote.id === selectedId ? 'selected' : ''}>${escapeHtml(remote.label)}${remote.is_active ? ' · aktif' : ''}</option>`).join('');
}

function addRemoteForm(room, category) {
  const choices = deviceTypesFor(category);
  if (!choices.length) return '<p class="muted">Belum ada tipe perangkat. Hubungi admin untuk menambahkannya.</p>';
  const options = choices.map((type) => `<option value="${type.id}">${escapeHtml(type.type_name)}${type.brand_model ? ` · ${escapeHtml(type.brand_model)}` : ''}</option>`).join('');
  return `<form class="add-remote" data-add-remote="${category}"><select name="device_type_id" aria-label="Tipe remote">${options}</select><input name="label" maxlength="120" placeholder="Nama remote" value="Remote ${category === 'AC' ? 'AC' : 'Proyektor'} Baru" aria-label="Nama remote"><button type="submit" title="Tambahkan remote" aria-label="Tambahkan remote">＋</button></form>`;
}

function renderRoomDetail(room) {
  const ac = activeRemote(room, 'AC');
  const projector = activeRemote(room, 'PROJECTOR');
  const acState = ac?.state || { power: false, temp: Number(room.ac_temp) || 22, mode: 'COOL', fan: 'AUTO', swing: false, eco: false, timer: null };
  const projectorState = projector?.state || { power: false, input: 'HDMI 1', volume: 0, muted: false, blank: false, frozen: false, aspect: '16:9', keystone: 0, focus: 0 };
  const status = room.projector_status || 'OFF';
  const history = room.logs.length ? room.logs.map((log) => `<div class="history-item"><span><strong>${escapeHtml(log.action.replaceAll('_', ' '))}</strong> · ${escapeHtml(log.remote_label || room.name)} · ${escapeHtml(log.user_name || 'Sistem')}</span><time>${escapeHtml(formatDate(log.created_at))}</time></div>`).join('') : '<div class="history-item">Belum ada aktivitas kontrol.</div>';
  const telemetry = [...room.telemetry].reverse();
  const values = telemetry.map((item) => Number(item.room_temp)).filter(Number.isFinite);
  const min = Math.min(16, ...values);
  const max = Math.max(32, ...values);
  const bars = telemetry.map((item) => {
    const value = Number(item.room_temp);
    const height = Number.isFinite(value) ? Math.max(12, Math.min(100, ((value - min) / (max - min || 1)) * 100)) : 12;
    return `<i class="spark-bar" title="${value.toFixed(1)}°C · ${escapeHtml(formatDate(item.recorded_at))}" style="height:${height}%"></i>`;
  }).join('');
  const connected = room.last_telemetry_at && Date.now() - new Date(room.last_telemetry_at).getTime() < 15 * 60 * 1000;
  $('#room-detail-content').innerHTML = `
    <header class="detail-head"><p class="eyebrow">RUANGAN / ${escapeHtml(room.code)}</p><div class="detail-title-line"><div><h2 id="detail-title">${escapeHtml(room.name)}</h2><div class="detail-location">${escapeHtml(room.floor_or_location || 'Lokasi belum diatur')}</div></div><span class="detail-status"><i class="state-indicator ${connected ? 'on' : ''}"></i>${connected ? 'SENSOR TERHUBUNG' : 'DATA TERAKHIR'}</span></div>
      <div class="detail-metrics"><div class="detail-metric"><label>SUHU RUANG</label><strong>${room.room_temp ?? '—'}<small>°C</small></strong></div><div class="detail-metric"><label>SETPOINT AC</label><strong>${room.ac_temp ?? '—'}<small>°C</small></strong></div><div class="detail-metric"><label>PROYEKTOR</label><strong>${escapeHtml(status.replaceAll('_', ' '))}</strong></div><div class="detail-metric"><label>PEMBARUAN</label><strong>${escapeHtml(telemetryLabel(room.last_telemetry_at))}</strong></div></div></header>
    <div class="detail-body"><div class="remote-panels">
      <section class="remote-panel" aria-label="Kontrol remote AC"><div class="panel-top"><div><span class="panel-kicker">01 / CLIMATE</span><h3>Remote AC</h3></div><select class="remote-select" data-active-select="AC" aria-label="Pilih remote AC">${remoteOptions(room, 'AC', ac?.id)}</select></div>
        ${ac ? `<div class="remote-device"><div class="device-profile">${escapeHtml(ac.type_name)}<small>${escapeHtml(ac.brand_model || ac.label)} · ${escapeHtml(ac.label)}</small></div><button class="power-button ${acState.power ? 'is-on' : ''}" data-control="${ac.id}" data-action="POWER" data-value="${!acState.power}" type="button"><i class="power-light"></i>${acState.power ? 'MENYALA' : 'MATI'}</button></div>
        <div class="temperature-control"><button class="round-control" data-control="${ac.id}" data-action="SET_TEMP" data-value="${Number(acState.temp) - 1}" type="button" aria-label="Turunkan suhu">−</button><div class="temperature-readout"><strong>${Number(acState.temp).toFixed(0)}</strong><small>°C</small><span>SETPOINT</span></div><button class="round-control" data-control="${ac.id}" data-action="SET_TEMP" data-value="${Number(acState.temp) + 1}" type="button" aria-label="Naikkan suhu">＋</button></div>
        <div class="control-grid"><label class="control-field">MODE<select data-control-select="${ac.id}" data-action="SET_MODE">${['COOL','DRY','FAN','AUTO','HEAT'].map((value) => `<option ${acState.mode === value ? 'selected' : ''}>${value}</option>`).join('')}</select></label><label class="control-field">FAN SPEED<select data-control-select="${ac.id}" data-action="SET_FAN">${['AUTO','LOW','MED','HIGH'].map((value) => `<option ${acState.fan === value ? 'selected' : ''}>${value}</option>`).join('')}</select></label></div>
        <div class="toggle-row"><span>Swing louver</span><input class="switch" type="checkbox" data-control-toggle="${ac.id}" data-action="SET_SWING" ${acState.swing ? 'checked' : ''} aria-label="Swing louver"></div><div class="toggle-row"><span>Eco mode</span><input class="switch" type="checkbox" data-control-toggle="${ac.id}" data-action="SET_ECO" ${acState.eco ? 'checked' : ''} aria-label="Eco mode"></div>
        ` : '<div class="empty-state">Remote AC belum terpasang.</div>'}${addRemoteForm(room, 'AC')}</section>
      <section class="remote-panel" aria-label="Kontrol remote proyektor"><div class="panel-top"><div><span class="panel-kicker">02 / PRESENTATION</span><h3>Remote Proyektor</h3></div><select class="remote-select" data-active-select="PROJECTOR" aria-label="Pilih remote proyektor">${remoteOptions(room, 'PROJECTOR', projector?.id)}</select></div>
        ${projector ? `<div class="remote-device"><div class="device-profile">${escapeHtml(projector.type_name)}<small>${escapeHtml(projector.brand_model || projector.label)} · ${escapeHtml(projector.label)}</small></div><span class="panel-kicker">${escapeHtml(status.replaceAll('_', ' '))}</span></div>
        <div class="projector-power-row"><button class="power-button ${projectorState.power ? 'is-on' : ''}" data-control="${projector.id}" data-action="POWER" data-value="${!projectorState.power}" type="button"><i class="power-light"></i>${projectorState.power ? 'MATIKAN' : 'NYALAKAN'}</button><button class="button button-quiet" data-control="${projector.id}" data-action="BLANK" data-value="${!projectorState.blank}" type="button">${projectorState.blank ? 'Pulihkan gambar' : 'Blank layar'}</button></div>
        <div class="projector-controls"><label class="control-field">INPUT SOURCE<select data-control-select="${projector.id}" data-action="SET_INPUT">${['HDMI 1','HDMI 2','VGA','USB-C','WIRELESS'].map((value) => `<option ${projectorState.input === value ? 'selected' : ''}>${value}</option>`).join('')}</select></label><label class="control-field">ASPECT RATIO<select data-control-select="${projector.id}" data-action="SET_ASPECT">${['16:9','4:3','AUTO'].map((value) => `<option ${projectorState.aspect === value ? 'selected' : ''}>${value}</option>`).join('')}</select></label>
          <div class="projector-volume"><label>VOLUME</label><span class="volume-value">${projectorState.muted ? 'MUTE' : projectorState.volume}</span><div class="volume-buttons"><button type="button" data-control="${projector.id}" data-action="SET_VOLUME" data-value="${Math.max(0, projectorState.volume - 1)}" aria-label="Turunkan volume">−</button><button type="button" data-control="${projector.id}" data-action="SET_VOLUME" data-value="${Math.min(100, projectorState.volume + 1)}" aria-label="Naikkan volume">＋</button></div><button type="button" class="button button-quiet" data-control="${projector.id}" data-action="MUTE" data-value="${!projectorState.muted}">${projectorState.muted ? 'Unmute' : 'Mute'}</button></div>
          <label class="control-field">KEYSTONE<input type="number" min="-50" max="50" value="${projectorState.keystone}" data-control-input="${projector.id}" data-action="ADJUST_KEYSTONE"></label><label class="control-field">FOCUS<input type="number" min="-100" max="100" value="${projectorState.focus}" data-control-input="${projector.id}" data-action="ADJUST_FOCUS"></label></div>
        <label class="check-line">Freeze image <input type="checkbox" data-control-toggle="${projector.id}" data-action="FREEZE" ${projectorState.frozen ? 'checked' : ''}></label>
        ` : '<div class="empty-state">Remote proyektor belum terpasang.</div>'}${addRemoteForm(room, 'PROJECTOR')}</section>
      </div>
      <div class="detail-lower"><section class="detail-info-block"><h3>Aktivitas terakhir</h3><div class="history-list">${history}</div></section><section class="detail-info-block"><h3>Riwayat suhu ruang · °C</h3><div class="telemetry-spark">${bars || '<span class="muted">Belum ada telemetri</span>'}</div><div class="spark-labels"><span>${escapeHtml(telemetry.length ? formatDate(telemetry[0].recorded_at) : '—')}</span><span>${escapeHtml(telemetry.length ? formatDate(telemetry.at(-1).recorded_at) : '—')}</span></div></section></div>
    </div>`;
}

async function sendControl(remoteId, action, value) {
  try {
    await api(`/api/remotes/${remoteId}/control`, { method: 'PATCH', body: JSON.stringify({ action, value }) });
    await Promise.all([loadDashboard(), openRoom(state.selectedRoomId)]);
  } catch (error) { toast(error.message, true); }
}

async function activateRemote(roomId, remoteId) {
  try {
    await api(`/api/rooms/${roomId}/remotes/${remoteId}/activate`, { method: 'PATCH' });
    await openRoom(roomId);
    await loadDashboard();
    toast('Remote aktif diperbarui.');
  } catch (error) { toast(error.message, true); }
}

async function addRemote(form) {
  const roomId = state.selectedRoomId;
  const body = Object.fromEntries(new FormData(form));
  try {
    await api(`/api/rooms/${roomId}/remotes`, { method: 'POST', body: JSON.stringify(body) });
    await Promise.all([openRoom(roomId), loadDashboard()]);
    toast('Remote berhasil ditambahkan.');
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
  const form = event.target.closest('form[data-add-remote]');
  if (form && event.target.matches('button[type=submit]')) { event.preventDefault(); addRemote(form); }
});
$('#room-detail-content').addEventListener('change', (event) => {
  const select = event.target.closest('[data-active-select]');
  if (select?.value) return activateRemote(state.selectedRoomId, select.value);
  const controlSelect = event.target.closest('[data-control-select]');
  if (controlSelect) return sendControl(controlSelect.dataset.controlSelect, controlSelect.dataset.action, controlSelect.value);
  const toggle = event.target.closest('[data-control-toggle]');
  if (toggle) return sendControl(toggle.dataset.controlToggle, toggle.dataset.action, toggle.checked);
  const input = event.target.closest('[data-control-input]');
  if (input) sendControl(input.dataset.controlInput, input.dataset.action, Number(input.value));
});
$('#room-detail-content').addEventListener('submit', (event) => {
  if (event.target.matches('form[data-add-remote]')) { event.preventDefault(); addRemote(event.target); }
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
