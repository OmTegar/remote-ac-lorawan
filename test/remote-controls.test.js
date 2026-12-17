process.env.DATABASE_URL ||= 'postgresql://test:test@localhost/test';
const { after, test } = require('node:test');
const assert = require('node:assert/strict');
const pool = require('../src/config/db');
const { applyControl } = require('../src/services/remotes');
const schemas = require('../src/validators/schemas');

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

test('all existing AC controls still update their saved state', () => {
  let state = { power: false, temp: 22, mode: 'COOL', fan: 'AUTO', swing: false, eco: false, timer: null };
  state = applyControl('AC', state, 'POWER', true);
  state = applyControl('AC', state, 'SET_TEMP', 24);
  state = applyControl('AC', state, 'SET_MODE', 'DRY');
  state = applyControl('AC', state, 'SET_FAN', 'HIGH');
  state = applyControl('AC', state, 'SET_SWING', true);
  state = applyControl('AC', state, 'SET_ECO', true);
  state = applyControl('AC', state, 'SET_TIMER', 60);
  assert.deepEqual(state, {
    power: true,
    temp: 24,
    mode: 'DRY',
    fan: 'HIGH',
    swing: true,
    eco: true,
    timer: 60
  });
  assert.throws(() => applyControl('AC', state, 'SET_TIMER', 1441), { status: 400 });
});

test('device categories reject controls they do not support', () => {
  assert.throws(() => applyControl('PROJECTOR', { power: false }, 'SET_TEMP', 22), { status: 400 });
  assert.throws(() => applyControl('AC', { power: false }, 'SET_INPUT', 'HDMI 1'), { status: 400 });
});

test('projector accepts only ON/OFF and preserves legacy state fields', () => {
  const offState = { power: false, blank: true, input: 'HDMI 1' };
  const onState = applyControl('PROJECTOR', offState, 'POWER', true);
  assert.deepEqual(onState, { power: true, blank: true, input: 'HDMI 1' });
  assert.equal(applyControl('PROJECTOR', onState, 'POWER', false).power, false);
});

test('projector-specific legacy actions are rejected by both API schema and service', () => {
  for (const action of [
    'SET_INPUT', 'SET_VOLUME', 'MUTE', 'BLANK', 'FREEZE', 'SET_ASPECT',
    'ADJUST_KEYSTONE', 'ADJUST_FOCUS'
  ]) {
    assert.equal(schemas.control.safeParse({ action, value: true }).success, false, `${action} must fail validation`);
    assert.throws(() => applyControl('PROJECTOR', { power: false }, action, true), { status: 400 });
  }
});

test('AC action schema remains available', () => {
  for (const action of [
    'POWER', 'SET_TEMP', 'SET_MODE', 'SET_FAN', 'SET_SWING', 'SET_ECO', 'SET_TIMER'
  ]) {
    assert.equal(schemas.control.safeParse({ action, value: true }).success, true, `${action} remains supported`);
  }
});
