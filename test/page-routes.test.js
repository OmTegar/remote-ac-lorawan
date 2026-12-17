process.env.DATABASE_URL ||= 'postgresql://127.0.0.1:1/test';
process.env.SESSION_SECRET ||= 'test-only-session-secret-for-page-route-tests';

const { after, test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const app = require('../src/app');
const pool = require('../src/config/db');

let server;

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
  await pool.end();
});

test('MPA login and protected pages retain existing Passport session behavior', async () => {
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const login = await fetch(`${baseUrl}/login`, { redirect: 'manual' });
  assert.equal(login.status, 200);
  assert.match(await login.text(), /data-login-form/);

  const home = await fetch(baseUrl, { redirect: 'manual' });
  assert.equal(home.status, 302);
  assert.equal(home.headers.get('location'), '/login');

  const dashboard = await fetch(`${baseUrl}/dashboard`, { redirect: 'manual' });
  assert.equal(dashboard.status, 302);
  assert.equal(dashboard.headers.get('location'), '/login');

  const roomsPage = await fetch(`${baseUrl}/rooms`, { redirect: 'manual' });
  assert.equal(roomsPage.status, 302);
  assert.equal(roomsPage.headers.get('location'), '/login');

  const adminPage = await fetch(`${baseUrl}/admin/device-types`, { redirect: 'manual' });
  assert.equal(adminPage.status, 302);
  assert.equal(adminPage.headers.get('location'), '/login');

  const profilePage = await fetch(`${baseUrl}/profile`, { redirect: 'manual' });
  assert.equal(profilePage.status, 302);
  assert.equal(profilePage.headers.get('location'), '/login');

  const userManagementPage = await fetch(`${baseUrl}/admin/users`, { redirect: 'manual' });
  assert.equal(userManagementPage.status, 302);
  assert.equal(userManagementPage.headers.get('location'), '/login');
});

test('existing auth API contract remains JSON and unauthenticated API access remains 401', async () => {
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  const currentUser = await fetch(`${baseUrl}/api/auth/me`);
  assert.equal(currentUser.status, 200);
  assert.deepEqual(await currentUser.json(), { user: null });

  const invalidLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ identifier: '', password: '' })
  });
  assert.equal(invalidLogin.status, 400);
  assert.equal(invalidLogin.headers.get('content-type').includes('application/json'), true);
  assert.equal(typeof (await invalidLogin.json()).error, 'string');

  const protectedApi = await fetch(`${baseUrl}/api/rooms`);
  assert.equal(protectedApi.status, 401);
  assert.deepEqual(await protectedApi.json(), { error: 'Silakan login terlebih dahulu.' });

  const protectedUsersApi = await fetch(`${baseUrl}/api/users`);
  assert.equal(protectedUsersApi.status, 401);
  assert.deepEqual(await protectedUsersApi.json(), { error: 'Silakan login terlebih dahulu.' });
});

test('legacy frontend and MPA assets remain available during migration', async () => {
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const legacy = await fetch(`${baseUrl}/index.html`);
  assert.equal(legacy.status, 200);
  assert.match(await legacy.text(), /id="login-view"/);

  const stylesheet = await fetch(`${baseUrl}/css/app.css`);
  assert.equal(stylesheet.status, 200);
  assert.match(stylesheet.headers.get('content-type'), /text\/css/);
});
