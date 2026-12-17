process.env.DATABASE_URL ||= 'postgresql://127.0.0.1:1/test';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const pool = require('../src/config/db');
const remoteService = require('../src/services/remotes');
const remoteController = require('../src/controllers/remotes');

test('remote control returns saved state and activity from the same transaction', async () => {
  const originalConnect = pool.connect;
  const statements = [];
  const remote = {
    id: 31,
    room_id: 12,
    remote_category: 'AC',
    label: 'AC utama',
    is_active: true,
    state: { power: true, temp: 22, mode: 'COOL', fan: 'AUTO', swing: false, eco: false, timer: null }
  };
  pool.connect = async () => ({
    async query(sql, values = []) {
      statements.push({ sql, values });
      if (sql === 'SELECT * FROM remotes WHERE id = $1 FOR UPDATE') return { rows: [remote] };
      if (sql.startsWith('UPDATE remotes SET state')) {
        return { rows: [{ ...remote, state: JSON.parse(values[0]) }] };
      }
      if (sql.startsWith('INSERT INTO control_logs')) {
        return {
          rows: [{
            id: 501,
            action: 'SET_TEMP',
            payload: JSON.parse(values[4]),
            created_at: '2026-12-17T10:00:00.000Z'
          }]
        };
      }
      return { rows: [], rowCount: 1 };
    },
    release() {}
  });

  try {
    const result = await remoteService.controlRemote(31, 7, 'SET_TEMP', 24);
    assert.equal(result.remote.state.temp, 24);
    assert.deepEqual(result.activity, {
      id: 501,
      action: 'SET_TEMP',
      payload: {
        value: 24,
        before: remote.state,
        after: { ...remote.state, temp: 24 },
        field: 'temperature',
        old_value: 22,
        new_value: 24,
        changes: [{ field: 'temperature', old_value: 22, new_value: 24 }],
        device_name: 'AC utama',
        device_category: 'AC'
      },
      created_at: '2026-12-17T10:00:00.000Z'
    });
    assert.ok(statements.some(({ sql }) => sql === 'BEGIN'));
    assert.ok(statements.some(({ sql }) => sql.includes('FOR UPDATE')));
    assert.ok(statements.some(({ sql }) => sql.startsWith('UPDATE rooms SET ac_temp')));
    assert.ok(statements.some(({ sql }) => sql.includes('RETURNING id, action, payload, created_at')));
    assert.ok(statements.some(({ sql }) => sql === 'COMMIT'));
    const insert = statements.find(({ sql }) => sql.startsWith('INSERT INTO control_logs'));
    assert.equal(insert.values[2], 7);
    assert.deepEqual(JSON.parse(insert.values[4]).changes, [
      { field: 'temperature', old_value: 22, new_value: 24 }
    ]);
    assert.equal(statements.filter(({ sql }) => sql === 'SELECT * FROM remotes WHERE id = $1 FOR UPDATE').length, 1);
  } finally {
    pool.connect = originalConnect;
  }
});

test('control API preserves remote response and adds the committed activity entry', async () => {
  const originalControl = remoteService.controlRemote;
  const remote = { id: 31, remote_category: 'AC', state: { temp: 24 }, label: 'AC utama' };
  const activity = {
    id: 501,
    action: 'SET_TEMP',
    payload: { before: { temp: 22 }, after: { temp: 24 }, old_value: 22, new_value: 24 },
    created_at: '2026-12-17T10:00:00.000Z'
  };
  let responseBody;
  remoteService.controlRemote = async () => ({ remote, activity });

  try {
    await remoteController.control(
      {
        validated: { body: { action: 'SET_TEMP', value: 24 } },
        params: { remoteId: '31' },
        user: { id: 7, name: 'Operator' }
      },
      {
        setHeader() {},
        json(body) {
          responseBody = body;
        }
      }
    );

    assert.deepEqual(responseBody, {
      remote,
      activity: {
        ...activity,
        remote_id: 31,
        remote_label: 'AC utama',
        remote_category: 'AC',
        user_id: 7,
        user_name: 'Operator',
        description: 'Setpoint suhu tersimpan: 22°C → 24°C'
      }
    });
  } finally {
    remoteService.controlRemote = originalControl;
  }
});

test('unchanged control state commits without an update or activity log', async () => {
  const originalConnect = pool.connect;
  const statements = [];
  const remote = {
    id: 31,
    room_id: 12,
    remote_category: 'AC',
    label: 'AC utama',
    is_active: true,
    state: { power: false, temp: 22, mode: 'COOL', fan: 'AUTO', swing: false, eco: false, timer: null }
  };
  pool.connect = async () => ({
    async query(sql) {
      statements.push(sql);
      if (sql === 'SELECT * FROM remotes WHERE id = $1 FOR UPDATE') return { rows: [remote] };
      return { rows: [] };
    },
    release() {}
  });

  try {
    const result = await remoteService.controlRemote(31, 7, 'SET_TEMP', 22);
    assert.equal(result.remote, remote);
    assert.equal(result.activity, null);
    assert.ok(statements.includes('COMMIT'));
    assert.equal(statements.some((sql) => sql.startsWith('UPDATE remotes SET state')), false);
    assert.equal(statements.some((sql) => sql.startsWith('INSERT INTO control_logs')), false);
  } finally {
    pool.connect = originalConnect;
  }
});

test('failed remote state update rolls back before an activity can be inserted', async () => {
  const originalConnect = pool.connect;
  const statements = [];
  const remote = {
    id: 31,
    room_id: 12,
    remote_category: 'AC',
    label: 'AC utama',
    is_active: true,
    state: { power: false, temp: 22, mode: 'COOL', fan: 'AUTO', swing: false, eco: false, timer: null }
  };
  pool.connect = async () => ({
    async query(sql) {
      statements.push(sql);
      if (sql === 'SELECT * FROM remotes WHERE id = $1 FOR UPDATE') return { rows: [remote] };
      if (sql.startsWith('UPDATE remotes SET state')) throw new Error('database write failed');
      return { rows: [] };
    },
    release() {}
  });

  try {
    await assert.rejects(remoteService.controlRemote(31, 7, 'SET_TEMP', 24), /database write failed/);
    assert.ok(statements.includes('ROLLBACK'));
    assert.equal(statements.some((sql) => sql.startsWith('INSERT INTO control_logs')), false);
  } finally {
    pool.connect = originalConnect;
  }
});
