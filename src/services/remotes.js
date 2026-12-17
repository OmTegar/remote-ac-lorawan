const pool = require('../config/db');
const performance = require('../utils/performance');
const { createActivityPayload } = require('../utils/activity');

const AC_MODES = ['COOL', 'DRY', 'FAN', 'AUTO', 'HEAT'];
const FAN_SPEEDS = ['AUTO', 'LOW', 'MED', 'HIGH'];

function badRequest(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function initialState(category, room = {}) {
  if (category === 'AC') return { power: false, temp: 22, mode: 'COOL', fan: 'AUTO', swing: false, eco: false, timer: null };
  return { power: room.projector_status === 'ON' };
}

async function addRemote(roomId, deviceTypeId, label, userId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: types } = await client.query('SELECT id, category FROM device_types WHERE id = $1', [deviceTypeId]);
    if (!types[0]) throw badRequest('Tipe perangkat tidak ditemukan.');
    const category = types[0].category;
    await client.query('SELECT id FROM remotes WHERE room_id = $1 ORDER BY id FOR UPDATE', [roomId]);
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

async function activateRemote(roomId, remoteId, expectedCategory) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows: remotes } = await client.query(
      `SELECT rm.*, dt.category AS device_type_category
       FROM remotes rm
       JOIN device_types dt ON dt.id = rm.device_type_id
       WHERE rm.room_id = $1
       ORDER BY rm.id
       FOR UPDATE OF rm`,
      [roomId]
    );
    const { rows: rooms } = await client.query('SELECT id FROM rooms WHERE id = $1 FOR UPDATE', [roomId]);
    if (!rooms[0]) throw badRequest('Ruangan tidak ditemukan.');
    const remote = remotes.find((item) => item.id === remoteId);
    if (!remote) throw badRequest('Remote tidak ditemukan di ruangan ini.');
    if (remote.remote_category !== expectedCategory || remote.device_type_category !== expectedCategory) {
      throw badRequest('Kategori remote tidak sesuai dengan panel yang dipilih.');
    }

    const state = typeof remote.state === 'string' ? JSON.parse(remote.state) : remote.state;
    let summary;
    if (expectedCategory === 'AC') {
      const temperature = Number(state?.temp);
      if (!Number.isFinite(temperature) || temperature < 16 || temperature > 30) {
        throw badRequest('State remote AC tidak valid dan tidak dapat diaktifkan.');
      }
      const { rows } = await client.query(
        'UPDATE rooms SET ac_temp = $1 WHERE id = $2 RETURNING id, ac_temp, projector_status',
        [temperature, roomId]
      );
      summary = rows[0];
    } else {
      if (typeof state?.power !== 'boolean') {
        throw badRequest('State remote proyektor tidak valid dan tidak dapat diaktifkan.');
      }
      const { rows } = await client.query(
        'UPDATE rooms SET projector_status = $1 WHERE id = $2 RETURNING id, ac_temp, projector_status',
        [state.power ? 'ON' : 'OFF', roomId]
      );
      summary = rows[0];
    }

    await client.query(
      'UPDATE remotes SET is_active = FALSE WHERE room_id = $1 AND remote_category = $2',
      [roomId, expectedCategory]
    );
    const { rows: updated } = await client.query(
      'UPDATE remotes SET is_active = TRUE WHERE id = $1 RETURNING *',
      [remoteId]
    );
    await client.query('COMMIT');
    return { remote: updated[0], roomSummary: summary };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function replaceRoomRemote(roomId, deviceTypeId, expectedCategory, userId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM remotes WHERE room_id = $1 ORDER BY id FOR UPDATE', [roomId]);
    const { rows: rooms } = await client.query(
      'SELECT id, ac_temp, projector_status FROM rooms WHERE id = $1 FOR UPDATE',
      [roomId]
    );
    if (!rooms[0]) throw badRequest('Ruangan tidak ditemukan.');
    const { rows: types } = await client.query(
      'SELECT id, category, type_name, brand_model FROM device_types WHERE id = $1',
      [deviceTypeId]
    );
    const type = types[0];
    if (!type || type.category !== expectedCategory) {
      throw badRequest('Tipe remote tidak ditemukan atau kategorinya tidak sesuai.');
    }

    const { rows: existing } = await client.query(
      `SELECT rm.*, dt.type_name, dt.brand_model
       FROM remotes rm
       JOIN device_types dt ON dt.id = rm.device_type_id
       WHERE rm.room_id = $1 AND rm.device_type_id = $2 AND rm.remote_category = $3
       ORDER BY rm.is_active DESC, rm.id
       LIMIT 1`,
      [roomId, deviceTypeId, expectedCategory]
    );

    let remote = existing[0];
    let created = false;
    if (!remote) {
      const state = expectedCategory === 'AC'
        ? {
          ...initialState('AC'),
          temp: Number(rooms[0].ac_temp) >= 16 && Number(rooms[0].ac_temp) <= 30
            ? Number(rooms[0].ac_temp)
            : 22
        }
        : initialState('PROJECTOR', rooms[0]);
      const label = type.brand_model || type.type_name;
      const { rows } = await client.query(
        `INSERT INTO remotes (room_id, device_type_id, remote_category, label, is_active, state, created_by)
         VALUES ($1, $2, $3, $4, FALSE, $5, $6)
         RETURNING *`,
        [roomId, deviceTypeId, expectedCategory, label, JSON.stringify(state), userId]
      );
      remote = { ...rows[0], type_name: type.type_name, brand_model: type.brand_model };
      created = true;
    }

    const state = typeof remote.state === 'string' ? JSON.parse(remote.state) : remote.state;
    let roomSummary;
    if (expectedCategory === 'AC') {
      const temperature = Number(state?.temp);
      if (!Number.isFinite(temperature) || temperature < 16 || temperature > 30) {
        throw badRequest('State remote AC tidak valid dan tidak dapat diaktifkan.');
      }
      const { rows } = await client.query(
        'UPDATE rooms SET ac_temp = $1 WHERE id = $2 RETURNING id, ac_temp, projector_status',
        [temperature, roomId]
      );
      roomSummary = rows[0];
    } else {
      if (typeof state?.power !== 'boolean') {
        throw badRequest('State remote proyektor tidak valid dan tidak dapat diaktifkan.');
      }
      const { rows } = await client.query(
        'UPDATE rooms SET projector_status = $1 WHERE id = $2 RETURNING id, ac_temp, projector_status',
        [state.power ? 'ON' : 'OFF', roomId]
      );
      roomSummary = rows[0];
    }

    await client.query(
      'UPDATE remotes SET is_active = FALSE WHERE room_id = $1 AND remote_category = $2 AND is_active = TRUE',
      [roomId, expectedCategory]
    );
    const { rows: activated } = await client.query(
      'UPDATE remotes SET is_active = TRUE WHERE id = $1 RETURNING *',
      [remote.id]
    );
    await client.query('COMMIT');
    return {
      remote: { ...activated[0], type_name: remote.type_name, brand_model: remote.brand_model },
      roomSummary,
      created
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

function applyControl(category, current, action, value) {
  const state = { ...current };
  if (category !== 'AC' && category !== 'PROJECTOR') {
    throw badRequest('Kategori remote tidak didukung.');
  }
  if (action === 'POWER') {
    if (typeof value !== 'boolean') throw badRequest('POWER membutuhkan nilai boolean.');
    state.power = value;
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
  } else throw badRequest('Remote proyektor hanya mendukung aksi ON dan OFF.');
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

module.exports = { addRemote, activateRemote, replaceRoomRemote, controlRemote, applyControl };
