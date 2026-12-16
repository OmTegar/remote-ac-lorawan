const service = require('../services/deviceTypes');

async function list(req, res) {
  res.json({ deviceTypes: await service.listDeviceTypes() });
}

async function create(req, res) {
  const deviceType = await service.createDeviceType(req.validated.body);
  res.status(201).json({ deviceType });
}

module.exports = { list, create };
