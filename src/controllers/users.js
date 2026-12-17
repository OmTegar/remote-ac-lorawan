const userService = require('../services/users');

async function list(req, res) {
  const result = await userService.listUsers(req.validated.query);
  return res.json(result);
}

async function create(req, res) {
  const user = await userService.createUser(req.validated.body);
  console.info(JSON.stringify({ event: 'account.user.created', actorId: req.user.id, targetId: user.id }));
  return res.status(201).json({ user });
}

async function update(req, res) {
  const user = await userService.updateUser(
    req.validated.params.userId,
    req.user.id,
    req.validated.body
  );
  console.info(JSON.stringify({ event: 'account.user.updated', actorId: req.user.id, targetId: user.id }));
  return res.json({ user });
}

async function resetPassword(req, res) {
  const { new_password: newPassword } = req.validated.body;
  const targetId = req.validated.params.userId;
  await userService.resetUserPassword(targetId, req.user.id, newPassword);
  console.info(JSON.stringify({ event: 'account.password.reset', actorId: req.user.id, targetId }));
  return res.json({ message: 'Password pengguna berhasil direset dan seluruh sesi pengguna tersebut telah dikeluarkan.' });
}

async function updateStatus(req, res) {
  const user = await userService.setUserStatus(
    req.validated.params.userId,
    req.user.id,
    req.validated.body.is_active
  );
  console.info(JSON.stringify({
    event: user.is_active ? 'account.user.activated' : 'account.user.deactivated',
    actorId: req.user.id,
    targetId: user.id
  }));
  return res.json({ user });
}

module.exports = { list, create, update, resetPassword, updateStatus };
