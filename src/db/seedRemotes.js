async function ensureRoomRemote(client, input) {
  const { rows } = await client.query(
    `SELECT id, remote_category, is_active, state
     FROM remotes
     WHERE room_id = $1 AND remote_category = $2
     ORDER BY is_active DESC, id
     LIMIT 1`,
    [input.roomId, input.category]
  );
  if (rows[0]) {
    if (!rows[0].is_active) {
      await client.query('UPDATE remotes SET is_active = TRUE WHERE id = $1', [rows[0].id]);
      return { ...rows[0], is_active: true };
    }
    return rows[0];
  }

  const { rows: inserted } = await client.query(
    `INSERT INTO remotes (room_id, device_type_id, remote_category, label, is_active, state, created_by)
     VALUES ($1, $2, $3, $4, TRUE, $5, $6) RETURNING id, remote_category, is_active, state`,
    [
      input.roomId,
      input.deviceTypeId,
      input.category,
      input.label,
      JSON.stringify(input.state),
      input.userId
    ]
  );
  return inserted[0];
}

module.exports = { ensureRoomRemote };
