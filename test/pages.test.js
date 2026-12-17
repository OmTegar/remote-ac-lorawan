const path = require('node:path');
const fs = require('node:fs/promises');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const ejs = require('ejs');
const { describeActivity } = require('../src/utils/activity');

const views = path.resolve(__dirname, '../src/views');
const user = { name: 'Test Operator', usertype: 'user' };
const admin = { name: 'Test Admin', usertype: 'admin' };
const room = {
  id: 12,
  name: 'Ruang Uji',
  code: 'R-012',
  floor_or_location: 'Lantai 1',
  room_temp: '24.50',
  ac_temp: '22.00',
  projector_status: 'OFF',
  last_telemetry_at: '2026-12-17T08:00:00.000Z',
  remotes: [
    {
      id: 31,
      device_type_id: 1,
      remote_category: 'AC',
      is_active: true,
      label: 'AC utama',
      type_name: 'Split',
      brand_model: 'Model A',
      state: { power: false, temp: 22, mode: 'COOL', fan: 'AUTO', swing: false, eco: true, timer: 30 }
    },
    {
      id: 32,
      device_type_id: 2,
      remote_category: 'PROJECTOR',
      is_active: true,
      label: 'Proyektor utama',
      type_name: 'Standard',
      brand_model: 'Model B',
      state: {
        power: false,
        input: 'HDMI 1',
        volume: 18,
        muted: false,
        blank: false,
        frozen: false,
        aspect: '16:9',
        keystone: 0,
        focus: 0
      }
    }
  ],
  telemetry: [{ room_temp: '24.50', recorded_at: '2026-12-17T08:00:00.000Z' }],
  logs: [{ action: 'POWER', remote_label: 'AC utama', user_name: 'Operator', created_at: '2026-12-17T08:00:00.000Z' }]
};
const deviceTypes = [
  { id: 1, category: 'AC', type_name: 'Split', brand_model: 'Model A' },
  { id: 2, category: 'PROJECTOR', type_name: 'Standard', brand_model: 'Model B' },
  { id: 3, category: 'AC', type_name: 'Cassette', brand_model: 'Model C' },
  { id: 4, category: 'PROJECTOR', type_name: 'Short Throw', brand_model: 'Model D' }
];

function render(view, locals) {
  return ejs.renderFile(path.join(views, view), locals);
}

test('login view renders an accessible form and shared assets', async () => {
  const html = await render('pages/login.ejs', { title: 'Masuk', page: 'login' });
  assert.match(html, /data-login-form/);
  assert.match(html, /autocomplete="username"/);
  assert.match(html, /name="password"[^>]*minlength="4"/);
  assert.doesNotMatch(html, /name="password"[^>]*pattern=/);
  assert.match(html, /\/js\/pages\/login\.js/);
});

test('dashboard and room list render database-provided room information', async () => {
  const dashboard = await render('pages/dashboard.ejs', {
    title: 'Dashboard',
    page: 'dashboard',
    user: admin,
    rooms: [room],
    summary: { roomCount: 1, averageTemperature: '24.5', measuredRooms: 1, activeProjectors: 0, remoteCount: 2 }
  });
  const list = await render('pages/rooms/index.ejs', {
    title: 'Ruangan',
    page: 'rooms',
    user,
    rooms: [room]
  });
  assert.match(dashboard, /Remote terdaftar/);
  assert.match(dashboard, /bukan status online/);
  assert.match(dashboard, /Ruang Uji/);
  assert.match(list, /data-room-search/);
  assert.match(list, /R-012/);
});

test('room detail preserves AC controls and exposes only projector ON/OFF actions', async () => {
  const html = await render('pages/rooms/detail.ejs', {
    title: room.name,
    page: 'rooms',
    user,
    room,
    deviceTypes,
    formatDate: (value) => value ? '17 Des 2026' : 'Belum ada data',
    describeActivity
  });
  for (const action of [
    'POWER', 'SET_TEMP', 'SET_MODE', 'SET_FAN', 'SET_SWING', 'SET_ECO', 'SET_TIMER',
  ]) {
    assert.ok(html.includes(`data-action="${action}"`), `Missing preserved AC control ${action}`);
  }
  assert.match(html, /data-projector-power="ON"[^>]*>Nyalakan/);
  assert.match(html, /data-projector-power="OFF"[^>]*>Matikan/);
  assert.match(html, /Model remote yang sedang digunakan/);
  assert.match(html, /Model A · Split · sedang digunakan/);
  assert.match(html, /Model C · Cassette/);
  assert.match(html, /Model B · Standard · sedang digunakan/);
  assert.match(html, /Model D · Short Throw/);
  assert.equal((html.match(/data-remote-replacement/g) || []).length, 2);
  assert.doesNotMatch(html, /data-action="(?:SET_INPUT|SET_ASPECT|SET_VOLUME|MUTE|BLANK|FREEZE|ADJUST_KEYSTONE|ADJUST_FOCUS)"/);
  assert.doesNotMatch(html, /data-add-remote|Tambah remote/);
  assert.match(html, /Aktivitas kontrol/);
  assert.match(html, /history-device/);
  assert.match(html, /history-description/);
  assert.match(html, /history-meta/);
  assert.match(html, /Pengaturan daya diperbarui/);
  assert.match(html, /Operator/);
  assert.match(html, /Riwayat telemetri/);
  assert.match(html, /kondisi fisik perangkat tidak dapat dikonfirmasi/i);
});

test('room controls update locally, preserve AC controls, and use category-checked remote replacement', async () => {
  const [html, script, shared, legacyScript] = await Promise.all([
    render('pages/rooms/detail.ejs', {
      title: room.name,
      page: 'rooms',
      user,
      room,
      deviceTypes,
      formatDate: (value) => value ? '17 Des 2026' : 'Belum ada data',
      describeActivity
    }),
    fs.readFile(path.resolve(__dirname, '../public/js/pages/room-detail.js'), 'utf8'),
    fs.readFile(path.resolve(__dirname, '../public/js/shared.js'), 'utf8'),
    fs.readFile(path.resolve(__dirname, '../public/app.js'), 'utf8')
  ]);
  assert.match(html, /data-device-panel="AC"[^>]*data-current-state=/);
  assert.match(html, /data-device-panel="PROJECTOR"[^>]*data-current-state=/);
  assert.match(html, /data-activity-content/);
  assert.match(html, /data-setpoint-summary/);
  assert.match(html, /data-projector-summary/);
  for (const action of [
    'POWER', 'SET_TEMP', 'SET_MODE', 'SET_FAN', 'SET_SWING', 'SET_ECO', 'SET_TIMER'
  ]) {
    assert.ok(html.includes(`data-action="${action}"`), `Missing preserved AC action ${action}`);
  }
  assert.match(script, /requestApi\(`\/api\/remotes\//);
  assert.match(script, /\/remotes\/replace/);
  assert.match(script, /body: JSON\.stringify\(\{ category: panel\.dataset\.devicePanel, device_type_id: deviceTypeId \}\)/);
  assert.match(script, /data-remote-replacement/);
  assert.doesNotMatch(script, /data-add-remote|\/api\/rooms\/[\s\S]*\/remotes`/);
  assert.doesNotMatch(script, /(?:SET_INPUT|SET_ASPECT|SET_VOLUME|MUTE|BLANK|FREEZE|ADJUST_KEYSTONE|ADJUST_FOCUS)/);
  assert.doesNotMatch(legacyScript, /(?:SET_INPUT|SET_ASPECT|SET_VOLUME|MUTE|BLANK|FREEZE|ADJUST_KEYSTONE|ADJUST_FOCUS)|data-add-remote/);
  assert.match(legacyScript, /data-action="POWER" data-value="true"/);
  assert.match(legacyScript, /data-action="POWER" data-value="false"/);
  assert.match(legacyScript, /\/remotes\/replace/);
  assert.match(legacyScript, /data-remote-replacement/);
  assert.match(script, /appendActivity\(result\.activity\)/);
  const saveControl = script.slice(script.indexOf('function saveControl'), script.indexOf('function getIntentValue'));
  assert.doesNotMatch(saveControl, /fetchRoomDocument|refreshActivity|GET/);
  assert.match(script, /function updateControlValues\(panel, state, action = null\)/);
  assert.match(saveControl, /applyRemote\(panel, result\.remote, action\)/);
  assert.match(script, /updateControlValues\(panel, getRemoteState\(panel\), action\)/);
  assert.match(script, /const controlQueues = new WeakMap\(\)/);
  assert.match(script, /setPanelBusy/);
  assert.doesNotMatch(script, /window\.location\.reload/);
  assert.match(shared, /response\.status === 401[\s\S]*session-expired/);
  assert.match(shared, /window\.location\.assign\('\/login\?notice=session-expired'\)/);
  assert.match(shared, /data-toast-close/);
});

test('rooms without configured remotes can choose a model from the catalog', async () => {
  const incompleteRoom = { ...room, remotes: [room.remotes[0]] };
  const html = await render('pages/rooms/detail.ejs', {
    title: incompleteRoom.name,
    page: 'rooms',
    user,
    room: incompleteRoom,
    deviceTypes,
    formatDate: (value) => value ? '17 Des 2026' : 'Belum ada data',
    describeActivity
  });
  assert.match(html, /Remote proyektor belum dipilih/);
  assert.match(html, /Model D · Short Throw/);
  assert.match(html, /Pilih model dari katalog/);
  assert.match(html, /data-device-panel="PROJECTOR"[^>]*data-remote-active="false"/);
  assert.match(html, /data-projector-power="ON"[^>]*disabled/);
  assert.doesNotMatch(html, /data-add-remote|Tambah remote/);
});

test('admin views render existing room and device-type actions', async () => {
  const newRoom = await render('pages/rooms/new.ejs', {
    title: 'Tambah ruangan',
    page: 'rooms',
    user: admin,
    pageScript: '/js/pages/admin.js'
  });
  const types = await render('pages/admin/device-types.ejs', {
    title: 'Tipe perangkat',
    page: 'device-types',
    user: admin,
    pageScript: '/js/pages/admin.js',
    deviceTypes
  });
  assert.match(newRoom, /data-create-room/);
  assert.match(types, /data-create-device-type/);
  assert.match(types, /Model B/);
});

test('workspace keeps a shared sidebar drawer, profile menu, and explicit logout confirmation', async () => {
  const html = await render('pages/dashboard.ejs', {
    title: 'Dashboard',
    page: 'dashboard',
    user: admin,
    rooms: [],
    summary: { roomCount: 0, averageTemperature: null, measuredRooms: 0, activeProjectors: 0, remoteCount: 0 }
  });
  assert.match(html, /data-sidebar-open/);
  assert.match(html, /data-sidebar-overlay/);
  assert.match(html, /Manajemen pengguna/);
  assert.match(html, /data-profile-toggle/);
  assert.match(html, /data-logout-open/);
  assert.match(html, /Yakin ingin logout/);
  assert.doesNotMatch(html, /data-logout-confirm[^>]*hidden/);
});

test('profile and user administration templates never contain password hashes or plaintext fields', async () => {
  const profile = await render('pages/profile.ejs', {
    title: 'Profil saya',
    page: 'profile',
    user,
    account: {
      id: 8,
      name: user.name,
      email: 'operator@example.test',
      username: 'operator',
      usertype: 'user',
      is_active: true,
      created_at: '2026-12-17T08:00:00.000Z'
    },
    formatDate: () => '17 Des 2026',
    csrfToken: 'test-csrf-token'
  });
  const users = await render('pages/admin/users.ejs', {
    title: 'Manajemen pengguna',
    page: 'users',
    user: admin,
    users: [{
      id: 9,
      name: 'Another User',
      email: 'another@example.test',
      username: 'another',
      usertype: 'user',
      is_active: true,
      created_at: '2026-12-17T08:00:00.000Z'
    }],
    total: 1,
    limit: 20,
    formatDate: () => '17 Des 2026',
    csrfToken: 'test-csrf-token'
  });
  assert.match(profile, /name="current_password"/);
  assert.match(profile, /name="confirm_password"/);
  assert.match(profile, /name="email"/);
  assert.match(profile, /name="new_password"[^>]*minlength="4"/);
  assert.doesNotMatch(profile, /name="new_password"[^>]*pattern=/);
  assert.match(profile, /test-csrf-token/);
  assert.match(users, /data-user-create/);
  assert.match(users, /name="password"[^>]*minlength="4"/);
  assert.doesNotMatch(users, /name="password"[^>]*pattern=/);
  assert.match(users, /data-user-action="status"/);
  assert.doesNotMatch(profile + users, /password_hash/);
});

test('form labels, inputs, and helper text stay inside their field on every MPA form', async () => {
  const [profile, users, rooms, types, stylesheet, userScript] = await Promise.all([
    render('pages/profile.ejs', {
      title: 'Profil saya',
      page: 'profile',
      user,
      account: {
        id: 8,
        name: user.name,
        email: 'operator@example.test',
        username: 'operator',
        usertype: 'user',
        is_active: true,
        created_at: '2026-12-17T08:00:00.000Z'
      },
      formatDate: () => '17 Des 2026',
      csrfToken: 'test-csrf-token'
    }),
    render('pages/admin/users.ejs', {
      title: 'Manajemen pengguna',
      page: 'users',
      user: admin,
      users: [],
      total: 0,
      limit: 20,
      formatDate: () => '17 Des 2026',
      csrfToken: 'test-csrf-token'
    }),
    render('pages/rooms/new.ejs', {
      title: 'Tambah ruangan',
      page: 'rooms',
      user: admin,
      pageScript: '/js/pages/admin.js'
    }),
    render('pages/admin/device-types.ejs', {
      title: 'Tipe perangkat',
      page: 'device-types',
      user: admin,
      pageScript: '/js/pages/admin.js',
      deviceTypes: []
    }),
    fs.readFile(path.resolve(__dirname, '../public/css/app.css'), 'utf8'),
    fs.readFile(path.resolve(__dirname, '../public/js/pages/users.js'), 'utf8')
  ]);
  for (const html of [profile, users, rooms, types]) {
    const fields = [...html.matchAll(/<div class="form-field">([\s\S]*?)<\/div>/g)];
    assert.ok(fields.length, 'Expected form fields to use the shared field wrapper');
    for (const [, field] of fields) {
      const label = field.match(/<label for="([^"]+)">/);
      const control = field.match(/<(?:input|select)\b[^>]*\bid="([^"]+)"/);
      assert.ok(label, `Field is missing a label: ${field}`);
      assert.ok(control, `Field is missing an input: ${field}`);
      assert.equal(label[1], control[1], 'Label must reference its field control');
    }
  }
  assert.match(users, /<div class="form-field"><label for="new-user-password">Password awal<\/label><input[^>]*name="password"[^>]*><small class="field-help">Minimal 4 karakter/);
  assert.match(profile, /<div class="form-field"><label for="new-password">Password baru<\/label><input[^>]*name="new_password"[^>]*><small class="field-help">Minimal 4 karakter/);
  assert.match(userScript, /helper\.className = 'field-help'[\s\S]*?input\.parentElement\.append\(helper\)/);
  assert.match(userScript, /const field = document\.createElement\('div'\);\s*field\.className = 'form-field'/);
  assert.match(stylesheet, /@media \(max-width: 680px\)[\s\S]*?\.user-create-form \{ grid-template-columns: 1fr; \}/);
  assert.match(stylesheet, /@media \(max-width: 680px\)[\s\S]*?\.account-dialog \.form-stack \{ grid-template-columns: 1fr; \}/);
});

test('mobile sidebar remains a left drawer with hamburger and no horizontal nav replacement', async () => {
  const [layout, stylesheet] = await Promise.all([
    fs.readFile(path.join(views, 'layouts/workspace.ejs'), 'utf8'),
    fs.readFile(path.resolve(__dirname, '../public/css/app.css'), 'utf8')
  ]);
  assert.match(layout, /data-sidebar-open/);
  assert.match(layout, /data-sidebar-overlay/);
  assert.match(stylesheet, /\.sidebar\.is-open\s*\{\s*transform:\s*translateX\(0\)/);
  assert.match(stylesheet, /\.sidebar-overlay:not\(\[hidden\]\)/);
  assert.doesNotMatch(stylesheet, /@media\s*\(max-width:\s*680px\)[\s\S]*?\.primary-nav\s*\{\s*display:\s*flex/);
});

test('administrator reset password form uses length-only validation', async () => {
  const script = await fs.readFile(path.resolve(__dirname, '../public/js/pages/users.js'), 'utf8');
  assert.match(script, /password\.minLength = 4/);
  assert.match(script, /confirm\.minLength = 4/);
  assert.doesNotMatch(script, /password\.pattern\s*=/);
  assert.match(script, /values\.new_password\.length < 4/);
});
