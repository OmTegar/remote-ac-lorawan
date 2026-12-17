const profileForm = document.querySelector('[data-profile-form]');
const passwordForm = document.querySelector('[data-password-form]');

profileForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = form.querySelector('button[type="submit"]');
  const error = form.querySelector('[data-profile-error]');
  error.textContent = '';
  submit.disabled = true;
  try {
    await requestApi('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(Object.fromEntries(new FormData(form)))
    });
    window.location.assign('/profile?notice=profile-updated');
  } catch (requestError) {
    error.textContent = requestError.message;
    submit.disabled = false;
  }
});

passwordForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = form.querySelector('button[type="submit"]');
  const error = form.querySelector('[data-password-error]');
  const values = Object.fromEntries(new FormData(form));
  error.textContent = '';
  if (values.new_password.length < 4) {
    error.textContent = 'Password baru harus memiliki minimal 4 karakter.';
    return;
  }
  if (values.new_password !== values.confirm_password) {
    error.textContent = 'Konfirmasi password tidak cocok.';
    return;
  }
  submit.disabled = true;
  try {
    const result = await requestApi('/api/auth/password', {
      method: 'PATCH',
      body: JSON.stringify(values)
    });
    form.reset();
    showToast(result.message);
    submit.disabled = false;
  } catch (requestError) {
    error.textContent = requestError.message;
    submit.disabled = false;
  }
});

if (window.location.hash === '#change-password') {
  document.querySelector('#change-password input')?.focus({ preventScroll: true });
  document.querySelector('#change-password')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
