function requireAuth(req, res, next) {
  if (req.isAuthenticated?.()) return next();
  return res.status(401).json({ error: 'Silakan login terlebih dahulu.' });
}

function requireAdmin(req, res, next) {
  if (req.user?.usertype === 'admin') return next();
  return res.status(403).json({ error: 'Aksi ini hanya tersedia untuk admin.' });
}

module.exports = { requireAuth, requireAdmin };
