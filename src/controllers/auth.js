const passport = require('passport');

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

module.exports = { login, logout, me };
