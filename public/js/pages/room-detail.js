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
    updateControlValues(panel, getRemoteState(panel), action);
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
  const isActive = panel.dataset.remoteActive === 'true';
  if (category === 'AC' && (!action || action === 'POWER') && power) {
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
      if (down) down.disabled = !isActive || temperature <= 16;
      if (up) up.disabled = !isActive || temperature >= 30;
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
    const turnOn = panel.querySelector('[data-projector-power="ON"]');
    const turnOff = panel.querySelector('[data-projector-power="OFF"]');
    const status = panel.querySelector('[data-projector-state]');
    if ((!action || action === 'POWER') && turnOn && turnOff) {
      turnOn.disabled = !isActive || Boolean(state.power);
      turnOff.disabled = !isActive || !state.power;
      if (status) status.textContent = `Status tersimpan di aplikasi: ${state.power ? 'ON' : 'OFF'}`;
    }
    const summary = detailRoot.querySelector('[data-projector-summary]');
    if ((!action || action === 'POWER') && summary && panel.dataset.currentRemoteId) {
      summary.textContent = state.power ? 'ON' : 'OFF';
    }
  }
}

function setRemoteAvailability(panel, isActive) {
  panel.querySelectorAll(
    '[data-control], [data-control-select], [data-control-toggle], [data-control-input], [data-control-form] input, [data-control-form] button'
  ).forEach((control) => {
    control.disabled = !isActive;
  });
}

function applyRemote(panel, remote, action = null) {
  const state = typeof remote.state === 'string' ? JSON.parse(remote.state) : remote.state;
  panel.dataset.currentRemoteId = remote.is_active ? String(remote.id) : '';
  panel.dataset.currentDeviceTypeId = String(remote.device_type_id || '');
  panel.dataset.remoteActive = String(Boolean(remote.is_active));
  panel.dataset.currentState = JSON.stringify(state);
  if (remote.is_active) panel.querySelector('[data-remote-empty]')?.remove();
  const selector = panel.querySelector('[data-replacement-type]');
  if (!action) {
    if (selector) selector.value = String(remote.device_type_id || '');
    selector?.querySelectorAll('option').forEach((option) => {
      if (option.dataset.label) {
        option.textContent = `${option.dataset.label}${option.value === String(remote.device_type_id) ? ' · sedang digunakan' : ''}`;
      }
    });
    const selectedOption = selector?.selectedOptions[0];
    const label = panel.querySelector('[data-remote-label]');
    const description = panel.querySelector('[data-remote-description]');
    if (label && (selectedOption?.dataset.label || remote.label)) {
      label.textContent = selectedOption?.dataset.label || remote.label;
    }
    if (description && (selectedOption?.dataset.description || remote.type_name)) {
      description.textContent = selectedOption?.dataset.description || [remote.type_name, remote.brand_model].filter(Boolean).join(' · ');
    }
    const remoteStatus = panel.querySelector('[data-remote-status]');
    if (remoteStatus) {
      remoteStatus.textContent = remote.is_active
        ? 'Remote aktif'
        : remote.id ? 'Remote tersimpan' : 'Belum ada remote aktif';
    }
    panel.querySelectorAll('[data-remote-id]').forEach((control) => {
      control.dataset.remoteId = remote.id ? String(remote.id) : '';
    });
  }
  setRemoteAvailability(panel, Boolean(remote.is_active));
  updateControlValues(panel, state, action);
}

function snapshotRemote(panel) {
  return {
    id: panel.dataset.currentRemoteId,
    device_type_id: panel.dataset.currentDeviceTypeId,
    label: panel.querySelector('[data-remote-label]')?.textContent || '',
    type_name: panel.querySelector('[data-remote-description]')?.textContent || '',
    remote_category: panel.dataset.devicePanel,
    is_active: panel.dataset.remoteActive === 'true',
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

function actionMessage(action) {
  const messages = {
    POWER: 'Status daya',
    SET_TEMP: 'Setpoint suhu',
    SET_MODE: 'Mode AC',
    SET_FAN: 'Kecepatan kipas',
    SET_SWING: 'Swing',
    SET_ECO: 'Mode hemat energi',
    SET_TIMER: 'Timer'
  };
  return messages[action] || 'Perubahan';
}

function saveControl(panel, source, action, intent) {
  if (!panel?.dataset.currentRemoteId || panel.dataset.remoteActive !== 'true') return Promise.resolve();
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
        ? panel.dataset.devicePanel === 'PROJECTOR'
          ? 'Perubahan status proyektor tersimpan di aplikasi; kondisi fisik belum dapat dikonfirmasi.'
          : `${actionMessage(action)} berhasil disimpan di aplikasi.`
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

function replaceRemote(panel, form) {
  const selector = form.querySelector('[data-replacement-type]');
  const deviceTypeId = Number(selector?.value);
  if (!Number.isInteger(deviceTypeId) || deviceTypeId < 1) {
    showToast('Pilih tipe remote yang ingin digunakan.', true);
    return Promise.resolve();
  }
  if (String(deviceTypeId) === panel.dataset.currentDeviceTypeId) {
    showToast('Remote ini sudah sedang digunakan.');
    return Promise.resolve();
  }
  return enqueuePanelOperation(panel, form.querySelector('[data-replacement-submit]'), async () => {
    const before = snapshotRemote(panel);
    try {
      const result = await requestApi(
        `/api/rooms/${encodeURIComponent(panel.dataset.roomId)}/remotes/replace`,
        {
          method: 'PATCH',
          body: JSON.stringify({ category: panel.dataset.devicePanel, device_type_id: deviceTypeId })
        }
      );
      applyRemote(panel, result.remote);
      showToast(result.created
        ? 'Remote baru dari katalog berhasil dipilih untuk ruangan ini.'
        : 'Remote yang dipilih berhasil diaktifkan kembali.');
    } catch (error) {
      applyRemote(panel, before);
      selector.value = before.device_type_id || '';
      showToast(`Remote aktif tidak berubah: ${error.message}`, true);
    }
  });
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
  const replacementForm = event.target.closest('[data-remote-replacement]');
  if (replacementForm) {
    event.preventDefault();
    const panel = replacementForm.closest('[data-device-panel]');
    replaceRemote(panel, replacementForm);
    return;
  }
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

});
