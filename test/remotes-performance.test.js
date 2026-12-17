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
        return { rows: [{ id: 501, action: 'SET_TEMP', created_at: '2026-12-17T10:00:00.000Z' }] };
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
      created_at: '2026-12-17T10:00:00.000Z'
    });
    assert.ok(statements.some(({ sql }) => sql === 'BEGIN'));
    assert.ok(statements.some(({ sql }) => sql.includes('FOR UPDATE')));
    assert.ok(statements.some(({ sql }) => sql.startsWith('UPDATE rooms SET ac_temp')));
    assert.ok(statements.some(({ sql }) => sql.includes('RETURNING id, action, created_at')));
    assert.ok(statements.some(({ sql }) => sql === 'COMMIT'));
    assert.equal(statements.filter(({ sql }) => sql === 'SELECT * FROM remotes WHERE id = $1 FOR UPDATE').length, 1);
  } finally {
    pool.connect = originalConnect;
  }
});

test('control API preserves remote response and adds the committed activity entry', async () => {
  const originalControl = remoteService.controlRemote;
  const remote = { id: 31, state: { temp: 24 }, label: 'AC utama' };
  const activity = { id: 501, action: 'SET_TEMP', created_at: '2026-12-17T10:00:00.000Z' };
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
        user_id: 7,
        user_name: 'Operator'
      }
    });
  } finally {
    remoteService.controlRemote = originalControl;
  }
});
