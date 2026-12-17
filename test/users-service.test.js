process.env.DATABASE_URL ||= 'postgresql://127.0.0.1:1/test';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const pool = require('../src/config/db');
const userService = require('../src/services/users');

async function withClient(queryHandler, run) {
  const originalConnect = pool.connect;
  const queries = [];
  const client = {
    async query(sql, values = []) {
      queries.push({ sql, values });
      return queryHandler(sql, values);
    },
    release() {}
  };
  pool.connect = async () => client;
  try {
    return await run(queries);
  } finally {
    pool.connect = originalConnect;
  }
}

test('creating a user hashes the password and returns only safe public fields', async () => {
  await withClient((sql, values) => {
    if (sql === 'SELECT id FROM users') return { rows: [] };
    if (sql.includes('INSERT INTO users')) {
      assert.notEqual(values[3], 'test');
      return {
        rows: [{
          id: 45,
          name: values[0],
          username: values[1],
          email: values[2],
          usertype: values[4],
          is_active: true,
          created_at: new Date(),
          updated_at: new Date()
        }]
      };
    }
    return { rows: [], rowCount: 0 };
  }, async (queries) => {
    const user = await userService.createUser({
      name: 'New User',
      username: 'new.user',
      email: 'new@example.test',
      password: 'test',
      usertype: 'user'
    });
    const insert = queries.find(({ sql }) => sql.includes('INSERT INTO users'));
    assert.equal(await bcrypt.compare('test', insert.values[3]), true);
    assert.equal(user.id, 45);
    assert.equal(Object.hasOwn(user, 'password_hash'), false);
  });
});

test('disabling the last active administrator is rejected within the serialized transaction', async () => {
  await withClient((sql) => {
    if (sql.includes('SELECT id, usertype, is_active FROM users')) {
      return { rows: [{ id: 4, usertype: 'admin', is_active: true }] };
    }
    if (sql.includes('COUNT(*)')) return { rows: [{ count: 1 }] };
    return { rows: [], rowCount: 0 };
  }, async (queries) => {
    await assert.rejects(
      userService.setUserStatus(4, 9, false),
      { status: 400, message: 'Administrator aktif terakhir tidak dapat dinonaktifkan.' }
    );
    assert.ok(queries.some(({ sql }) => sql.includes('pg_advisory_xact_lock')));
    assert.ok(queries.some(({ sql }) => sql === 'ROLLBACK'));
    assert.equal(queries.some(({ sql }) => sql.includes('UPDATE users SET is_active')), false);
  });
});

test('demoting the last active administrator is also rejected', async () => {
  await withClient((sql) => {
    if (sql.includes('SELECT id, usertype, is_active FROM users')) {
      return { rows: [{ id: 4, usertype: 'admin', is_active: true }] };
    }
    if (sql.includes('COUNT(*)')) return { rows: [{ count: 1 }] };
    return { rows: [], rowCount: 0 };
  }, async (queries) => {
    await assert.rejects(
      userService.updateUser(4, 9, { usertype: 'user' }),
      { status: 400, message: 'Administrator aktif terakhir tidak dapat dinonaktifkan atau diubah rolenya.' }
    );
    assert.equal(queries.some(({ sql }) => sql.includes('UPDATE users SET usertype')), false);
  });
});

test('changing own password verifies the old password, hashes the new one, and preserves current session', async () => {
  const oldHash = await bcrypt.hash('old-pass', 4);
  await withClient((sql) => {
    if (sql.includes('SELECT password_hash')) return { rows: [{ password_hash: oldHash }] };
    return { rows: [], rowCount: 1 };
  }, async (queries) => {
    await userService.changeOwnPassword(7, 'current-session', 'old-pass', 'aaaa');
    const update = queries.find(({ sql }) => sql.includes('UPDATE users SET password_hash'));
    assert.notEqual(update.values[0], 'aaaa');
    assert.equal(await bcrypt.compare('aaaa', update.values[0]), true);
    const invalidate = queries.find(({ sql }) => sql.includes('DELETE FROM "session"'));
    assert.match(invalidate.sql, /sid <> \$2/);
    assert.deepEqual(invalidate.values, ['7', 'current-session']);
  });
});

test('admin password reset cannot target the administrator account itself', async () => {
  await assert.rejects(
    userService.resetUserPassword(5, 5, 'test'),
    { status: 400 }
  );
});

test('deactivation refuses self and admin reset invalidates all target sessions', async () => {
  await assert.rejects(
    userService.setUserStatus(7, 7, false),
    { status: 400 }
  );
  await withClient((sql) => {
    if (sql.includes('UPDATE users SET password_hash')) return { rows: [], rowCount: 1 };
    return { rows: [], rowCount: 0 };
  }, async (queries) => {
    await userService.resetUserPassword(8, 7, '1234');
    const invalidation = queries.find(({ sql }) => sql.includes('DELETE FROM "session"'));
    assert.ok(invalidation);
    assert.match(invalidation.sql, /sid <> \$2/);
    assert.deepEqual(invalidation.values, ['8', null]);
    const passwordUpdate = queries.find(({ sql }) => sql.includes('UPDATE users SET password_hash'));
    assert.notEqual(passwordUpdate.values[0], '1234');
    assert.equal(await bcrypt.compare('1234', passwordUpdate.values[0]), true);
  });
});
