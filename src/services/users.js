const bcrypt = require('bcryptjs');
const pool = require('../config/db');

const PASSWORD_ROUNDS = 12;
const USER_CHANGE_LOCK = 78120411;
const USER_COLUMNS = {
  name: 'name',
  username: 'username',
  email: 'email',
  usertype: 'usertype',
  is_active: 'is_active'
};

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function publicUser(user) {
  if (!user) return null;
  const { id, name, username, email, usertype, is_active, created_at, updated_at } = user;
  return { id, name, username, email, usertype, is_active, created_at, updated_at };
}

async function lockUserChanges(client) {
  await client.query('SELECT pg_advisory_xact_lock($1)', [USER_CHANGE_LOCK]);
}

async function ensureIdentityAvailable(client, { username, email }, exceptId) {
  const { rows } = await client.query(
    `SELECT id FROM users
     WHERE (lower(username) = lower($1) OR lower(email) = lower($2))
       AND ($3::integer IS NULL OR id <> $3)
     LIMIT 1`,
    [username, email, exceptId ?? null]
  );
  if (rows[0]) throw httpError(409, 'Email atau username sudah digunakan.');
}

async function activeAdministratorCount(client) {
  const { rows } = await client.query(
    "SELECT COUNT(*)::integer AS count FROM users WHERE usertype = 'admin' AND is_active = TRUE"
  );
  return rows[0].count;
}

async function invalidateSessions(client, userId, exceptSessionId = null) {
  await client.query(
    `DELETE FROM "session"
     WHERE sess->'passport'->>'user' = $1
       AND ($2::varchar IS NULL OR sid <> $2)`,
    [String(userId), exceptSessionId]
  );
}

async function listUsers({ search, limit, offset }) {
  const term = `%${search}%`;
  const [results, total] = await Promise.all([
    pool.query(
      `SELECT id, name, username, email, usertype, is_active, created_at, updated_at
       FROM users
       WHERE $1 = '%%' OR name ILIKE $1 OR username ILIKE $1 OR email ILIKE $1
       ORDER BY created_at DESC, id DESC
       LIMIT $2 OFFSET $3`,
      [term, limit, offset]
    ),
    pool.query(
      `SELECT COUNT(*)::integer AS count
       FROM users
       WHERE $1 = '%%' OR name ILIKE $1 OR username ILIKE $1 OR email ILIKE $1`,
      [term]
    )
  ]);
  return {
    users: results.rows.map(publicUser),
    total: total.rows[0].count,
    limit,
    offset
  };
}

async function getUserById(userId) {
  const { rows } = await pool.query(
    `SELECT id, name, username, email, usertype, is_active, created_at, updated_at
     FROM users WHERE id = $1 AND is_active = TRUE`,
    [userId]
  );
  return publicUser(rows[0]);
}

async function createUser(input) {
  const passwordHash = await bcrypt.hash(input.password, PASSWORD_ROUNDS);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await lockUserChanges(client);
    await ensureIdentityAvailable(client, input);
    const { rows } = await client.query(
      `INSERT INTO users (name, username, email, password_hash, usertype)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, username, email, usertype, is_active, created_at, updated_at`,
      [input.name, input.username, input.email, passwordHash, input.usertype]
    );
    await client.query('COMMIT');
    return publicUser(rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') throw httpError(409, 'Email atau username sudah digunakan.');
    throw error;
  } finally {
    client.release();
  }
}

async function updateUser(userId, actorId, input) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await lockUserChanges(client);
    const { rows: found } = await client.query(
      'SELECT id, usertype, is_active FROM users WHERE id = $1 FOR UPDATE',
      [userId]
    );
    const existing = found[0];
    if (!existing) throw httpError(404, 'Pengguna tidak ditemukan.');
    if (Number(userId) === Number(actorId)
      && ((input.usertype && input.usertype !== existing.usertype)
        || (input.is_active !== undefined && input.is_active !== existing.is_active))) {
      throw httpError(400, 'Perubahan role atau status akun sendiri tidak diizinkan dari menu ini.');
    }

    if (input.username || input.email) {
      const { rows: identity } = await client.query(
        'SELECT username, email FROM users WHERE id = $1',
        [userId]
      );
      await ensureIdentityAvailable(client, {
        username: input.username || identity[0].username,
        email: input.email || identity[0].email
      }, userId);
    }

    const wouldRemoveAdmin = existing.usertype === 'admin'
      && existing.is_active
      && ((input.usertype && input.usertype !== 'admin') || input.is_active === false);
    if (wouldRemoveAdmin && await activeAdministratorCount(client) <= 1) {
      throw httpError(400, 'Administrator aktif terakhir tidak dapat dinonaktifkan atau diubah rolenya.');
    }

    const assignments = [];
    const values = [];
    for (const [field, column] of Object.entries(USER_COLUMNS)) {
      if (input[field] !== undefined) {
        values.push(input[field]);
        assignments.push(`${column} = $${values.length}`);
      }
    }
    values.push(userId);
    const { rows } = await client.query(
      `UPDATE users SET ${assignments.join(', ')}
       WHERE id = $${values.length}
       RETURNING id, name, username, email, usertype, is_active, created_at, updated_at`,
      values
    );
    if (input.is_active === false) await invalidateSessions(client, userId);
    await client.query('COMMIT');
    return publicUser(rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') throw httpError(409, 'Email atau username sudah digunakan.');
    throw error;
  } finally {
    client.release();
  }
}

async function changeOwnPassword(userId, sessionId, currentPassword, newPassword) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query(
      'SELECT password_hash FROM users WHERE id = $1 AND is_active = TRUE FOR UPDATE',
      [userId]
    );
    if (!rows[0] || !(await bcrypt.compare(currentPassword, rows[0].password_hash))) {
      throw httpError(400, 'Password saat ini tidak sesuai.');
    }
    if (await bcrypt.compare(newPassword, rows[0].password_hash)) {
      throw httpError(400, 'Password baru harus berbeda dari password saat ini.');
    }
    const passwordHash = await bcrypt.hash(newPassword, PASSWORD_ROUNDS);
    await client.query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, userId]);
    await invalidateSessions(client, userId, sessionId);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function resetUserPassword(userId, actorId, newPassword) {
  if (Number(userId) === Number(actorId)) {
    throw httpError(400, 'Gunakan form ganti password pada Profil Saya untuk akun sendiri.');
  }
  const passwordHash = await bcrypt.hash(newPassword, PASSWORD_ROUNDS);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await lockUserChanges(client);
    const { rowCount } = await client.query(
      'UPDATE users SET password_hash = $1 WHERE id = $2',
      [passwordHash, userId]
    );
    if (!rowCount) throw httpError(404, 'Pengguna tidak ditemukan.');
    await invalidateSessions(client, userId);
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function setUserStatus(userId, actorId, isActive) {
  if (Number(userId) === Number(actorId) && !isActive) {
    throw httpError(400, 'Anda tidak dapat menonaktifkan akun yang sedang digunakan.');
  }
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await lockUserChanges(client);
    const { rows: found } = await client.query(
      'SELECT id, usertype, is_active FROM users WHERE id = $1 FOR UPDATE',
      [userId]
    );
    const existing = found[0];
    if (!existing) throw httpError(404, 'Pengguna tidak ditemukan.');
    if (!isActive && existing.usertype === 'admin' && existing.is_active
      && await activeAdministratorCount(client) <= 1) {
      throw httpError(400, 'Administrator aktif terakhir tidak dapat dinonaktifkan.');
    }
    const { rows } = await client.query(
      `UPDATE users SET is_active = $1
       WHERE id = $2
       RETURNING id, name, username, email, usertype, is_active, created_at, updated_at`,
      [isActive, userId]
    );
    if (!isActive) await invalidateSessions(client, userId);
    await client.query('COMMIT');
    return publicUser(rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function updateOwnProfile(userId, input) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await lockUserChanges(client);
    const { rows: current } = await client.query(
      'SELECT username, email FROM users WHERE id = $1 AND is_active = TRUE FOR UPDATE',
      [userId]
    );
    if (!current[0]) throw httpError(404, 'Pengguna tidak ditemukan.');
    await ensureIdentityAvailable(client, input, userId);
    const { rows } = await client.query(
      `UPDATE users SET name = $1, username = $2, email = $3
       WHERE id = $4
       RETURNING id, name, username, email, usertype, is_active, created_at, updated_at`,
      [input.name, input.username, input.email, userId]
    );
    await client.query('COMMIT');
    return publicUser(rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23505') throw httpError(409, 'Email atau username sudah digunakan.');
    throw error;
  } finally {
    client.release();
  }
}

module.exports = {
  listUsers,
  getUserById,
  createUser,
  updateUser,
  changeOwnPassword,
  resetUserPassword,
  setUserStatus,
  updateOwnProfile
};
