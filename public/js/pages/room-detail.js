const detailRoot = document.querySelector('.main-content');
const panelControls = [
  '[data-control]',
  '[data-control-select]',
  '[data-control-toggle]',
  '[data-control-input]',
  '[data-control-form] button[type="submit"]',
  '[data-control-form] input',
  '[data-active-remote]',
  '[data-add-remote] input',
  '[data-add-remote] select',
  '[data-add-remote] button[type="submit"]'
].join(',');
const disabledBeforeRequest = new WeakMap();

function getRemoteState(panel) {
  try {
    return JSON.parse(panel.dataset.currentState || '{}');
  } catch {
    return {};
  }
}

function setPanelBusy(panel, source, busy) {
  panel.dataset.busy = String(busy);
  if (source) {
    source.setAttribute('aria-busy', String(busy));
    source.classList.toggle('is-loading', busy);
  }
  panel.querySelectorAll(panelControls).forEach((control) => {
    if (busy) {
      disabledBeforeRequest.set(control, control.disabled);
      control.disabled = true;
    } else {
      control.disabled = disabledBeforeRequest.get(control) || false;
      disabledBeforeRequest.delete(control);
    }
  });
}

function updateControlValues(panel, state) {
  const category = panel.dataset.devicePanel;
  const remoteId = panel.dataset.currentRemoteId;
  panel.querySelectorAll('[data-control], [data-control-select], [data-control-toggle], [data-control-input], [data-control-form]')
    .forEach((control) => { control.dataset.remoteId = remoteId; });

  const power = panel.querySelector('[data-control][data-action="POWER"]');
  if (power) {
    power.dataset.value = JSON.stringify(!state.power);
    power.classList.toggle('is-on', Boolean(state.power));
    power.textContent = state.power ? 'ON tersimpan · Matikan' : 'OFF tersimpan · Nyalakan';
  }

  if (category === 'AC') {
    const temperature = Number(state.temp);
    const temperatureText = panel.querySelector('[data-current-temp]');
    if (temperatureText) temperatureText.textContent = String(temperature);
    const [down, up] = panel.querySelectorAll('[data-control][data-action="SET_TEMP"]');
    if (down) down.disabled = temperature <= 16;
    if (up) up.disabled = temperature >= 30;
    const mode = panel.querySelector('[data-action="SET_MODE"]');
    const fan = panel.querySelector('[data-action="SET_FAN"]');
    const swing = panel.querySelector('[data-action="SET_SWING"]');
    const eco = panel.querySelector('[data-action="SET_ECO"]');
    const timer = panel.querySelector('[data-action="SET_TIMER"] [name="value"]');
    if (mode) mode.value = state.mode;
    if (fan) fan.value = state.fan;
    if (swing) swing.checked = Boolean(state.swing);
    if (eco) eco.checked = Boolean(state.eco);
    if (timer) timer.value = state.timer ?? '';
    const summary = detailRoot.querySelector('[data-setpoint-summary]');
    if (summary) summary.textContent = `${temperature} °C`;
  } else {
    const input = panel.querySelector('[data-action="SET_INPUT"]');
    const aspect = panel.querySelector('[data-action="SET_ASPECT"]');
    const volume = panel.querySelector('[data-current-volume]');
    const blank = panel.querySelector('[data-action="BLANK"]');
    const mute = panel.querySelector('[data-action="MUTE"]');
    const frozen = panel.querySelector('[data-action="FREEZE"]');
    const keystone = panel.querySelector('[data-action="ADJUST_KEYSTONE"]');
    const focus = panel.querySelector('[data-action="ADJUST_FOCUS"]');
    if (input) input.value = state.input;
    if (aspect) aspect.value = state.aspect;
    if (volume) volume.textContent = state.muted ? 'Mute' : String(state.volume);
    const [volumeDown, volumeUp] = panel.querySelectorAll('[data-action="SET_VOLUME"]');
    if (volumeDown) volumeDown.disabled = Number(state.volume) <= 0;
    if (volumeUp) volumeUp.disabled = Number(state.volume) >= 100;
    if (blank) {
      blank.dataset.value = JSON.stringify(!state.blank);
      blank.textContent = state.blank ? 'Pulihkan gambar' : 'Blank layar';
    }
    if (mute) {
      mute.dataset.value = JSON.stringify(!state.muted);
      mute.textContent = state.muted ? 'Nyalakan suara' : 'Matikan suara';
    }
    if (frozen) frozen.checked = Boolean(state.frozen);
    if (keystone) keystone.value = state.keystone;
    if (focus) focus.value = state.focus;
    const summary = detailRoot.querySelector('[data-projector-summary]');
    if (summary && panel.dataset.currentRemoteId) summary.textContent = state.power ? 'ON' : 'OFF';
  }
}

function applyRemote(panel, remote) {
  const state = typeof remote.state === 'string' ? JSON.parse(remote.state) : remote.state;
  panel.dataset.currentRemoteId = String(remote.id);
  panel.dataset.currentState = JSON.stringify(state);
  const selector = panel.querySelector('[data-active-remote]');
  if (selector) selector.value = String(remote.id);
  selector?.querySelectorAll('option').forEach((option) => {
    option.textContent = `${option.dataset.label}${option.value === String(remote.id) ? ' · aktif' : ''}`;
  });
  const selectedOption = selector?.selectedOptions[0];
  const label = panel.querySelector('[data-remote-label]');
  const description = panel.querySelector('[data-remote-description]');
  if (label) label.textContent = selectedOption?.dataset.label || remote.label;
  if (description) description.textContent = selectedOption?.dataset.description || '';
  const remoteStatus = panel.querySelector('[data-remote-status]');
  if (remoteStatus) remoteStatus.textContent = remote.is_active ? 'Remote aktif' : 'Remote tersimpan';
  updateControlValues(panel, state);
}

function snapshotRemote(panel) {
  return {
    id: panel.dataset.currentRemoteId,
    remote_category: panel.dataset.devicePanel,
    is_active: true,
    state: getRemoteState(panel)
  };
}

async function fetchRoomDocument(roomId) {
  let response;
  try {
    response = await fetch(`/rooms/${encodeURIComponent(roomId)}`, {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { Accept: 'text/html' }
    });
  } catch {
    throw new Error('Koneksi bermasalah. Panel aktivitas belum dapat diperbarui.');
  }
  if (response.redirected && new URL(response.url).pathname === '/login') {
    window.location.assign('/login?notice=session-expired');
    throw new Error('Sesi berakhir. Silakan masuk kembali.');
  }
  if (!response.ok) throw new Error(`Data ruangan tidak dapat diperbarui (${response.status}).`);
  const html = await response.text();
  const nextDocument = new DOMParser().parseFromString(html, 'text/html');
  if (nextDocument.querySelector('[data-login-form]')) {
    window.location.assign('/login?notice=session-expired');
    throw new Error('Sesi berakhir. Silakan masuk kembali.');
  }
  return nextDocument;
}

async function refreshActivity(nextDocument) {
  const currentActivity = detailRoot.querySelector('[data-activity-content]');
  const updatedActivity = nextDocument.querySelector('[data-activity-content]');
  if (!currentActivity || !updatedActivity) throw new Error('Bagian aktivitas tidak tersedia pada respons.');
  currentActivity.replaceChildren(...[...updatedActivity.childNodes].map((node) => node.cloneNode(true)));
}

async function refreshAfterControl(roomId) {
  const nextDocument = await fetchRoomDocument(roomId);
  await refreshActivity(nextDocument);
}

function actionMessage(action) {
  const messages = {
    POWER: 'Status daya',
    SET_TEMP: 'Setpoint suhu',
    SET_MODE: 'Mode AC',
    SET_FAN: 'Kecepatan kipas',
    SET_SWING: 'Swing',
    SET_ECO: 'Mode hemat energi',
    SET_TIMER: 'Timer',
    SET_INPUT: 'Sumber input',
    SET_ASPECT: 'Rasio gambar',
    SET_VOLUME: 'Volume',
    MUTE: 'Suara',
    BLANK: 'Tampilan proyektor',
    FREEZE: 'Freeze gambar',
    ADJUST_KEYSTONE: 'Keystone',
    ADJUST_FOCUS: 'Focus'
  };
  return messages[action] || 'Perubahan';
}

async function saveControl(panel, source, action, value) {
  if (panel.dataset.busy === 'true' || !panel.dataset.currentRemoteId) return;
  const before = snapshotRemote(panel);
  setPanelBusy(panel, source, true);
  try {
    const result = await requestApi(`/api/remotes/${encodeURIComponent(before.id)}/control`, {
      method: 'PATCH',
      body: JSON.stringify({ action, value })
    });
    applyRemote(panel, result.remote);
    try {
      await refreshAfterControl(panel.dataset.roomId);
      showToast(`${actionMessage(action)} berhasil disimpan di aplikasi.`);
    } catch (activityError) {
      console.error('Control saved but activity refresh failed:', activityError);
      showToast(`${actionMessage(action)} tersimpan di aplikasi, tetapi aktivitas terbaru belum dapat dimuat.`, true);
    }
  } catch (error) {
    applyRemote(panel, before);
    showToast(`${actionMessage(action)} tidak berhasil disimpan: ${error.message}`, true);
  } finally {
    setPanelBusy(panel, source, false);
    updateControlValues(panel, getRemoteState(panel));
  }
}

function controlValue(control, state) {
  if (control.dataset.delta) {
    const property = control.dataset.action === 'SET_TEMP' ? 'temp' : 'volume';
    return Number(state[property]) + Number(control.dataset.delta);
  }
  return JSON.parse(control.dataset.value);
}

async function activateRemote(panel, selector) {
  if (panel.dataset.busy === 'true') return;
  const before = snapshotRemote(panel);
  setPanelBusy(panel, selector, true);
  try {
    const result = await requestApi(
      `/api/rooms/${encodeURIComponent(panel.dataset.roomId)}/remotes/${encodeURIComponent(selector.value)}/activate`,
      { method: 'PATCH' }
    );
    applyRemote(panel, result.remote);
    showToast('Remote aktif berhasil diperbarui di aplikasi.');
  } catch (error) {
    applyRemote(panel, before);
    showToast(`Remote aktif tidak berubah: ${error.message}`, true);
  } finally {
    setPanelBusy(panel, selector, false);
    updateControlValues(panel, getRemoteState(panel));
  }
}

async function reloadPanelAfterAdd(panel) {
  const scrollY = window.scrollY;
  const nextDocument = await fetchRoomDocument(panel.dataset.roomId);
  const updatedPanel = nextDocument.querySelector(`[data-device-panel="${panel.dataset.devicePanel}"]`);
  if (!updatedPanel) throw new Error('Panel remote terbaru tidak tersedia.');
  await refreshActivity(nextDocument);
  panel.replaceWith(document.importNode(updatedPanel, true));
  window.scrollTo({ top: scrollY, behavior: 'auto' });
}

async function addRemote(panel, form) {
  if (panel.dataset.busy === 'true') return;
  const submit = form.querySelector('button[type="submit"]');
  setPanelBusy(panel, submit, true);
  try {
    await requestApi(`/api/rooms/${encodeURIComponent(form.dataset.roomId)}/remotes`, {
      method: 'POST',
      body: JSON.stringify(Object.fromEntries(new FormData(form)))
    });
    try {
      await reloadPanelAfterAdd(panel);
      showToast('Remote berhasil ditambahkan dan dipilih di aplikasi.');
    } catch (refreshError) {
      console.error('Remote added but panel refresh failed:', refreshError);
      setPanelBusy(panel, submit, false);
      showToast('Remote berhasil ditambahkan, tetapi panel belum dapat diperbarui. Muat ulang halaman untuk melihatnya.', true);
    }
  } catch (error) {
    showToast(`Remote tidak berhasil ditambahkan: ${error.message}`, true);
    setPanelBusy(panel, submit, false);
  }
}

detailRoot?.addEventListener('click', (event) => {
  const control = event.target.closest('[data-control]');
  if (!control || control.disabled) return;
  const panel = control.closest('[data-device-panel]');
  if (!panel) return;
  try {
    const value = controlValue(control, getRemoteState(panel));
    saveControl(panel, control, control.dataset.action, value);
  } catch {
    showToast('Nilai kontrol tidak valid. Periksa pilihan lalu coba lagi.', true);
  }
});

detailRoot?.addEventListener('change', (event) => {
  const control = event.target;
  const panel = control.closest('[data-device-panel]');
  if (!panel || control.disabled) return;
  if (control.matches('[data-active-remote]')) {
    activateRemote(panel, control);
    return;
  }
  if (control.matches('[data-control-select]')) {
    saveControl(panel, control, control.dataset.action, control.value);
    return;
  }
  if (control.matches('[data-control-toggle]')) {
    saveControl(panel, control, control.dataset.action, control.checked);
    return;
  }
  if (control.matches('[data-control-input]')) {
    if (!control.value || !control.checkValidity()) {
      control.reportValidity();
      return;
    }
    saveControl(panel, control, control.dataset.action, Number(control.value));
  }
});

detailRoot?.addEventListener('submit', (event) => {
  const timerForm = event.target.closest('[data-control-form]');
  if (timerForm) {
    event.preventDefault();
    const field = timerForm.elements.value;
    if (field.value && !field.checkValidity()) {
      field.reportValidity();
      return;
    }
    const panel = timerForm.closest('[data-device-panel]');
    saveControl(
      panel,
      timerForm.querySelector('button[type="submit"]'),
      timerForm.dataset.action,
      field.value === '' ? null : Number(field.value)
    );
    return;
  }

  const form = event.target.closest('[data-add-remote]');
  if (!form) return;
  event.preventDefault();
  addRemote(form.closest('[data-device-panel]'), form);
});
