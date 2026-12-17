const roomSearch = document.querySelector('[data-room-search]');
const roomCards = [...document.querySelectorAll('[data-room-card]')];
const roomCount = document.querySelector('[data-room-count]');
const emptyState = document.querySelector('[data-room-empty]');

roomSearch?.addEventListener('input', () => {
  const query = roomSearch.value.trim().toLocaleLowerCase('id');
  let visible = 0;
  roomCards.forEach((card) => {
    const matches = card.dataset.search.includes(query);
    card.hidden = !matches;
    if (matches) visible += 1;
  });
  if (roomCount) roomCount.textContent = visible;
  if (emptyState) {
    emptyState.hidden = visible > 0;
    if (visible === 0 && roomCards.length > 0) {
      emptyState.querySelector('[data-empty-title]').textContent = 'Tidak ada ruangan yang cocok';
      emptyState.querySelector('[data-empty-description]').textContent = 'Coba kata pencarian lain.';
    }
  }
});
