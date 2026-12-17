const crypto = require('node:crypto');

function createToken(req) {
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  }
  return req.session.csrfToken;
}

function requireCsrf(req, res, next) {
  const expected = req.session?.csrfToken;
  const supplied = req.get('x-csrf-token');
  if (typeof expected !== 'string' || typeof supplied !== 'string') {
    return res.status(403).json({ error: 'Token keamanan tidak valid. Muat ulang halaman dan coba lagi.' });
  }
  const expectedBuffer = Buffer.from(expected);
  const suppliedBuffer = Buffer.from(supplied);
  if (expectedBuffer.length !== suppliedBuffer.length || !crypto.timingSafeEqual(expectedBuffer, suppliedBuffer)) {
    return res.status(403).json({ error: 'Token keamanan tidak valid. Muat ulang halaman dan coba lagi.' });
  }
  return next();
}

module.exports = { createToken, requireCsrf };
