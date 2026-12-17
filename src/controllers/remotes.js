const service = require('../services/remotes');
const performance = require('../utils/performance');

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
  const startedAt = performance.isEnabled() ? process.hrtime.bigint() : null;
  const result = await service.controlRemote(Number(req.params.remoteId), req.user.id, action, value);
  if (startedAt) {
    const durationMs = performance.elapsedMilliseconds(startedAt);
    performance.record('controller.remote_control', { durationMs, action });
    res.setHeader('Server-Timing', `control-service;dur=${durationMs.toFixed(2)}`);
  }
  res.json({
    remote: result.remote,
    activity: {
      ...result.activity,
      remote_id: result.remote.id,
      remote_label: result.remote.label,
      user_id: req.user.id,
      user_name: req.user.name
    }
  });
}

module.exports = { add, activate, control };
