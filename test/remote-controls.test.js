process.env.DATABASE_URL ||= 'postgresql://test:test@localhost/test';
const { after, test } = require('node:test');
const assert = require('node:assert/strict');
const pool = require('../src/config/db');
const { applyControl } = require('../src/services/remotes');

after(() => pool.end());

test('AC controls accept supported setpoints and preserve other state', () => {
  const state = applyControl('AC', { power: false, temp: 22, mode: 'COOL' }, 'SET_TEMP', 25);
  assert.equal(state.temp, 25);
  assert.equal(state.power, false);
});

test('AC setpoint is restricted to 16-30 degrees', () => {
  assert.throws(() => applyControl('AC', { temp: 22 }, 'SET_TEMP', 31), { status: 400 });
  assert.throws(() => applyControl('AC', { temp: 22 }, 'SET_TEMP', 15), { status: 400 });
});

test('device categories reject controls they do not support', () => {
  assert.throws(() => applyControl('PROJECTOR', { power: false }, 'SET_TEMP', 22), { status: 400 });
  assert.throws(() => applyControl('AC', { power: false }, 'SET_INPUT', 'HDMI 1'), { status: 400 });
});

test('projector input and volume enforce supported values', () => {
  const state = applyControl('PROJECTOR', { input: 'HDMI 1', volume: 10 }, 'SET_INPUT', 'USB-C');
  assert.equal(state.input, 'USB-C');
  assert.throws(() => applyControl('PROJECTOR', { volume: 10 }, 'SET_VOLUME', 101), { status: 400 });
});

test('projector freeze and blank states are independent', () => {
  const state = applyControl('PROJECTOR', { blank: false, frozen: false }, 'FREEZE', true);
  assert.equal(state.frozen, true);
  assert.equal(state.blank, false);
});
