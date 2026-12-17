document.querySelector('[data-create-room]')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = form.querySelector('button[type="submit"]');
  const error = form.querySelector('[data-form-error]');
  error.textContent = '';
  submit.disabled = true;
  try {
    await requestApi('/api/rooms', {
      method: 'POST',
      body: JSON.stringify(Object.fromEntries(new FormData(form)))
    });
    window.location.assign('/rooms?notice=room-created');
  } catch (requestError) {
    error.textContent = requestError.message;
    submit.disabled = false;
  }
});

document.querySelector('[data-create-device-type]')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = form.querySelector('button[type="submit"]');
  const error = form.querySelector('[data-form-error]');
  error.textContent = '';
  submit.disabled = true;
  const body = Object.fromEntries(new FormData(form));
  body.capabilities = {};
  try {
    await requestApi('/api/device-types', {
      method: 'POST',
      body: JSON.stringify(body)
    });
    window.location.assign('/admin/device-types?notice=type-created');
  } catch (requestError) {
    error.textContent = requestError.message;
    submit.disabled = false;
  }
});
