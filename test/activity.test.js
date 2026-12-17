const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createActivityPayload, describeActivity } = require('../src/utils/activity');

function describe(category, action, before, after, value) {
  const payload = createActivityPayload(category, 'Perangkat uji', action, value, before, after);
  return describeActivity({ action, payload, remote_category: category });
}

test('AC activity describes power, temperature, mode, fan, swing, eco, and timer changes', () => {
  assert.equal(describe('AC', 'POWER', { power: false }, { power: true }, true), 'Status AC tersimpan: menyala');
  assert.equal(describe('AC', 'POWER', { power: true }, { power: false }, false), 'Status AC tersimpan: mati');
  assert.equal(describe('AC', 'SET_TEMP', { temp: 24 }, { temp: 26 }, 26), 'Setpoint suhu tersimpan: 24°C → 26°C');
  assert.equal(describe('AC', 'SET_MODE', { mode: 'COOL' }, { mode: 'DRY' }, 'DRY'), 'Mode AC diubah dari Cool menjadi Dry');
  assert.equal(describe('AC', 'SET_FAN', { fan: 'AUTO' }, { fan: 'HIGH' }, 'HIGH'), 'Kecepatan kipas diubah dari Auto menjadi High');
  assert.equal(describe('AC', 'SET_SWING', { swing: false }, { swing: true }, true), 'Swing diaktifkan');
  assert.equal(describe('AC', 'SET_ECO', { eco: true }, { eco: false }, false), 'Mode Eco dinonaktifkan');
  assert.equal(describe('AC', 'SET_TIMER', { timer: null }, { timer: 90 }, 90), 'Timer diaktifkan: 1 jam 30 menit');
  assert.equal(describe('AC', 'SET_TIMER', { timer: 90 }, { timer: null }, null), 'Timer dinonaktifkan (sebelumnya 1 jam 30 menit)');
  assert.equal(describe('AC', 'SET_TIMER', { timer: 30 }, { timer: 60 }, 60), 'Timer diubah dari 30 menit menjadi 1 jam');
});

test('projector power activity states that the saved application value is not physical confirmation', () => {
  assert.equal(describe('PROJECTOR', 'POWER', { power: false }, { power: true }, true), 'Status Proyektor tersimpan di aplikasi: menyala');
  assert.equal(
    describe('PROJECTOR', 'POWER', { power: true, blank: true }, { power: true, blank: false }, true),
    'Status Proyektor tersimpan di aplikasi: menyala'
  );
  assert.equal(describe('PROJECTOR', 'SET_VOLUME', { volume: 20 }, { volume: 30 }, 30), 'Volume proyektor diubah dari 20 menjadi 30');
  assert.equal(describe('PROJECTOR', 'SET_INPUT', { input: 'HDMI 1' }, { input: 'HDMI 2' }, 'HDMI 2'), 'Input proyektor diubah dari HDMI 1 menjadi HDMI 2');
  assert.equal(describe('PROJECTOR', 'SET_ASPECT', { aspect: '16:9' }, { aspect: '4:3' }, '4:3'), 'Rasio gambar diubah dari 16:9 menjadi 4:3');
  assert.equal(describe('PROJECTOR', 'MUTE', { muted: false }, { muted: true }, true), 'Suara proyektor dimatikan');
  assert.equal(describe('PROJECTOR', 'BLANK', { blank: false }, { blank: true }, true), 'Tampilan proyektor dikosongkan');
  assert.equal(describe('PROJECTOR', 'FREEZE', { frozen: false }, { frozen: true }, true), 'Gambar proyektor dibekukan');
  assert.equal(describe('PROJECTOR', 'ADJUST_KEYSTONE', { keystone: 0 }, { keystone: 5 }, 5), 'Keystone diubah dari 0 menjadi 5');
  assert.equal(describe('PROJECTOR', 'ADJUST_FOCUS', { focus: 0 }, { focus: -10 }, -10), 'Focus diubah dari 0 menjadi -10');
});

test('activity payload stores structured real changes and readable formatter supports legacy logs', () => {
  const payload = createActivityPayload(
    'AC',
    'AC Utama',
    'SET_TEMP',
    26,
    { power: true, temp: 24 },
    { power: true, temp: 26 }
  );
  assert.equal(payload.field, 'temperature');
  assert.equal(payload.old_value, 24);
  assert.equal(payload.new_value, 26);
  assert.equal(payload.device_name, 'AC Utama');
  assert.deepEqual(payload.changes, [{ field: 'temperature', old_value: 24, new_value: 26 }]);
  assert.equal(
    describeActivity({ action: 'POWER', payload: {}, remote_category: null }),
    'Pengaturan daya diperbarui'
  );
  assert.equal(
    describeActivity({ action: 'POWER', payload: { before: { power: false }, after: { power: true } }, remote_category: null }),
    'Status daya tersimpan: menyala'
  );
  assert.equal(describeActivity({ action: 'OLD_EVENT', payload: {} }), 'Aktivitas kontrol tersimpan');
});
