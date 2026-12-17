const { AsyncLocalStorage } = require('node:async_hooks');

const requestContext = new AsyncLocalStorage();
let nextRequestId = 0;

function isEnabled() {
  return process.env.PERFORMANCE_LOGGING === 'true';
}

function elapsedMilliseconds(startedAt) {
  return Number(process.hrtime.bigint() - startedAt) / 1e6;
}

function record(event, fields = {}) {
  if (!isEnabled()) return;
  const context = requestContext.getStore();
  console.info(JSON.stringify({
    type: 'performance',
    event,
    timestamp: new Date().toISOString(),
    ...(context ? { requestId: context.requestId } : {}),
    ...fields
  }));
}

function poolStats(pool) {
  return {
    total: pool.totalCount,
    idle: pool.idleCount,
    waiting: pool.waitingCount
  };
}

function timedMiddleware(name, middleware) {
  return (req, res, next) => {
    if (!isEnabled()) return middleware(req, res, next);
    const startedAt = process.hrtime.bigint();
    middleware(req, res, (error) => {
      record('middleware', { name, durationMs: elapsedMilliseconds(startedAt) });
      next(error);
    });
  };
}

function requestTiming(pool) {
  return (req, res, next) => {
    if (!isEnabled()) return next();
    const startedAt = process.hrtime.bigint();
    const context = {
      requestId: ++nextRequestId,
      databaseQueryCount: 0,
      databaseQueryMs: 0,
      poolAcquireMs: 0
    };
    res.once('finish', () => {
      record('http.request', {
        method: req.method,
        route: req.route ? `${req.baseUrl}${req.route.path}` : req.path,
        status: res.statusCode,
        durationMs: elapsedMilliseconds(startedAt),
        responseBytes: Number(res.getHeader('content-length')) || null,
        databaseQueryCount: context.databaseQueryCount,
        databaseQueryMs: context.databaseQueryMs,
        poolAcquireMs: context.poolAcquireMs,
        pool: poolStats(pool)
      });
    });
    requestContext.run(context, next);
  };
}

function recordPoolAcquire(pool, label, durationMs) {
  const context = requestContext.getStore();
  if (context) context.poolAcquireMs += durationMs;
  record('database.pool_acquire', { label, durationMs, pool: poolStats(pool) });
}

async function timedPoolQuery(pool, label, sql, values = []) {
  if (!isEnabled()) return pool.query(sql, values);
  const startedAt = process.hrtime.bigint();
  try {
    return await pool.query(sql, values);
  } finally {
    const context = requestContext.getStore();
    if (context) {
      context.databaseQueryCount += 1;
      context.databaseQueryMs += elapsedMilliseconds(startedAt);
    }
    record('database.pool_query', {
      label,
      durationMs: elapsedMilliseconds(startedAt),
      pool: poolStats(pool)
    });
  }
}

async function timedClientQuery(client, pool, label, sql, values = []) {
  if (!isEnabled()) return client.query(sql, values);
  const startedAt = process.hrtime.bigint();
  try {
    return await client.query(sql, values);
  } finally {
    const context = requestContext.getStore();
    if (context) {
      context.databaseQueryCount += 1;
      context.databaseQueryMs += elapsedMilliseconds(startedAt);
    }
    record('database.client_query', {
      label,
      durationMs: elapsedMilliseconds(startedAt),
      pool: poolStats(pool)
    });
  }
}

module.exports = {
  elapsedMilliseconds,
  isEnabled,
  recordPoolAcquire,
  record,
  requestTiming,
  timedClientQuery,
  timedMiddleware,
  timedPoolQuery
};
