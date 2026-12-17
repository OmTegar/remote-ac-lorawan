const pool = require('../config/db');
const performance = require('../utils/performance');
const { createActivityPayload } = require('../utils/activity');

const AC_MODES = ['COOL', 'DRY', 'FAN', 'AUTO', 'HEAT'];
const FAN_SPEEDS = ['AUTO', 'LOW', 'MED', 'HIGH'];
const INPUTS = ['HDMI 1', 'HDMI 2', 'VGA', 'USB-C', 'WIRELESS'];
const ASPECTS = ['16:9', '4:3', 'AUTO'];

function badRequest(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function initialState(category, room = {}) {
  if (category === 'AC') return { power: false, temp: 22, mode: 'COOL', fan: 'AUTO', swing: false, eco: false, timer: null };
  return { power: room.projector_status === 'ON', input: 'HDMI 1', volume: 15, muted: false, blank: false, frozen: false, aspect: '16:9', keystone: 0, focus: 0 };
}

async function addRemote(roomId, deviceTypeId, label, userId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: types } = await client.query('SELECT id, category FROM device_types WHERE id = $1', [deviceTypeId]);
    if (!types[0]) throw badRequest('Tipe perangkat tidak ditemukan.');
    const category = types[0].category;
    const { rows: rooms } = await client.query('SELECT id, ac_temp, projector_status FROM rooms WHERE id = $1 FOR UPDATE', [roomId]);
    if (!rooms[0]) throw badRequest('Ruangan tidak ditemukan.');
    await client.query('UPDATE remotes SET is_active = FALSE WHERE room_id = $1 AND remote_category = $2', [roomId, category]);
    const { rows } = await client.query(
      `INSERT INTO remotes (room_id, device_type_id, remote_category, label, is_active, state, created_by)
       VALUES ($1, $2, $3, $4, TRUE, $5, $6) RETURNING *`,
      [roomId, deviceTypeId, category, label, JSON.stringify(category === 'AC' ? { ...initialState(category), temp: Number(rooms[0].ac_temp) || 22 } : initialState(category, rooms[0])), userId]
    );
    await client.query('COMMIT');
    return rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function activateRemote(roomId, remoteId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: rooms } = await client.query('SELECT id FROM rooms WHERE id = $1 FOR UPDATE', [roomId]);
    if (!rooms[0]) throw badRequest('Ruangan tidak ditemukan.');
    const { rows } = await client.query('SELECT * FROM remotes WHERE id = $1 AND room_id = $2 FOR UPDATE', [remoteId, roomId]);
    if (!rows[0]) throw badRequest('Remote tidak ditemukan di ruangan ini.');
    await client.query('UPDATE remotes SET is_active = FALSE WHERE room_id = $1 AND remote_category = $2', [roomId, rows[0].remote_category]);
    const { rows: updated } = await client.query('UPDATE remotes SET is_active = TRUE WHERE id = $1 RETURNING *', [remoteId]);
    await client.query('COMMIT');
    return updated[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

function applyControl(category, current, action, value) {
  const state = { ...current };
  if (action === 'POWER') {
    if (typeof value !== 'boolean') throw badRequest('POWER membutuhkan nilai boolean.');
    state.power = value;
    if (category === 'PROJECTOR' && value) state.blank = false;
  } else if (category === 'AC') {
    if (action === 'SET_TEMP') {
      if (!Number.isFinite(Number(value)) || Number(value) < 16 || Number(value) > 30) throw badRequest('Setpoint AC harus berada di antara 16°C dan 30°C.');
      state.temp = Number(value);
    } else if (action === 'SET_MODE') {
      if (!AC_MODES.includes(value)) throw badRequest('Mode AC tidak didukung.');
      state.mode = value;
    } else if (action === 'SET_FAN') {
      if (!FAN_SPEEDS.includes(value)) throw badRequest('Kecepatan kipas tidak didukung.');
      state.fan = value;
    } else if (action === 'SET_SWING' || action === 'SET_ECO') {
      if (typeof value !== 'boolean') throw badRequest('Nilai aksi harus boolean.');
      state[action === 'SET_SWING' ? 'swing' : 'eco'] = value;
    } else if (action === 'SET_TIMER') {
      if (value !== null && (!Number.isInteger(value) || value < 0 || value > 1440)) throw badRequest('Timer harus 0-1440 menit atau null.');
      state.timer = value;
    } else throw badRequest('Aksi tersebut tidak berlaku untuk remote AC.');
  } else {
    if (action === 'SET_INPUT') {
      if (!INPUTS.includes(value)) throw badRequest('Sumber input tidak didukung.');
      state.input = value;
    } else if (action === 'SET_VOLUME') {
      if (!Number.isInteger(value) || value < 0 || value > 100) throw badRequest('Volume harus 0-100.');
      state.volume = value;
    } else if (action === 'MUTE' || action === 'BLANK') {
      if (typeof value !== 'boolean') throw badRequest('Nilai aksi harus boolean.');
      state[action === 'MUTE' ? 'muted' : 'blank'] = value;
    } else if (action === 'FREEZE') {
      if (typeof value !== 'boolean') throw badRequest('Nilai aksi harus boolean.');
      state.frozen = value;
    } else if (action === 'SET_ASPECT') {
      if (!ASPECTS.includes(value)) throw badRequest('Aspect ratio tidak didukung.');
      state.aspect = value;
    } else if (action === 'ADJUST_KEYSTONE' || action === 'ADJUST_FOCUS') {
      const limit = action === 'ADJUST_KEYSTONE' ? 50 : 100;
      if (!Number.isInteger(value) || value < -limit || value > limit) throw badRequest(`Nilai harus berada di antara -${limit} dan ${limit}.`);
      state[action === 'ADJUST_KEYSTONE' ? 'keystone' : 'focus'] = value;
    } else throw badRequest('Aksi tersebut tidak berlaku untuk remote proyektor.');
  }
  return state;
}

async function controlRemote(remoteId, userId, action, value) {
  const acquisitionStartedAt = performance.isEnabled() ? process.hrtime.bigint() : null;
  let client;
  try {
    client = await pool.connect();
  } finally {
    if (acquisitionStartedAt) {
      performance.recordPoolAcquire(pool, 'remote.control', performance.elapsedMilliseconds(acquisitionStartedAt));
    }
  }
  const query = (label, sql, values = []) => performance.timedClientQuery(client, pool, label, sql, values);
  try {
    await query('remote.control.begin', 'BEGIN');
    const { rows } = await query('remote.control.lock_remote', 'SELECT * FROM remotes WHERE id = $1 FOR UPDATE', [remoteId]);
    const remote = rows[0];
    if (!remote) throw badRequest('Remote tidak ditemukan.');
    if (!remote.is_active) throw badRequest('Pilih remote aktif sebelum mengirim perintah.');
    const previousState = remote.state;
    const state = applyControl(remote.remote_category, previousState, action, value);
    const payload = createActivityPayload(remote.remote_category, remote.label, action, value, previousState, state);
    if (payload.changes.length === 0) {
      await query('remote.control.commit', 'COMMIT');
      return { remote, activity: null };
    }
    const { rows: updated } = await query('remote.control.update_remote', 'UPDATE remotes SET state = $1 WHERE id = $2 RETURNING *', [JSON.stringify(state), remoteId]);
    if (remote.remote_category === 'AC' && action === 'SET_TEMP') {
      await query('remote.control.update_room_temperature', 'UPDATE rooms SET ac_temp = $1 WHERE id = $2', [state.temp, remote.room_id]);
    }
    if (remote.remote_category === 'PROJECTOR' && action === 'POWER') {
      await query('remote.control.update_room_projector', 'UPDATE rooms SET projector_status = $1 WHERE id = $2', [state.power ? 'ON' : 'OFF', remote.room_id]);
    }
    const { rows: activities } = await query(
      'remote.control.insert_activity',
      'INSERT INTO control_logs (room_id, remote_id, user_id, action, payload) VALUES ($1, $2, $3, $4, $5) RETURNING id, action, payload, created_at',
      [remote.room_id, remoteId, userId, action, JSON.stringify(payload)]
    );
    await query('remote.control.commit', 'COMMIT');
    return { remote: updated[0], activity: activities[0] };
  } catch (error) {
    await query('remote.control.rollback', 'ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

module.exports = { addRemote, activateRemote, controlRemote, applyControl };
