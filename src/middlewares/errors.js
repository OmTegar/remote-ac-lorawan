function notFound(req, res) {
  res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
}

function errorHandler(error, req, res, next) {
  console.error(error);
  if (res.headersSent) return next(error);
  const status = Number.isInteger(error.status) ? error.status : error.code === '23505' ? 409 : 500;
  const message = status === 500
    ? 'Terjadi kesalahan pada server.'
    : error.code === '23505'
      ? 'Data dengan nilai unik tersebut sudah ada.'
      : error.message;
  res.status(status).json({ error: message });
}

module.exports = { notFound, errorHandler };
