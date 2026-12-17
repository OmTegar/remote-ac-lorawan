const detailRoot = document.querySelector('.main-content');
const disabledBeforeRequest = new WeakMap();
const controlQueues = new WeakMap();

function getRemoteState(panel) {
  try {
    return JSON.parse(panel.dataset.currentState || '{}');
  } catch {
    return {};
  }
}

function setPanelBusy(panel, source, busy) {
  if (source) {
    source.setAttribute('aria-busy', String(busy));
    source.classList.toggle('is-loading', busy);
    if (busy) {
      disabledBeforeRequest.set(source, source.disabled);
      source.disabled = true;
    } else {
      source.disabled = disabledBeforeRequest.get(source) || false;
      disabledBeforeRequest.delete(source);
    }
  }
}

function enqueuePanelOperation(panel, source, operation, action = null) {
  setPanelBusy(panel, source, true);
  const previous = controlQueues.get(panel) || Promise.resolve();
  const current = previous.catch(() => {}).then(operation).finally(() => {
    setPanelBusy(panel, source, false);
    if (action) updateControlValues(panel, getRemoteState(panel), action);
  });
  controlQueues.set(panel, current);
  const clearQueue = () => {
    if (controlQueues.get(panel) === current) controlQueues.delete(panel);
  };
  current.then(clearQueue, clearQueue);
  return current;
}

function updateControlValues(panel, state, action = null) {
  const category = panel.dataset.devicePanel;
  const power = panel.querySelector('[data-control][data-action="POWER"]');
  if ((!action || action === 'POWER') && power) {
    power.dataset.value = JSON.stringify(!state.power);
    power.classList.toggle('is-on', Boolean(state.power));
    power.textContent = state.power ? 'ON tersimpan · Matikan' : 'OFF tersimpan · Nyalakan';
  }

  if (category === 'AC') {
    if (!action || action === 'SET_TEMP') {
      const temperature = Number(state.temp);
      const temperatureText = panel.querySelector('[data-current-temp]');
      if (temperatureText) temperatureText.textContent = String(temperature);
      const [down, up] = panel.querySelectorAll('[data-control][data-action="SET_TEMP"]');
      if (down) down.disabled = temperature <= 16;
      if (up) up.disabled = temperature >= 30;
      const summary = detailRoot.querySelector('[data-setpoint-summary]');
      if (summary) summary.textContent = `${temperature} °C`;
    }
    const mode = panel.querySelector('[data-action="SET_MODE"]');
    const fan = panel.querySelector('[data-action="SET_FAN"]');
    const swing = panel.querySelector('[data-action="SET_SWING"]');
    const eco = panel.querySelector('[data-action="SET_ECO"]');
    const timer = panel.querySelector('[data-action="SET_TIMER"] [name="value"]');
    if ((!action || action === 'SET_MODE') && mode) mode.value = state.mode;
    if ((!action || action === 'SET_FAN') && fan) fan.value = state.fan;
    if ((!action || action === 'SET_SWING') && swing) swing.checked = Boolean(state.swing);
    if ((!action || action === 'SET_ECO') && eco) eco.checked = Boolean(state.eco);
    if ((!action || action === 'SET_TIMER') && timer) timer.value = state.timer ?? '';
  } else {
    const input = panel.querySelector('[data-action="SET_INPUT"]');
    const aspect = panel.querySelector('[data-action="SET_ASPECT"]');
    const volume = panel.querySelector('[data-current-volume]');
    const blank = panel.querySelector('[data-action="BLANK"]');
    const mute = panel.querySelector('[data-action="MUTE"]');
    const frozen = panel.querySelector('[data-action="FREEZE"]');
    const keystone = panel.querySelector('[data-action="ADJUST_KEYSTONE"]');
    const focus = panel.querySelector('[data-action="ADJUST_FOCUS"]');
    if ((!action || action === 'SET_INPUT') && input) input.value = state.input;
    if ((!action || action === 'SET_ASPECT') && aspect) aspect.value = state.aspect;
    if ((!action || action === 'SET_VOLUME' || action === 'MUTE') && volume) {
      volume.textContent = state.muted ? 'Mute' : String(state.volume);
    }
    if (!action || action === 'SET_VOLUME') {
      const [volumeDown, volumeUp] = panel.querySelectorAll('[data-action="SET_VOLUME"]');
      if (volumeDown) volumeDown.disabled = Number(state.volume) <= 0;
      if (volumeUp) volumeUp.disabled = Number(state.volume) >= 100;
    }
    if ((!action || action === 'BLANK') && blank) {
      blank.dataset.value = JSON.stringify(!state.blank);
      blank.textContent = state.blank ? 'Pulihkan gambar' : 'Blank layar';
    }
    if ((!action || action === 'MUTE') && mute) {
      mute.dataset.value = JSON.stringify(!state.muted);
      mute.textContent = state.muted ? 'Nyalakan suara' : 'Matikan suara';
    }
    if ((!action || action === 'FREEZE') && frozen) frozen.checked = Boolean(state.frozen);
    if ((!action || action === 'ADJUST_KEYSTONE') && keystone) keystone.value = state.keystone;
    if ((!action || action === 'ADJUST_FOCUS') && focus) focus.value = state.focus;
    const summary = detailRoot.querySelector('[data-projector-summary]');
    if ((!action || action === 'POWER') && summary && panel.dataset.currentRemoteId) {
      summary.textContent = state.power ? 'ON' : 'OFF';
    }
  }
}

function applyRemote(panel, remote, action = null) {
  const state = typeof remote.state === 'string' ? JSON.parse(remote.state) : remote.state;
  panel.dataset.currentRemoteId = String(remote.id);
  panel.dataset.currentState = JSON.stringify(state);
  const selector = panel.querySelector('[data-active-remote]');
  if (!action) {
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
  }
  updateControlValues(panel, state, action);
}

function snapshotRemote(panel) {
  return {
    id: panel.dataset.currentRemoteId,
    remote_category: panel.dataset.devicePanel,
    is_active: true,
    state: getRemoteState(panel)
  };
}

function appendActivity(activity) {
  if (!activity) return;
  const content = detailRoot.querySelector('[data-activity-content]');
  if (!content || content.querySelector(`[data-log-id="${CSS.escape(String(activity.id))}"]`)) return;
  let list = content.querySelector('.history-list');
  if (!list) {
    content.replaceChildren();
    list = document.createElement('div');
    list.className = 'history-list';
    content.append(list);
  }
  const item = document.createElement('div');
  item.className = 'history-item';
  item.dataset.logId = activity.id;
  const copy = document.createElement('div');
  copy.className = 'history-copy';
  const heading = document.createElement('div');
  heading.className = 'history-heading';
  const device = document.createElement('strong');
  device.className = 'history-device';
  device.textContent = activity.payload?.device_name || activity.remote_label || 'Remote';
  const kind = document.createElement('span');
  kind.className = 'history-kind';
  const category = activity.remote_category || activity.payload?.device_category;
  kind.textContent = category === 'PROJECTOR'
    ? 'Proyektor'
    : category === 'AC' ? 'AC' : 'Kontrol';
  heading.append(device, kind);
  const description = document.createElement('p');
  description.className = 'history-description';
  description.textContent = activity.description || 'Aktivitas kontrol tersimpan';
  const user = document.createElement('span');
  user.className = 'history-meta';
  user.textContent = activity.user_name || 'Pengguna';
  copy.append(heading, description, user);
  const time = document.createElement('time');
  time.dateTime = activity.created_at;
  const createdAt = new Date(activity.created_at);
  time.textContent = Number.isNaN(createdAt.getTime())
    ? 'Baru saja'
    : new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(createdAt);
  item.append(copy, time);
  list.prepend(item);
  while (list.children.length > 12) list.lastElementChild.remove();
  const total = detailRoot.querySelector('[data-activity-total]');
  if (total) total.textContent = `${list.children.length} terbaru`;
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

function saveControl(panel, source, action, intent) {
  if (!panel?.dataset.currentRemoteId) return Promise.resolve();
  return enqueuePanelOperation(panel, source, async () => {
    const before = snapshotRemote(panel);
    const value = getIntentValue(action, intent, before.state);
    try {
      const result = await requestApi(`/api/remotes/${encodeURIComponent(panel.dataset.currentRemoteId)}/control`, {
        method: 'PATCH',
        body: JSON.stringify({ action, value })
      });
      applyRemote(panel, result.remote, action);
      appendActivity(result.activity);
      showToast(result.activity
        ? `${actionMessage(action)} berhasil disimpan di aplikasi.`
        : 'Nilai ini sudah tersimpan. Tidak ada perubahan baru.');
    } catch (error) {
      applyRemote(panel, before, action);
      showToast(`${actionMessage(action)} tidak berhasil disimpan: ${error.message}`, true);
    }
  }, action);
}

function getIntentValue(action, intent, state) {
  if (!intent.delta) return intent.value;
  const property = action === 'SET_TEMP' ? 'temp' : 'volume';
  return Number(state[property]) + intent.delta;
}

function activateRemote(panel, selector) {
  const selectedRemoteId = selector.value;
  return enqueuePanelOperation(panel, selector, async () => {
    const before = snapshotRemote(panel);
    try {
      const result = await requestApi(
        `/api/rooms/${encodeURIComponent(panel.dataset.roomId)}/remotes/${encodeURIComponent(selectedRemoteId)}/activate`,
        { method: 'PATCH' }
      );
      applyRemote(panel, result.remote);
      showToast('Remote aktif berhasil diperbarui di aplikasi.');
    } catch (error) {
      applyRemote(panel, before);
      showToast(`Remote aktif tidak berubah: ${error.message}`, true);
    }
  });
}

async function reloadPanelAfterAdd(panel) {
  const scrollY = window.scrollY;
  const nextDocument = await fetchRoomDocument(panel.dataset.roomId);
  const updatedPanel = nextDocument.querySelector(`[data-device-panel="${panel.dataset.devicePanel}"]`);
  if (!updatedPanel) throw new Error('Panel remote terbaru tidak tersedia.');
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
      showToast('Remote berhasil ditambahkan, tetapi panel belum dapat diperbarui. Muat ulang halaman untuk melihatnya.', true);
    }
  } catch (error) {
    showToast(`Remote tidak berhasil ditambahkan: ${error.message}`, true);
  } finally {
    setPanelBusy(panel, submit, false);
  }
}

detailRoot?.addEventListener('click', (event) => {
  const control = event.target.closest('[data-control]');
  if (!control || control.disabled) return;
  const panel = control.closest('[data-device-panel]');
  if (!panel) return;
  try {
    const intent = control.dataset.delta
      ? { delta: Number(control.dataset.delta) }
      : { value: JSON.parse(control.dataset.value) };
    saveControl(panel, control, control.dataset.action, intent);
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
    saveControl(panel, control, control.dataset.action, { value: control.value });
    return;
  }
  if (control.matches('[data-control-toggle]')) {
    saveControl(panel, control, control.dataset.action, { value: control.checked });
    return;
  }
  if (control.matches('[data-control-input]')) {
    if (!control.value || !control.checkValidity()) {
      control.reportValidity();
      return;
    }
    saveControl(panel, control, control.dataset.action, { value: Number(control.value) });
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
      { value: field.value === '' ? null : Number(field.value) }
    );
    return;
  }

  const form = event.target.closest('[data-add-remote]');
  if (!form) return;
  event.preventDefault();
  addRemote(form.closest('[data-device-panel]'), form);
});
