const pool = require('../config/db');
const { timedPoolQuery } = require('../utils/performance');

async function listDeviceTypes() {
  const { rows } = await timedPoolQuery(pool, 'device_types.list', 'SELECT * FROM device_types ORDER BY category, type_name, brand_model');
  return rows;
}

async function createDeviceType(input) {
  const { rows } = await pool.query(
    'INSERT INTO device_types (category, type_name, brand_model, capabilities) VALUES ($1, $2, $3, $4) RETURNING *',
    [input.category, input.type_name, input.brand_model || null, JSON.stringify(input.capabilities)]
  );
  return rows[0];
}

module.exports = { listDeviceTypes, createDeviceType };
