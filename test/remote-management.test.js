process.env.DATABASE_URL ||= 'postgresql://127.0.0.1:1/test';

const { after, test } = require('node:test');
const assert = require('node:assert/strict');
const pool = require('../src/config/db');
const remoteService = require('../src/services/remotes');
const remoteController = require('../src/controllers/remotes');
const schemas = require('../src/validators/schemas');

after(() => pool.end());

const deviceTypes = [
  { id: 1, category: 'AC', type_name: 'Split', brand_model: 'Model A' },
  { id: 2, category: 'AC', type_name: 'Cassette', brand_model: 'Model B' },
  { id: 3, category: 'PROJECTOR', type_name: 'Standard Throw', brand_model: 'Model C' },
  { id: 4, category: 'PROJECTOR', type_name: 'Short Throw', brand_model: 'Model D' },
  { id: 5, category: 'AC', type_name: 'Floor Standing', brand_model: 'Model E' },
  { id: 6, category: 'PROJECTOR', type_name: 'Laser', brand_model: 'Model F' }
];

function makeConnection(initialRemotes, failAt = null) {
  const statements = [];
  const remotes = initialRemotes.map((remote) => structuredClone(remote));
  const originalRemotes = structuredClone(remotes);
  const room = { id: 12, ac_temp: 22, projector_status: 'OFF' };
  const originalRoom = structuredClone(room);

  return {
    statements,
    remotes,
    room,
    async query(sql, values = []) {
      statements.push({ sql, values });
      if (sql === 'BEGIN') return { rows: [] };
      if (sql.startsWith('SELECT id FROM remotes WHERE room_id')) return { rows: [] };
      if (sql.startsWith('SELECT id, ac_temp, projector_status FROM rooms')) {
        return { rows: room.id === values[0] ? [structuredClone(room)] : [] };
      }
      if (sql.startsWith('SELECT id, category, type_name, brand_model FROM device_types')) {
        return { rows: deviceTypes.filter((type) => type.id === values[0]).map((type) => ({ ...type })) };
      }
      if (sql.includes('WHERE rm.room_id = $1 AND rm.device_type_id = $2')) {
        const remote = remotes.find((item) => item.room_id === values[0]
          && item.device_type_id === values[1]
          && item.remote_category === values[2]);
        const type = deviceTypes.find((item) => item.id === values[1]);
        return { rows: remote ? [{ ...structuredClone(remote), type_name: type.type_name, brand_model: type.brand_model }] : [] };
      }
      if (sql.startsWith('INSERT INTO remotes')) {
        const remote = {
          id: Math.max(0, ...remotes.map((item) => item.id)) + 1,
          room_id: values[0],
          device_type_id: values[1],
          remote_category: values[2],
          label: values[3],
          is_active: false,
          state: JSON.parse(values[4]),
          created_by: values[5]
        };
        remotes.push(remote);
        return { rows: [structuredClone(remote)] };
      }
      if (sql.includes('FROM remotes rm')) return { rows: structuredClone(remotes) };
      if (sql === 'SELECT id FROM rooms WHERE id = $1 FOR UPDATE') {
        return { rows: room.id === values[0] ? [{ id: room.id }] : [] };
      }
      if (sql.startsWith('UPDATE rooms SET ac_temp')) {
        if (failAt === 'room-summary') throw new Error('summary update failed');
        room.ac_temp = values[0];
        return { rows: [structuredClone(room)] };
      }
      if (sql.startsWith('UPDATE rooms SET projector_status')) {
        if (failAt === 'room-summary') throw new Error('summary update failed');
        room.projector_status = values[0];
        return { rows: [structuredClone(room)] };
      }
      if (sql.startsWith('UPDATE remotes SET is_active = FALSE')) {
        for (const remote of remotes) {
          if (remote.room_id === values[0] && remote.remote_category === values[1]) {
            remote.is_active = false;
          }
        }
        return { rows: [] };
      }
      if (sql.startsWith('UPDATE remotes SET is_active = TRUE')) {
        if (failAt === 'activate-target') throw new Error('remote activation failed');
        const remote = remotes.find((item) => item.id === values[0]);
        remote.is_active = true;
        return { rows: [structuredClone(remote)] };
      }
      if (sql === 'COMMIT') return { rows: [] };
      if (sql === 'ROLLBACK') {
        remotes.splice(0, remotes.length, ...structuredClone(originalRemotes));
        Object.assign(room, originalRoom);
        return { rows: [] };
      }
      throw new Error(`Unexpected SQL in test: ${sql}`);
    },
    release() {}
  };
}

function roomRemotes() {
  return [
    { id: 31, room_id: 12, device_type_id: 1, remote_category: 'AC', device_type_category: 'AC', is_active: true, state: { power: true, temp: 22 } },
    { id: 32, room_id: 12, device_type_id: 2, remote_category: 'AC', device_type_category: 'AC', is_active: false, state: { power: false, temp: 26 } },
    { id: 41, room_id: 12, device_type_id: 3, remote_category: 'PROJECTOR', device_type_category: 'PROJECTOR', is_active: true, state: { power: false } },
    { id: 42, room_id: 12, device_type_id: 4, remote_category: 'PROJECTOR', device_type_category: 'PROJECTOR', is_active: false, state: { power: true } }
  ];
}

test('remote replacement is category-checked, transactional, and synchronizes room summaries', async () => {
  const originalConnect = pool.connect;
  const client = makeConnection(roomRemotes());
  pool.connect = async () => client;

  try {
    const result = await remoteService.activateRemote(12, 32, 'AC');
    assert.equal(result.remote.id, 32);
    assert.equal(result.remote.is_active, true);
    assert.deepEqual(result.roomSummary, { id: 12, ac_temp: 26, projector_status: 'OFF' });
    assert.equal(client.remotes.filter((remote) => remote.remote_category === 'AC' && remote.is_active).length, 1);
    assert.equal(client.remotes.find((remote) => remote.id === 31).state.temp, 22);
    assert.ok(client.statements.some(({ sql }) => sql === 'BEGIN'));
    assert.ok(client.statements.some(({ sql }) => sql.includes('FOR UPDATE OF rm')));
    assert.ok(client.statements.some(({ sql }) => sql === 'SELECT id FROM rooms WHERE id = $1 FOR UPDATE'));
    assert.ok(client.statements.some(({ sql }) => sql.startsWith('UPDATE rooms SET ac_temp')));
    assert.ok(client.statements.some(({ sql }) => sql === 'COMMIT'));
    assert.equal(client.statements.some(({ sql }) => /INSERT INTO remotes|DELETE FROM remotes|control_logs/.test(sql)), false);
  } finally {
    pool.connect = originalConnect;
  }
});

test('remote replacement rejects a remote from the wrong category and rolls back', async () => {
  const originalConnect = pool.connect;
  const client = makeConnection(roomRemotes());
  pool.connect = async () => client;

  try {
    await assert.rejects(
      remoteService.activateRemote(12, 41, 'AC'),
      { status: 400, message: 'Kategori remote tidak sesuai dengan panel yang dipilih.' }
    );
    assert.ok(client.statements.some(({ sql }) => sql === 'ROLLBACK'));
    assert.equal(client.statements.some(({ sql }) => sql.startsWith('UPDATE remotes')), false);
    assert.equal(client.statements.some(({ sql }) => sql.startsWith('UPDATE rooms')), false);
  } finally {
    pool.connect = originalConnect;
  }
});

test('projector replacement updates only the saved projector room summary', async () => {
  const originalConnect = pool.connect;
  const client = makeConnection(roomRemotes());
  pool.connect = async () => client;

  try {
    const result = await remoteService.activateRemote(12, 42, 'PROJECTOR');
    assert.equal(result.remote.id, 42);
    assert.equal(result.roomSummary.projector_status, 'ON');
    assert.equal(result.roomSummary.ac_temp, 22);
    assert.equal(client.remotes.filter((remote) => remote.remote_category === 'PROJECTOR' && remote.is_active).length, 1);
    assert.equal(client.remotes.find((remote) => remote.id === 41).state.power, false);
  } finally {
    pool.connect = originalConnect;
  }
});

test('a remote whose device type conflicts with its stored category cannot be activated', async () => {
  const originalConnect = pool.connect;
  const remotes = roomRemotes();
  remotes[1].device_type_category = 'PROJECTOR';
  const client = makeConnection(remotes);
  pool.connect = async () => client;

  try {
    await assert.rejects(remoteService.activateRemote(12, 32, 'AC'), { status: 400 });
    assert.ok(client.statements.some(({ sql }) => sql === 'ROLLBACK'));
    assert.equal(client.statements.some(({ sql }) => sql.startsWith('UPDATE remotes')), false);
  } finally {
    pool.connect = originalConnect;
  }
});

test('activation failure rolls back the changed room summary and active selection', async () => {
  const originalConnect = pool.connect;
  const client = makeConnection(roomRemotes(), 'activate-target');
  pool.connect = async () => client;

  try {
    await assert.rejects(remoteService.activateRemote(12, 42, 'PROJECTOR'), /remote activation failed/);
    assert.equal(client.room.projector_status, 'OFF');
    assert.equal(client.remotes.find((remote) => remote.id === 41).is_active, true);
    assert.equal(client.remotes.find((remote) => remote.id === 42).is_active, false);
    assert.ok(client.statements.some(({ sql }) => sql === 'ROLLBACK'));
    assert.equal(client.statements.some(({ sql }) => sql === 'COMMIT'), false);
  } finally {
    pool.connect = originalConnect;
  }
});

test('remote activation requires an explicit AC or projector category', () => {
  assert.equal(schemas.remoteActivate.safeParse({ category: 'AC' }).success, true);
  assert.equal(schemas.remoteActivate.safeParse({ category: 'PROJECTOR' }).success, true);
  assert.equal(schemas.remoteActivate.safeParse({ category: 'AC', remote_category: 'PROJECTOR' }).success, false);
  assert.equal(schemas.remoteActivate.safeParse({}).success, false);
});

test('catalog replacement creates an active room remote and synchronizes its summary atomically', async () => {
  const originalConnect = pool.connect;
  const client = makeConnection(roomRemotes());
  pool.connect = async () => client;

  try {
    const result = await remoteService.replaceRoomRemote(12, 5, 'AC', 5);
    assert.equal(result.created, true);
    assert.equal(result.remote.device_type_id, 5);
    assert.equal(result.remote.is_active, true);
    assert.equal(result.remote.label, 'Model E');
    assert.deepEqual(result.roomSummary, { id: 12, ac_temp: 22, projector_status: 'OFF' });
    assert.equal(client.remotes.filter((remote) => remote.remote_category === 'AC' && remote.is_active).length, 1);
    assert.equal(client.remotes.find((remote) => remote.id === 31).is_active, false);
    assert.equal(client.remotes.filter((remote) => remote.device_type_id === 5).length, 1);
    assert.ok(client.statements.some(({ sql }) => sql.startsWith('INSERT INTO remotes')));
    assert.ok(client.statements.some(({ sql }) => sql === 'COMMIT'));
    assert.equal(client.statements.some(({ sql }) => /DELETE FROM remotes|control_logs/.test(sql)), false);
  } finally {
    pool.connect = originalConnect;
  }
});

test('catalog replacement reactivates an existing room instance without duplicating it or losing state', async () => {
  const originalConnect = pool.connect;
  const client = makeConnection(roomRemotes());
  pool.connect = async () => client;

  try {
    const result = await remoteService.replaceRoomRemote(12, 2, 'AC', 5);
    assert.equal(result.created, false);
    assert.equal(result.remote.id, 32);
    assert.equal(result.remote.is_active, true);
    assert.deepEqual(result.remote.state, { power: false, temp: 26 });
    assert.equal(client.remotes.filter((remote) => remote.device_type_id === 2).length, 1);
    assert.equal(client.remotes.filter((remote) => remote.remote_category === 'AC' && remote.is_active).length, 1);
    assert.equal(client.room.ac_temp, 26);
    assert.equal(client.statements.some(({ sql }) => sql.startsWith('INSERT INTO remotes')), false);
  } finally {
    pool.connect = originalConnect;
  }
});

test('catalog replacement creates a projector instance and keeps its state aligned with the room summary', async () => {
  const originalConnect = pool.connect;
  const client = makeConnection(roomRemotes());
  pool.connect = async () => client;

  try {
    const result = await remoteService.replaceRoomRemote(12, 6, 'PROJECTOR', 5);
    assert.equal(result.created, true);
    assert.equal(result.remote.remote_category, 'PROJECTOR');
    assert.equal(result.remote.device_type_id, 6);
    assert.equal(result.remote.state.power, false);
    assert.equal(result.roomSummary.projector_status, 'OFF');
    assert.equal(client.remotes.find((remote) => remote.id === 41).is_active, false);
    assert.equal(client.remotes.filter((remote) => remote.remote_category === 'PROJECTOR' && remote.is_active).length, 1);
  } finally {
    pool.connect = originalConnect;
  }
});

test('catalog replacement rejects a device type from another category without changes', async () => {
  const originalConnect = pool.connect;
  const client = makeConnection(roomRemotes());
  pool.connect = async () => client;

  try {
    await assert.rejects(
      remoteService.replaceRoomRemote(12, 4, 'AC', 5),
      { status: 400, message: 'Tipe remote tidak ditemukan atau kategorinya tidak sesuai.' }
    );
    assert.equal(client.statements.some(({ sql }) => sql.startsWith('UPDATE remotes') || sql.startsWith('INSERT INTO remotes')), false);
    assert.ok(client.statements.some(({ sql }) => sql === 'ROLLBACK'));
  } finally {
    pool.connect = originalConnect;
  }
});

test('catalog replacement rolls back summary and inserted remote if activation fails', async () => {
  const originalConnect = pool.connect;
  const client = makeConnection(roomRemotes(), 'activate-target');
  pool.connect = async () => client;

  try {
    await assert.rejects(remoteService.replaceRoomRemote(12, 4, 'PROJECTOR', 5), /remote activation failed/);
    assert.equal(client.remotes.length, 4);
    assert.equal(client.remotes.find((remote) => remote.id === 41).is_active, true);
    assert.equal(client.room.projector_status, 'OFF');
    assert.ok(client.statements.some(({ sql }) => sql === 'ROLLBACK'));
    assert.equal(client.statements.some(({ sql }) => sql === 'COMMIT'), false);
  } finally {
    pool.connect = originalConnect;
  }
});

test('remote replacement API validates its category and catalog type', () => {
  assert.equal(schemas.remoteReplace.safeParse({ category: 'AC', device_type_id: 2 }).success, true);
  assert.equal(schemas.remoteReplace.safeParse({ category: 'PROJECTOR', device_type_id: '4' }).success, true);
  assert.equal(schemas.remoteReplace.safeParse({ category: 'AC', device_type_id: -1 }).success, false);
  assert.equal(schemas.remoteReplace.safeParse({ category: 'SPEAKER', device_type_id: 1 }).success, false);
});

test('remote replacement controller passes the room, catalog type, category, and user to the service', async () => {
  const originalReplace = remoteService.replaceRoomRemote;
  const expected = { remote: { id: 55, device_type_id: 5, is_active: true }, created: true };
  let received;
  let responseBody;
  remoteService.replaceRoomRemote = async (...args) => {
    received = args;
    return expected;
  };

  try {
    await remoteController.replace({
      params: { roomId: '12' },
      validated: { body: { category: 'AC', device_type_id: 5 } },
      user: { id: 9 }
    }, {
      json(body) {
        responseBody = body;
      }
    });
    assert.deepEqual(received, [12, 5, 'AC', 9]);
    assert.deepEqual(responseBody, expected);
  } finally {
    remoteService.replaceRoomRemote = originalReplace;
  }
});

test('remote activation API returns the selected remote and committed room summary', async () => {
  const originalActivate = remoteService.activateRemote;
  const expected = {
    remote: { id: 32, remote_category: 'AC', is_active: true, state: { temp: 26 } },
    roomSummary: { id: 12, ac_temp: 26, projector_status: 'OFF' }
  };
  let responseBody;
  let received;
  remoteService.activateRemote = async (...args) => {
    received = args;
    return expected;
  };

  try {
    await remoteController.activate({
      params: { roomId: '12', remoteId: '32' },
      validated: { body: { category: 'AC' } }
    }, {
      json(body) {
        responseBody = body;
      }
    });
    assert.deepEqual(received, [12, 32, 'AC']);
    assert.deepEqual(responseBody, expected);
  } finally {
    remoteService.activateRemote = originalActivate;
  }
});
