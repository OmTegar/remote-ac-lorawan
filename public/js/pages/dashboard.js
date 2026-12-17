const dashboardRooms = document.querySelector('[data-dashboard-rooms]');
const dashboardEmpty = document.querySelector('[data-dashboard-empty]');
const formatDashboardDate = (value) => value
  ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
  : 'Belum ada data';

function createRoomCard(room) {
  const article = document.createElement('article');
  article.className = 'panel room-card';
  article.dataset.dashboardRoom = room.id;

  const name = document.createElement('div');
  name.className = 'room-card-name';
  const link = document.createElement('a');
  link.href = `/rooms/${encodeURIComponent(room.id)}`;
  link.textContent = room.name;
  const description = document.createElement('small');
  description.textContent = `${room.code} · ${room.floor_or_location || 'Lokasi belum diatur'}`;
  name.append(link, description);
  article.append(name);

  const values = [
    ['Suhu ruangan', room.room_temp === null ? '—' : `${room.room_temp} °C`],
    ['Setpoint AC', room.ac_temp === null ? '—' : `${room.ac_temp} °C`],
    ['Telemetri terakhir', formatDashboardDate(room.last_telemetry_at)]
  ];
  values.forEach(([label, value]) => {
    const data = document.createElement('div');
    data.className = 'room-card-data';
    const title = document.createElement('span');
    title.textContent = label;
    const reading = document.createElement('strong');
    reading.textContent = value;
    data.append(title, reading);
    article.append(data);
  });

  const open = document.createElement('a');
  open.className = 'button button-secondary';
  open.href = `/rooms/${encodeURIComponent(room.id)}`;
  open.textContent = 'Buka';
  open.setAttribute('aria-label', `Buka ${room.name}`);
  article.append(open);
  return article;
}

async function refreshDashboard() {
  const [{ rooms }, health] = await Promise.all([
    requestApi('/api/rooms'),
    requestApi('/api/health')
  ]);
  const temperatures = rooms
    .map((room) => room.room_temp === null || room.room_temp === undefined ? Number.NaN : Number(room.room_temp))
    .filter(Number.isFinite);
  const projectors = rooms.filter((room) => ['ON', 'WARMING_UP'].includes(room.projector_status)).length;
  const remoteCount = rooms.reduce((total, room) => total + (room.remotes?.length || 0), 0);

  document.querySelector('[data-metric="rooms"]').textContent = rooms.length;
  const temperatureMetric = document.querySelector('[data-metric="temperature"]');
  temperatureMetric.replaceChildren();
  if (temperatures.length) {
    temperatureMetric.append(document.createTextNode(
      (temperatures.reduce((total, temperature) => total + temperature, 0) / temperatures.length).toFixed(1)
    ));
    const unit = document.createElement('small');
    unit.textContent = '°C';
    temperatureMetric.append(unit);
  } else {
    temperatureMetric.textContent = '—';
  }
  document.querySelector('[data-metric-note="measured"]').textContent = `${temperatures.length} ruangan dengan pembacaan suhu`;
  document.querySelector('[data-metric="projectors"]').textContent = projectors;
  document.querySelector('[data-metric="remotes"]').textContent = remoteCount;

  dashboardRooms.replaceChildren(...rooms.slice(0, 5).map(createRoomCard));
  dashboardRooms.hidden = rooms.length === 0;
  dashboardEmpty.hidden = rooms.length > 0;
  const dbStatus = document.querySelector('[data-db-status]');
  dbStatus.textContent = health.database === 'connected' ? 'Database merespons' : 'Database tidak merespons';
  dbStatus.classList.toggle('status-good', health.database === 'connected');
  dbStatus.classList.toggle('status-error', health.database !== 'connected');
}

refreshDashboard().catch((error) => {
  const dbStatus = document.querySelector('[data-db-status]');
  if (dbStatus) {
    dbStatus.textContent = 'Data belum diperbarui';
    dbStatus.classList.add('status-warn');
  }
  showToast(`Data dashboard tidak berhasil diperbarui: ${error.message}`, true);
});

window.setInterval(() => {
  if (document.visibilityState === 'visible') {
    refreshDashboard().catch((error) => showToast(`Pembaruan monitoring gagal: ${error.message}`, true));
  }
}, 60_000);
