const pool = require('../config/db');
const { timedPoolQuery } = require('../utils/performance');

async function listRooms() {
  const { rows } = await pool.query(`
    SELECT r.*,
      COALESCE((SELECT json_agg(json_build_object('id', rm.id, 'category', rm.remote_category, 'label', rm.label, 'is_active', rm.is_active)
        ORDER BY rm.remote_category, rm.id) FROM remotes rm WHERE rm.room_id = r.id), '[]'::json) AS remotes
    FROM rooms r ORDER BY r.name
  `);
  return rows;
}

async function getRoom(id) {
  const { rows } = await timedPoolQuery(pool, 'room.detail.room', 'SELECT * FROM rooms WHERE id = $1', [id]);
  if (!rows[0]) return null;
  const room = rows[0];
  const [remotes, telemetry, logs] = await Promise.all([
    timedPoolQuery(pool, 'room.detail.remotes', `SELECT rm.*, dt.type_name, dt.brand_model, dt.capabilities
      FROM remotes rm JOIN device_types dt ON dt.id = rm.device_type_id
      WHERE rm.room_id = $1 ORDER BY rm.remote_category, rm.is_active DESC, rm.id`, [id]),
    timedPoolQuery(pool, 'room.detail.telemetry', 'SELECT * FROM telemetry_logs WHERE room_id = $1 ORDER BY recorded_at DESC LIMIT 12', [id]),
    timedPoolQuery(pool, 'room.detail.activity', `SELECT cl.*, u.name AS user_name, rm.label AS remote_label, rm.remote_category
      FROM control_logs cl LEFT JOIN users u ON u.id = cl.user_id LEFT JOIN remotes rm ON rm.id = cl.remote_id
      WHERE cl.room_id = $1 ORDER BY cl.created_at DESC LIMIT 12`, [id])
  ]);
  return { ...room, remotes: remotes.rows, telemetry: telemetry.rows, logs: logs.rows };
}

async function createRoom(input) {
  const { rows } = await pool.query(
    'INSERT INTO rooms (code, name, floor_or_location) VALUES ($1, $2, $3) RETURNING *',
    [input.code, input.name, input.floor_or_location || null]
  );
  return rows[0];
}

module.exports = { listRooms, getRoom, createRoom };
