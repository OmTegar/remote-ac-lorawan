const roomService = require('../services/rooms');

async function list(req, res) {
  res.json({ rooms: await roomService.listRooms() });
}

async function detail(req, res) {
  const room = await roomService.getRoom(req.params.id);
  if (!room) return res.status(404).json({ error: 'Ruangan tidak ditemukan.' });
  return res.json({ room });
}

async function create(req, res) {
  const room = await roomService.createRoom(req.validated.body);
  return res.status(201).json({ room });
}

module.exports = { list, detail, create };
