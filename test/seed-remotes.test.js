const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ensureRoomRemote } = require('../src/db/seedRemotes');

function makeClient(existing = []) {
  const remotes = structuredClone(existing);
  const statements = [];
  return {
    remotes,
    statements,
    async query(sql, values = []) {
      statements.push({ sql, values });
      if (sql.startsWith('SELECT id, remote_category')) {
        const matches = remotes
          .filter((remote) => remote.room_id === values[0] && remote.remote_category === values[1])
          .sort((left, right) => Number(right.is_active) - Number(left.is_active) || left.id - right.id);
        return { rows: matches.slice(0, 1).map((remote) => structuredClone(remote)) };
      }
      if (sql === 'UPDATE remotes SET is_active = TRUE WHERE id = $1') {
        const remote = remotes.find((item) => item.id === values[0]);
        remote.is_active = true;
        return { rows: [] };
      }
      if (sql.startsWith('INSERT INTO remotes')) {
        const remote = {
          id: Math.max(0, ...remotes.map((item) => item.id)) + 1,
          room_id: values[0],
          remote_category: values[2],
          is_active: true,
          state: JSON.parse(values[4])
        };
        remotes.push(remote);
        return { rows: [structuredClone(remote)] };
      }
      throw new Error(`Unexpected SQL in test: ${sql}`);
    }
  };
}

test('running room seed repeatedly preserves selected remote and state without creating duplicates', async () => {
  const client = makeClient([
    { id: 4, room_id: 12, remote_category: 'AC', is_active: false, state: { temp: 22 } },
    { id: 7, room_id: 12, remote_category: 'AC', is_active: true, state: { temp: 26 } }
  ]);
  const input = {
    roomId: 12,
    deviceTypeId: 2,
    category: 'AC',
    label: 'Remote AC Utama',
    state: { temp: 22 },
    userId: 1
  };

  const first = await ensureRoomRemote(client, input);
  const second = await ensureRoomRemote(client, input);

  assert.equal(first.id, 7);
  assert.equal(second.id, 7);
  assert.equal(client.remotes.length, 2);
  assert.equal(client.remotes.find((remote) => remote.id === 7).state.temp, 26);
  assert.equal(client.statements.some(({ sql }) => sql.startsWith('INSERT INTO remotes')), false);
});

test('seed activates an existing inactive remote instead of inserting a duplicate', async () => {
  const client = makeClient([
    { id: 4, room_id: 12, remote_category: 'PROJECTOR', is_active: false, state: { power: true } }
  ]);

  const selected = await ensureRoomRemote(client, {
    roomId: 12,
    deviceTypeId: 8,
    category: 'PROJECTOR',
    label: 'Remote Proyektor Utama',
    state: { power: false },
    userId: 1
  });

  assert.equal(selected.id, 4);
  assert.equal(selected.is_active, true);
  assert.deepEqual(client.remotes[0].state, { power: true });
  assert.equal(client.remotes.length, 1);
  assert.equal(client.statements.some(({ sql }) => sql.startsWith('INSERT INTO remotes')), false);
});

test('seed creates a category remote only when the room has no remote of that category', async () => {
  const client = makeClient();
  const selected = await ensureRoomRemote(client, {
    roomId: 12,
    deviceTypeId: 8,
    category: 'PROJECTOR',
    label: 'Remote Proyektor Utama',
    state: { power: false },
    userId: 1
  });

  assert.equal(selected.remote_category, 'PROJECTOR');
  assert.equal(selected.is_active, true);
  assert.equal(client.remotes.length, 1);
});
