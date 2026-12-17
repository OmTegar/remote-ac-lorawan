const passport = require('passport');
const userService = require('../services/users');

function login(req, res, next) {
  passport.authenticate('local', (error, user, info) => {
    if (error) return next(error);
    if (!user) return res.status(401).json({ error: info?.message || 'Login gagal.' });
    return req.logIn(user, (loginError) => {
      if (loginError) return next(loginError);
      return res.json({ user: req.user });
    });
  })(req, res, next);
}

function logout(req, res, next) {
  req.logout((error) => {
    if (error) return next(error);
    req.session.destroy((sessionError) => {
      if (sessionError) return next(sessionError);
      res.clearCookie('remote.sid');
      return res.status(204).end();
    });
  });
}

function me(req, res) {
  res.json({ user: req.user || null });
}

async function updateProfile(req, res) {
  const user = await userService.updateOwnProfile(req.user.id, req.validated.body);
  console.info(JSON.stringify({ event: 'account.profile.updated', actorId: req.user.id, targetId: req.user.id }));
  return res.json({ user });
}

async function changePassword(req, res) {
  const { current_password: currentPassword, new_password: newPassword } = req.validated.body;
  await userService.changeOwnPassword(req.user.id, req.sessionID, currentPassword, newPassword);
  console.info(JSON.stringify({ event: 'account.password.changed', actorId: req.user.id, targetId: req.user.id }));
  return res.json({ message: 'Password berhasil diperbarui. Sesi lain telah dikeluarkan.' });
}

module.exports = { login, logout, me, updateProfile, changePassword };
