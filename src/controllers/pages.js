const roomService = require('../services/rooms');
const deviceTypeService = require('../services/deviceTypes');
const userService = require('../services/users');
const { createToken } = require('../middlewares/csrf');
const { describeActivity } = require('../utils/activity');

function isAuthenticated(req) {
  return Boolean(req.isAuthenticated?.());
}

function home(req, res) {
  return res.redirect(isAuthenticated(req) ? '/dashboard' : '/login');
}

function login(req, res) {
  if (isAuthenticated(req)) return res.redirect('/dashboard');
  return res.render('pages/login', { title: 'Masuk', page: 'login' });
}

function requireAdmin(req, res, next) {
  if (!isAuthenticated(req)) return res.redirect('/login');
  if (req.user.usertype !== 'admin') return res.redirect('/dashboard?notice=admin-required');
  return next();
}

function requirePageAuth(req, res, next) {
  if (isAuthenticated(req)) return next();
  return res.redirect('/login');
}

function prepareCsrf(req, res, next) {
  res.locals.csrfToken = createToken(req);
  return next();
}

async function dashboard(req, res) {
  if (!isAuthenticated(req)) return res.redirect('/login');
  const rooms = await roomService.listRooms();
  const temperatures = rooms
    .map((room) => room.room_temp === null || room.room_temp === undefined ? Number.NaN : Number(room.room_temp))
    .filter(Number.isFinite);
  const activeProjectors = rooms.filter((room) => ['ON', 'WARMING_UP'].includes(room.projector_status)).length;
  const remoteCount = rooms.reduce((total, room) => total + (room.remotes?.length || 0), 0);
  return res.render('pages/dashboard', {
    title: 'Dashboard',
    page: 'dashboard',
    user: req.user,
    rooms,
    summary: {
      roomCount: rooms.length,
      averageTemperature: temperatures.length
        ? (temperatures.reduce((total, temperature) => total + temperature, 0) / temperatures.length).toFixed(1)
        : null,
      measuredRooms: temperatures.length,
      activeProjectors,
      remoteCount
    }
  });
}

async function rooms(req, res) {
  if (!isAuthenticated(req)) return res.redirect('/login');
  const roomList = await roomService.listRooms();
  return res.render('pages/rooms/index', {
    title: 'Ruangan',
    page: 'rooms',
    user: req.user,
    rooms: roomList
  });
}

function newRoom(req, res) {
  return res.render('pages/rooms/new', {
    title: 'Tambah ruangan',
    page: 'rooms',
    user: req.user
  });
}

async function roomDetail(req, res) {
  if (!isAuthenticated(req)) return res.redirect('/login');
  if (!/^[1-9]\d*$/.test(req.params.id)) return res.status(404).render('pages/not-found', {
    title: 'Ruangan tidak ditemukan',
    page: 'rooms',
    user: req.user
  });
  const room = await roomService.getRoom(Number(req.params.id));
  if (!room) return res.status(404).render('pages/not-found', {
    title: 'Ruangan tidak ditemukan',
    page: 'rooms',
    user: req.user
  });
  const deviceTypes = await deviceTypeService.listDeviceTypes();
  return res.render('pages/rooms/detail', {
    title: room.name,
    page: 'rooms',
    user: req.user,
    room,
    deviceTypes,
    formatDate,
    describeActivity
  });
}

async function deviceTypes(req, res) {
  const types = await deviceTypeService.listDeviceTypes();
  return res.render('pages/admin/device-types', {
    title: 'Tipe perangkat',
    page: 'device-types',
    user: req.user,
    deviceTypes: types
  });
}

async function profile(req, res) {
  const account = await userService.getUserById(req.user.id);
  if (!account) return res.redirect('/login');
  return res.render('pages/profile', {
    title: 'Profil saya',
    page: 'profile',
    user: req.user,
    account,
    formatDate,
    csrfToken: res.locals.csrfToken
  });
}

async function users(req, res) {
  const result = await userService.listUsers({ search: '', limit: 20, offset: 0 });
  return res.render('pages/admin/users', {
    title: 'Manajemen pengguna',
    page: 'users',
    user: req.user,
    users: result.users,
    total: result.total,
    limit: result.limit,
    csrfToken: res.locals.csrfToken,
    formatDate
  });
}

function pageError(error, req, res, next) {
  if (res.headersSent) return next(error);
  console.error(error);
  return res.status(500).render('pages/error', {
    title: 'Terjadi kendala',
    page: '',
    user: req.user || null
  });
}

function formatDate(value) {
  if (!value) return 'Belum ada data';
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(new Date(value));
}

module.exports = {
  home,
  login,
  requireAdmin,
  dashboard,
  rooms,
  newRoom,
  roomDetail,
  deviceTypes,
  requirePageAuth,
  prepareCsrf,
  profile,
  users,
  pageError,
  formatDate
};
