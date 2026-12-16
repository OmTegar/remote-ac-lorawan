const bcrypt = require('bcryptjs');
const LocalStrategy = require('passport-local').Strategy;
const pool = require('./db');

module.exports = (passport) => {
  passport.use(new LocalStrategy({ usernameField: 'identifier' }, async (identifier, password, done) => {
    try {
      const { rows } = await pool.query(
        'SELECT id, name, username, email, password_hash, usertype, is_active FROM users WHERE lower(email) = lower($1) OR lower(username) = lower($1) LIMIT 1',
        [identifier]
      );
      const user = rows[0];
      if (!user || !user.is_active || !(await bcrypt.compare(password, user.password_hash))) {
        return done(null, false, { message: 'Email/username atau password tidak cocok.' });
      }
      return done(null, { id: user.id, name: user.name, username: user.username, email: user.email, usertype: user.usertype });
    } catch (error) {
      return done(error);
    }
  }));

  passport.serializeUser((user, done) => done(null, user.id));
  passport.deserializeUser(async (id, done) => {
    try {
      const { rows } = await pool.query(
        'SELECT id, name, username, email, usertype FROM users WHERE id = $1 AND is_active = TRUE',
        [id]
      );
      done(null, rows[0] || false);
    } catch (error) {
      done(error);
    }
  });
};
