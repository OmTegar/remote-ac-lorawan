const path = require('node:path');
const express = require('express');
const session = require('express-session');
const connectPgSimple = require('connect-pg-simple');
const passport = require('passport');
const helmet = require('helmet');
const morgan = require('morgan');
const { rateLimit } = require('express-rate-limit');
const pool = require('./config/db');
const configurePassport = require('./config/passport');
const authRoutes = require('./routes/auth');
const roomRoutes = require('./routes/rooms');
const deviceTypeRoutes = require('./routes/deviceTypes');
const remoteRoutes = require('./routes/remotes');
const userRoutes = require('./routes/users');
const pageRoutes = require('./routes/pages');
const { notFound, errorHandler } = require('./middlewares/errors');
const performance = require('./utils/performance');

if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
  throw new Error('SESSION_SECRET must contain at least 32 characters.');
}

const app = express();
const PgSession = connectPgSimple(session);
const secureCookie = process.env.SESSION_COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production';

app.set('view engine', 'ejs');
app.set('views', path.resolve(__dirname, 'views'));
if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      styleSrc: ["'self'", 'https://fonts.googleapis.com'],
      styleSrcAttr: ["'unsafe-inline'"],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:']
    }
  }
}));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(performance.requestTiming(pool));
app.use(express.json({ limit: '100kb' }));
const sessionMiddleware = session({
  name: 'remote.sid',
  store: new PgSession({ pool, tableName: 'session', createTableIfMissing: false }),
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, secure: secureCookie, sameSite: 'lax', maxAge: 8 * 60 * 60 * 1000 }
});
app.use(performance.timedMiddleware('session', sessionMiddleware));
configurePassport(passport);
app.use(performance.timedMiddleware('passport.initialize', passport.initialize()));
app.use(performance.timedMiddleware('passport.session', passport.session()));
app.use((req, res, next) => {
  res.locals.csrfToken = req.session?.csrfToken || null;
  res.locals.performanceLogging = performance.isEnabled();
  next();
});

app.get('/api/health', async (req, res, next) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected', timestamp: new Date().toISOString() });
  } catch (error) {
    next(error);
  }
});
app.use('/api/auth/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-7', legacyHeaders: false }));
app.use('/api/auth', authRoutes);
app.use('/api/rooms', roomRoutes);
app.use('/api/device-types', deviceTypeRoutes);
app.use('/api/remotes', remoteRoutes);
app.use('/api/users', userRoutes);
app.use('/', pageRoutes);
app.use(express.static(path.resolve(__dirname, '../public')));
app.use('/api', notFound);
app.use(notFound);
app.use(errorHandler);

module.exports = app;
