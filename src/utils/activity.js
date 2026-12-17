const ACTION_FIELDS = {
  POWER: { field: 'power', key: 'power' },
  SET_TEMP: { field: 'temperature', key: 'temp' },
  SET_MODE: { field: 'mode', key: 'mode' },
  SET_FAN: { field: 'fan_speed', key: 'fan' },
  SET_SWING: { field: 'swing', key: 'swing' },
  SET_ECO: { field: 'eco', key: 'eco' },
  SET_TIMER: { field: 'timer', key: 'timer' },
  SET_INPUT: { field: 'input_source', key: 'input' },
  SET_VOLUME: { field: 'volume', key: 'volume' },
  MUTE: { field: 'muted', key: 'muted' },
  BLANK: { field: 'blank', key: 'blank' },
  FREEZE: { field: 'frozen', key: 'frozen' },
  SET_ASPECT: { field: 'aspect_ratio', key: 'aspect' },
  ADJUST_KEYSTONE: { field: 'keystone', key: 'keystone' },
  ADJUST_FOCUS: { field: 'focus', key: 'focus' }
};

const STATE_FIELDS = Object.fromEntries(
  Object.entries(ACTION_FIELDS).map(([action, mapping]) => [mapping.key, mapping.field])
);

const MODE_LABELS = {
  COOL: 'Cool',
  DRY: 'Dry',
  FAN: 'Fan',
  AUTO: 'Auto',
  HEAT: 'Heat',
  LOW: 'Low',
  MED: 'Medium',
  HIGH: 'High'
};

function createActivityPayload(category, deviceName, action, value, before, after) {
  const mapping = ACTION_FIELDS[action];
  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  const changes = [...keys]
    .filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key]))
    .map((key) => ({
      field: STATE_FIELDS[key] || key,
      old_value: before[key] ?? null,
      new_value: after[key] ?? null
    }));

  return {
    value,
    before,
    after,
    field: mapping?.field || action.toLowerCase(),
    old_value: mapping ? before[mapping.key] ?? null : null,
    new_value: mapping ? after[mapping.key] ?? null : null,
    changes,
    device_name: deviceName,
    device_category: category
  };
}

function parsePayload(value) {
  if (!value || typeof value !== 'string') return value || {};
  try {
    return JSON.parse(value);
  } catch {
    return {};
  }
}

function formatMode(value) {
  return MODE_LABELS[value] || String(value);
}

function formatDuration(value) {
  const minutes = Number(value);
  if (!Number.isFinite(minutes)) return String(value);
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  if (hours && remainder) return `${hours} jam ${remainder} menit`;
  if (hours) return `${hours} jam`;
  return `${remainder} menit`;
}

function oldAndNew(payload, mapping) {
  const hasExplicitValues = Object.hasOwn(payload, 'old_value') && Object.hasOwn(payload, 'new_value');
  if (hasExplicitValues) return [payload.old_value, payload.new_value];
  return [payload.before?.[mapping.key], payload.after?.[mapping.key]];
}

function describeActivity(activity) {
  const action = activity.action;
  const payload = parsePayload(activity.payload);
  const category = activity.remote_category || payload.device_category;
  const mapping = ACTION_FIELDS[action];
  const [oldValue, newValue] = mapping ? oldAndNew(payload, mapping) : [];
  const hasValues = mapping
    && oldValue !== undefined
    && newValue !== undefined;
  const changed = hasValues && JSON.stringify(oldValue) !== JSON.stringify(newValue);

  if (action === 'POWER' && typeof newValue === 'boolean') {
    const device = category === 'PROJECTOR'
      ? 'Proyektor'
      : category === 'AC' ? 'AC' : 'daya';
    const restoredDisplay = category === 'PROJECTOR'
      && payload.changes?.some((change) => change.field === 'blank' && change.old_value === true && change.new_value === false);
    return `Status ${device} tersimpan: ${newValue ? 'menyala' : 'mati'}${restoredDisplay ? '; tampilan dipulihkan' : ''}`;
  }
  if (action === 'SET_TEMP' && hasValues) {
    return changed
      ? `Setpoint suhu tersimpan: ${oldValue}°C → ${newValue}°C`
      : `Setpoint suhu tersimpan: ${newValue}°C`;
  }
  if (action === 'SET_MODE' && hasValues) {
    return changed
      ? `Mode AC diubah dari ${formatMode(oldValue)} menjadi ${formatMode(newValue)}`
      : `Mode AC tersimpan: ${formatMode(newValue)}`;
  }
  if (action === 'SET_FAN' && hasValues) {
    return changed
      ? `Kecepatan kipas diubah dari ${formatMode(oldValue)} menjadi ${formatMode(newValue)}`
      : `Kecepatan kipas tersimpan: ${formatMode(newValue)}`;
  }
  if (action === 'SET_SWING' && typeof newValue === 'boolean') {
    return `Swing ${newValue ? 'diaktifkan' : 'dinonaktifkan'}`;
  }
  if (action === 'SET_ECO' && typeof newValue === 'boolean') {
    return `Mode Eco ${newValue ? 'diaktifkan' : 'dinonaktifkan'}`;
  }
  if (action === 'SET_TIMER' && hasValues) {
    if (oldValue === null && newValue === null) return 'Timer nonaktif';
    if (oldValue === null && newValue !== null) return `Timer diaktifkan: ${formatDuration(newValue)}`;
    if (newValue === null && oldValue !== null) return `Timer dinonaktifkan (sebelumnya ${formatDuration(oldValue)})`;
    return changed
      ? `Timer diubah dari ${formatDuration(oldValue)} menjadi ${formatDuration(newValue)}`
      : `Timer tersimpan: ${formatDuration(newValue)}`;
  }
  if (action === 'SET_VOLUME' && hasValues) {
    return changed
      ? `Volume proyektor diubah dari ${oldValue} menjadi ${newValue}`
      : `Volume proyektor tersimpan: ${newValue}`;
  }
  if (action === 'SET_INPUT' && hasValues) {
    return changed
      ? `Input proyektor diubah dari ${oldValue} menjadi ${newValue}`
      : `Input proyektor tersimpan: ${newValue}`;
  }
  if (action === 'SET_ASPECT' && hasValues) {
    return changed
      ? `Rasio gambar diubah dari ${oldValue} menjadi ${newValue}`
      : `Rasio gambar tersimpan: ${newValue}`;
  }
  if (action === 'MUTE' && typeof newValue === 'boolean') {
    return `Suara proyektor ${newValue ? 'dimatikan' : 'dinyalakan'}`;
  }
  if (action === 'BLANK' && typeof newValue === 'boolean') {
    return `Tampilan proyektor ${newValue ? 'dikosongkan' : 'dipulihkan'}`;
  }
  if (action === 'FREEZE' && typeof newValue === 'boolean') {
    return `Gambar proyektor ${newValue ? 'dibekukan' : 'dilanjutkan'}`;
  }
  if (action === 'ADJUST_KEYSTONE' && hasValues) {
    return `Keystone diubah dari ${oldValue} menjadi ${newValue}`;
  }
  if (action === 'ADJUST_FOCUS' && hasValues) {
    return `Focus diubah dari ${oldValue} menjadi ${newValue}`;
  }

  const legacyDescriptions = {
    POWER: 'Pengaturan daya diperbarui',
    SET_TEMP: 'Pengaturan setpoint suhu diperbarui',
    SET_MODE: 'Pengaturan mode AC diperbarui',
    SET_FAN: 'Pengaturan kecepatan kipas diperbarui',
    SET_SWING: 'Pengaturan swing diperbarui',
    SET_ECO: 'Pengaturan mode Eco diperbarui',
    SET_TIMER: 'Pengaturan timer diperbarui',
    SET_INPUT: 'Pengaturan input proyektor diperbarui',
    SET_VOLUME: 'Pengaturan volume proyektor diperbarui',
    MUTE: 'Pengaturan suara proyektor diperbarui',
    BLANK: 'Pengaturan tampilan proyektor diperbarui',
    FREEZE: 'Pengaturan gambar proyektor diperbarui',
    SET_ASPECT: 'Pengaturan rasio gambar diperbarui',
    ADJUST_KEYSTONE: 'Pengaturan keystone diperbarui',
    ADJUST_FOCUS: 'Pengaturan focus diperbarui'
  };
  return legacyDescriptions[action] || 'Aktivitas kontrol tersimpan';
}

module.exports = { createActivityPayload, describeActivity };
