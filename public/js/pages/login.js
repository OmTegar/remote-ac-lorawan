document.querySelector('[data-login-form]')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = form.querySelector('button[type="submit"]');
  const errorMessage = form.querySelector('[data-login-error]');
  const label = form.querySelector('[data-submit-label]');
  errorMessage.textContent = '';
  submit.disabled = true;
  label.textContent = 'Memeriksa akun…';
  try {
    await requestApi('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(Object.fromEntries(new FormData(form)))
    });
    window.location.assign('/dashboard');
  } catch (error) {
    errorMessage.textContent = error.message;
    submit.disabled = false;
    label.textContent = 'Masuk';
  }
});
