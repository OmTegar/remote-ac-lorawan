const service = require('../services/remotes');

async function add(req, res) {
  const { device_type_id: typeId, label } = req.validated.body;
  const remote = await service.addRemote(Number(req.params.roomId), typeId, label, req.user.id);
  res.status(201).json({ remote });
}

async function activate(req, res) {
  const remote = await service.activateRemote(Number(req.params.roomId), Number(req.params.remoteId));
  res.json({ remote });
}

async function control(req, res) {
  const { action, value } = req.validated.body;
  const remote = await service.controlRemote(Number(req.params.remoteId), req.user.id, action, value);
  res.json({ remote });
}

module.exports = { add, activate, control };
