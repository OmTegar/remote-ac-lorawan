require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const { ensureRoomRemote } = require('./seedRemotes');

const adminPassword = process.env.DEMO_ADMIN_PASSWORD;
const userPassword = process.env.DEMO_USER_PASSWORD;
if (process.env.NODE_ENV === 'production' && (!adminPassword || !userPassword)) {
  throw new Error('Set DEMO_ADMIN_PASSWORD and DEMO_USER_PASSWORD before seeding production.');
}

const rooms = [
  { code: 'R-101', name: 'Ruang Rapat Merapi', location: 'Lantai 1 · Sayap Barat', roomTemp: 24.6, acTemp: 22, projector: 'ON' },
  { code: 'R-204', name: 'Studio Kolaborasi', location: 'Lantai 2 · Utara', roomTemp: 26.1, acTemp: 23, projector: 'OFF' },
  { code: 'AUD-01', name: 'Auditorium Cendana', location: 'Lantai Dasar · Blok C', roomTemp: 23.8, acTemp: 21, projector: 'STANDBY' }
];

const deviceTypes = [
  { category: 'AC', type_name: 'Split Wall', brand_model: 'Daikin Sensira', capabilities: { modes: ['COOL', 'DRY', 'FAN', 'AUTO', 'HEAT'], fan: ['AUTO', 'LOW', 'MED', 'HIGH'], swing: true, eco: true } },
  { category: 'AC', type_name: 'Cassette', brand_model: 'Mitsubishi SLZ', capabilities: { modes: ['COOL', 'DRY', 'FAN', 'AUTO'], fan: ['AUTO', 'LOW', 'MED', 'HIGH'], swing: true, eco: true } },
  { category: 'AC', type_name: 'Standing Floor', brand_model: 'LG Dual Inverter', capabilities: { modes: ['COOL', 'DRY', 'FAN', 'AUTO'], fan: ['AUTO', 'LOW', 'MED', 'HIGH'], swing: true } },
  { category: 'AC', type_name: 'VRV / VRF', brand_model: 'Daikin VRV IV', capabilities: { modes: ['COOL', 'DRY', 'FAN', 'AUTO', 'HEAT'], fan: ['AUTO', 'LOW', 'MED', 'HIGH'], swing: true, eco: true } },
  { category: 'PROJECTOR', type_name: 'Standard Throw', brand_model: 'Epson EB-FH52', capabilities: { inputs: ['HDMI 1', 'HDMI 2', 'VGA', 'WIRELESS'], speaker: true, freeze: true, blank: true, aspects: ['16:9', '4:3', 'AUTO'] } },
  { category: 'PROJECTOR', type_name: 'Short Throw', brand_model: 'BenQ MW632ST', capabilities: { inputs: ['HDMI 1', 'HDMI 2', 'VGA'], speaker: true, freeze: true, blank: true, aspects: ['16:9', '4:3', 'AUTO'] } },
  { category: 'PROJECTOR', type_name: 'Ultra Short Throw', brand_model: 'Epson EB-810E', capabilities: { inputs: ['HDMI 1', 'HDMI 2', 'USB-C', 'WIRELESS'], speaker: true, freeze: true, blank: true, aspects: ['16:9', '4:3', 'AUTO'] } },
  { category: 'PROJECTOR', type_name: 'Laser', brand_model: 'Panasonic PT-VMZ', capabilities: { inputs: ['HDMI 1', 'HDMI 2', 'VGA', 'USB-C', 'WIRELESS'], speaker: true, freeze: true, blank: true, aspects: ['16:9', '4:3', 'AUTO'] } }
];

const stateFor = (category, room) => category === 'AC'
  ? { power: true, temp: room.acTemp, mode: 'COOL', fan: 'AUTO', swing: true, eco: false, timer: null }
  : { power: room.projector === 'ON' };

function parseRemoteState(remote) {
  return typeof remote.state === 'string' ? JSON.parse(remote.state) : remote.state;
}

async function run() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const adminHash = await bcrypt.hash(adminPassword || 'Admin123!', 12);
    const userHash = await bcrypt.hash(userPassword || 'User123!', 12);
    const demoUsers = [
      ['Administrator', 'admin', 'admin@remote.local', adminHash, 'admin'],
      ['Demo Operator', 'operator', 'user@remote.local', userHash, 'user']
    ];
    const userIds = {};
    for (const [name, username, email, passwordHash, usertype] of demoUsers) {
      const { rows } = await client.query(`
        INSERT INTO users (name, username, email, password_hash, usertype)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (username) DO UPDATE SET name = EXCLUDED.name, email = EXCLUDED.email,
          password_hash = EXCLUDED.password_hash, usertype = EXCLUDED.usertype, is_active = TRUE
        RETURNING id
      `, [name, username, email, passwordHash, usertype]);
      userIds[username] = rows[0].id;
    }

    const typeIds = {};
    for (const type of deviceTypes) {
      const { rows } = await client.query(`
        INSERT INTO device_types (category, type_name, brand_model, capabilities)
        VALUES ($1, $2, $3, $4)
        ON CONFLICT (category, type_name, brand_model) DO UPDATE SET capabilities = EXCLUDED.capabilities
        RETURNING id
      `, [type.category, type.type_name, type.brand_model, JSON.stringify(type.capabilities)]);
      typeIds[`${type.category}:${type.type_name}`] = rows[0].id;
    }

    for (let roomIndex = 0; roomIndex < rooms.length; roomIndex += 1) {
      const room = rooms[roomIndex];
      const { rows } = await client.query(`
        INSERT INTO rooms (code, name, floor_or_location, room_temp, ac_temp, projector_status, last_telemetry_at)
        VALUES ($1, $2, $3, $4, $5, $6, NOW())
        ON CONFLICT (code) DO UPDATE SET name = EXCLUDED.name, floor_or_location = EXCLUDED.floor_or_location,
          room_temp = EXCLUDED.room_temp, ac_temp = EXCLUDED.ac_temp, projector_status = EXCLUDED.projector_status,
          last_telemetry_at = NOW()
        RETURNING id
      `, [room.code, room.name, room.location, room.roomTemp, room.acTemp, room.projector]);
      const roomId = rows[0].id;
      const acType = deviceTypes[roomIndex % 4];
      const projectorType = deviceTypes[4 + (roomIndex % 4)];
      const selectedRemotes = [];
      for (const [type, category, label] of [[acType, 'AC', 'Remote AC Utama'], [projectorType, 'PROJECTOR', 'Remote Proyektor Utama']]) {
        const typeId = typeIds[`${category}:${type.type_name}`];
        selectedRemotes.push(await ensureRoomRemote(client, {
          roomId,
          deviceTypeId: typeId,
          category,
          label,
          state: stateFor(category, room),
          userId: userIds.admin
        }));
      }
      const activeAc = selectedRemotes.find((remote) => remote.remote_category === 'AC');
      const activeProjector = selectedRemotes.find((remote) => remote.remote_category === 'PROJECTOR');
      const activeAcTemperature = Number(parseRemoteState(activeAc)?.temp);
      const activeProjectorPower = parseRemoteState(activeProjector)?.power;
      const summaryTemperature = Number.isFinite(activeAcTemperature)
        && activeAcTemperature >= 16
        && activeAcTemperature <= 30
        ? activeAcTemperature
        : null;
      const summaryProjectorStatus = typeof activeProjectorPower === 'boolean'
        ? activeProjectorPower ? 'ON' : 'OFF'
        : null;
      await client.query(
        `UPDATE rooms
         SET ac_temp = COALESCE($2, ac_temp),
             projector_status = COALESCE($3, projector_status)
         WHERE id = $1`,
        [roomId, summaryTemperature, summaryProjectorStatus]
      );
      const telemetryExists = await client.query('SELECT 1 FROM telemetry_logs WHERE room_id = $1 LIMIT 1', [roomId]);
      if (!telemetryExists.rowCount) {
        for (const offset of [60, 30, 0]) {
          await client.query(`INSERT INTO telemetry_logs (room_id, room_temp, ac_temp, projector_status, recorded_at)
            VALUES ($1, $2, $3, $4, NOW() - ($5 * INTERVAL '1 minute'))`, [roomId, room.roomTemp + (offset === 30 ? 0.4 : 0), room.acTemp, room.projector, offset]);
        }
      }
    }
    await client.query('COMMIT');
    console.log(`Seed complete: ${demoUsers.length} users, ${rooms.length} rooms, ${deviceTypes.length} device types.`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
