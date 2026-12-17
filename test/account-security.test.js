const { test } = require('node:test');
const assert = require('node:assert/strict');
const schemas = require('../src/validators/schemas');
const { requireAuth, requireAdmin } = require('../src/middlewares/auth');
const { requireCsrf } = require('../src/middlewares/csrf');

const validPassword = 'test';

test('create, self-change, and administrator reset accept passwords from 4 to 200 characters', () => {
  const examples = ['1234', 'abcd', 'test', 'aaaa', 'pass123'];
  for (const password of examples) {
    assert.equal(schemas.userCreate.safeParse({
      name: 'New User',
      username: 'new.user',
      email: 'new@example.test',
      usertype: 'user',
      password
    }).success, true);
    assert.equal(schemas.passwordChange.safeParse({
      current_password: 'old-password',
      new_password: password,
      confirm_password: password
    }).success, true);
    assert.equal(schemas.adminPasswordReset.safeParse({
      new_password: password,
      confirm_password: password
    }).success, true);
  }

  assert.equal(schemas.userCreate.safeParse({
    name: 'New User',
    username: 'new.user',
    email: 'new@example.test',
    usertype: 'user',
    password: 'abc'
  }).success, false);
  assert.equal(schemas.passwordChange.safeParse({
    current_password: 'old-password',
    new_password: 'abc',
    confirm_password: 'abc'
  }).success, false);
  assert.equal(schemas.adminPasswordReset.safeParse({
    new_password: 'abc',
    confirm_password: 'abc'
  }).success, false);

  const maxPassword = 'a'.repeat(200);
  assert.equal(schemas.userCreate.safeParse({
    name: 'New User',
    username: 'new.user',
    email: 'new@example.test',
    usertype: 'user',
    password: maxPassword
  }).success, true);
  assert.equal(schemas.userCreate.safeParse({
    name: 'New User',
    username: 'new.user',
    email: 'new@example.test',
    usertype: 'user',
    password: `${maxPassword}a`
  }).success, false);

  assert.equal(schemas.adminPasswordReset.safeParse({
    new_password: validPassword,
    confirm_password: 'abcd'
  }).success, false);
  assert.equal(schemas.passwordChange.safeParse({
    current_password: 'old-password',
    new_password: validPassword,
    confirm_password: 'abcd'
  }).success, false);
});

test('login enforces the minimum length without requiring character complexity', () => {
  assert.equal(schemas.login.safeParse({ identifier: 'operator', password: 'test' }).success, true);
  assert.equal(schemas.login.safeParse({ identifier: 'operator', password: '1234' }).success, true);
  assert.equal(schemas.login.safeParse({ identifier: 'operator', password: 'abc' }).success, false);
  assert.equal(schemas.login.safeParse({ identifier: 'operator', password: 'a'.repeat(201) }).success, false);
});

test('profile and user update schemas only allow supported public fields', () => {
  assert.equal(schemas.profileUpdate.safeParse({
    name: 'User Name',
    username: 'user.name',
    email: 'user@example.test'
  }).success, true);
  assert.equal(schemas.profileUpdate.safeParse({
    name: 'User Name',
    username: 'user.name',
    email: 'user@example.test',
    usertype: 'admin'
  }).success, false);
  assert.equal(schemas.userUpdate.safeParse({ password_hash: 'sensitive' }).success, false);
  assert.equal(schemas.userUpdate.safeParse({}).success, false);
});

test('admin middleware rejects unauthenticated and non-admin callers', () => {
  const req = { isAuthenticated: () => false };
  let statusCode;
  let body;
  requireAuth(req, {
    status(code) {
      statusCode = code;
      return this;
    },
    json(value) {
      body = value;
    }
  }, () => assert.fail('Unauthenticated request must not continue.'));
  assert.equal(statusCode, 401);
  assert.equal(typeof body.error, 'string');

  let adminStatus;
  requireAdmin({ user: { usertype: 'user' } }, {
    status(code) {
      adminStatus = code;
      return this;
    },
    json() {}
  }, () => assert.fail('Non-admin request must not continue.'));
  assert.equal(adminStatus, 403);
});

test('account mutation CSRF guard requires a session-bound token', () => {
  function runCsrf(req) {
    let statusCode = 200;
    let continued = false;
    requireCsrf(req, {
      status(code) {
        statusCode = code;
        return this;
      },
      json() {}
    }, () => {
      continued = true;
    });
    return { statusCode, continued };
  }

  assert.deepEqual(runCsrf({ session: {}, get: () => undefined }), { statusCode: 403, continued: false });
  assert.deepEqual(runCsrf({ session: { csrfToken: 'expected-token' }, get: () => 'wrong-token' }), { statusCode: 403, continued: false });
  assert.deepEqual(runCsrf({ session: { csrfToken: 'same-token' }, get: () => 'same-token' }), { statusCode: 200, continued: true });
});
