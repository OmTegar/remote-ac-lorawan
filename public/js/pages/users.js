const rowsContainer = document.querySelector('[data-user-rows]');
const searchInput = document.querySelector('[data-user-search]');
const loadingLabel = document.querySelector('[data-user-loading]');
const listError = document.querySelector('[data-user-error]');
const emptyLabel = document.querySelector('[data-user-empty]');
const totalLabel = document.querySelector('[data-user-total]');
const pageLabel = document.querySelector('[data-page-label]');
const previousButton = document.querySelector('[data-page-prev]');
const nextButton = document.querySelector('[data-page-next]');
const accountDialog = document.querySelector('[data-user-dialog]');
const dialogTitle = accountDialog.querySelector('[data-dialog-title]');
const dialogForm = accountDialog.querySelector('[data-dialog-form]');
const dialogError = accountDialog.querySelector('[data-dialog-error]');
const pageSize = 20;
const currentUserId = Number(document.querySelector('[data-current-user-id]')?.value);
let offset = 0;
let total = Number(totalLabel.textContent);
let searchTimer;

function appendField(form, labelText, name, type = 'text', value = '') {
  const field = document.createElement('div');
  field.className = 'form-field';
  const label = document.createElement('label');
  const inputId = `user-dialog-${name}`;
  label.htmlFor = inputId;
  label.textContent = labelText;
  const input = document.createElement('input');
  input.id = inputId;
  input.name = name;
  input.type = type;
  input.value = value;
  input.required = true;
  input.maxLength = type === 'email' ? 160 : type === 'password' ? 200 : name === 'name' ? 120 : 60;
  field.append(label, input);
  form.append(field);
  if (name === 'username') {
    input.minLength = 3;
    input.pattern = '[A-Za-z0-9._-]+';
    input.autocomplete = 'username';
  }
  if (type === 'email') input.autocomplete = 'email';
  return input;
}

function appendRoleField(form, value) {
  const field = document.createElement('div');
  field.className = 'form-field';
  const label = document.createElement('label');
  label.htmlFor = 'user-dialog-usertype';
  label.textContent = 'Hak akses';
  const select = document.createElement('select');
  select.id = 'user-dialog-usertype';
  select.name = 'usertype';
  for (const [role, title] of [['user', 'Pengguna'], ['admin', 'Administrator']]) {
    const option = document.createElement('option');
    option.value = role;
    option.textContent = title;
    option.selected = role === value;
    select.append(option);
  }
  field.append(label, select);
  form.append(field);
}

function appendHelper(input, message) {
  const helper = document.createElement('small');
  helper.className = 'field-help';
  helper.textContent = message;
  input.parentElement.append(helper);
}

function addDialogActions(form, label = 'Simpan') {
  if (!dialogError.parentElement || dialogError.parentElement !== form) form.append(dialogError);
  const actions = document.createElement('div');
  actions.className = 'form-actions';
  const cancel = document.createElement('button');
  cancel.className = 'button button-secondary';
  cancel.type = 'button';
  cancel.textContent = 'Batal';
  cancel.addEventListener('click', () => accountDialog.close());
  const submit = document.createElement('button');
  submit.className = 'button button-primary';
  submit.type = 'submit';
  submit.textContent = label;
  actions.append(cancel, submit);
  form.append(actions);
}

function setDialog(kind, account) {
  dialogForm.replaceChildren();
  dialogError.textContent = '';
  dialogForm.dataset.kind = kind;
  dialogForm.dataset.userId = account.id;
  if (kind === 'edit') {
    dialogTitle.textContent = `Edit akun ${account.name}`;
    appendField(dialogForm, 'Nama lengkap', 'name', 'text', account.name);
    appendField(dialogForm, 'Alamat email', 'email', 'email', account.email);
    appendField(dialogForm, 'Username', 'username', 'text', account.username);
    appendRoleField(dialogForm, account.usertype);
    addDialogActions(dialogForm, 'Simpan perubahan');
  } else if (kind === 'password') {
    dialogTitle.textContent = `Reset password ${account.name}`;
    const password = appendField(dialogForm, 'Password baru', 'new_password', 'password');
    password.minLength = 4;
    password.maxLength = 200;
    password.autocomplete = 'new-password';
    appendHelper(password, 'Minimal 4 karakter. Kombinasi karakter bebas.');
    const confirm = appendField(dialogForm, 'Konfirmasi password baru', 'confirm_password', 'password');
    confirm.minLength = 4;
    confirm.maxLength = 200;
    confirm.autocomplete = 'new-password';
    addDialogActions(dialogForm, 'Reset password');
  } else {
    const isActive = account.is_active;
    dialogTitle.textContent = isActive ? `Nonaktifkan ${account.name}?` : `Aktifkan ${account.name}?`;
    const description = document.createElement('p');
    description.className = 'muted';
    description.textContent = isActive
      ? 'Akun tidak dapat login lagi. Histori aktivitas tetap dipertahankan dan akun dapat diaktifkan kembali.'
      : 'Pengguna akan dapat login kembali menggunakan akun yang sudah ada.';
    dialogForm.append(description);
    dialogForm.dataset.active = String(!isActive);
    addDialogActions(dialogForm, isActive ? 'Nonaktifkan akun' : 'Aktifkan akun');
  }
  accountDialog.showModal();
  dialogForm.querySelector('input, select, button')?.focus();
}

function createRow(account) {
  const row = document.createElement('tr');
  row.dataset.userRow = account.id;
  const name = document.createElement('td');
  const strong = document.createElement('strong');
  strong.textContent = account.name;
  name.append(strong);
  const identity = document.createElement('td');
  identity.append(document.createTextNode(account.email));
  const username = document.createElement('small');
  username.textContent = `@${account.username}`;
  identity.append(username);
  const role = document.createElement('td');
  role.textContent = account.usertype === 'admin' ? 'Administrator' : 'Pengguna';
  const created = document.createElement('td');
  created.textContent = account.created_at
    ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium' }).format(new Date(account.created_at))
    : '—';
  const status = document.createElement('td');
  const badge = document.createElement('span');
  badge.className = `status-label ${account.is_active ? 'user-status-active' : 'user-status-inactive'}`;
  badge.textContent = account.is_active ? 'Aktif' : 'Nonaktif';
  status.append(badge);
  const actionCell = document.createElement('td');
  const actions = document.createElement('div');
  actions.className = 'user-row-actions';
  if (Number(account.id) === currentUserId) {
    actions.textContent = 'Akun Anda — kelola di Profil Saya';
  } else {
    const edit = document.createElement('button');
    edit.className = 'button button-secondary';
    edit.type = 'button';
    edit.textContent = 'Edit';
    edit.dataset.userAction = 'edit';
    const reset = document.createElement('button');
    reset.className = 'button button-secondary';
    reset.type = 'button';
    reset.textContent = 'Reset password';
    reset.dataset.userAction = 'password';
    const toggle = document.createElement('button');
    toggle.className = `button ${account.is_active ? 'button-danger' : 'button-secondary'}`;
    toggle.type = 'button';
    toggle.textContent = account.is_active ? 'Nonaktifkan' : 'Aktifkan';
    toggle.dataset.userAction = 'status';
    toggle.dataset.active = String(account.is_active);
    for (const button of [edit, reset, toggle]) {
      button.dataset.userId = account.id;
      actions.append(button);
    }
  }
  actionCell.append(actions);
  row.append(name, identity, role, created, status, actionCell);
  return row;
}

function updatePagination(count) {
  total = count;
  totalLabel.textContent = count;
  const first = count && rowsContainer.children.length ? offset + 1 : 0;
  const last = Math.min(offset + rowsContainer.children.length, count);
  pageLabel.textContent = `Menampilkan ${first}–${last} dari ${count}`;
  previousButton.disabled = offset <= 0;
  nextButton.disabled = offset + pageSize >= count;
  emptyLabel.hidden = rowsContainer.children.length > 0;
}

async function loadUsers() {
  loadingLabel.hidden = false;
  listError.textContent = '';
  try {
    const params = new URLSearchParams({
      search: searchInput.value.trim(),
      limit: pageSize,
      offset
    });
    const result = await requestApi(`/api/users?${params}`);
    rowsContainer.replaceChildren(...result.users.map(createRow));
    updatePagination(result.total);
  } catch (error) {
    listError.textContent = `Data pengguna tidak berhasil dimuat: ${error.message}`;
  } finally {
    loadingLabel.hidden = true;
  }
}

document.querySelector('[data-user-create]')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const submit = form.querySelector('button[type="submit"]');
  const error = form.querySelector('[data-create-error]');
  error.textContent = '';
  submit.disabled = true;
  try {
    await requestApi('/api/users', {
      method: 'POST',
      body: JSON.stringify(Object.fromEntries(new FormData(form)))
    });
    form.reset();
    form.closest('details').open = false;
    offset = 0;
    await loadUsers();
    showToast('Akun pengguna berhasil dibuat.');
  } catch (requestError) {
    error.textContent = requestError.message;
  } finally {
    submit.disabled = false;
  }
});

rowsContainer?.addEventListener('click', (event) => {
  const button = event.target.closest('[data-user-action]');
  if (!button) return;
  const account = {
    id: Number(button.dataset.userId),
    name: button.closest('tr').dataset.userName,
    email: button.closest('tr').dataset.userEmail,
    username: button.closest('tr').dataset.userUsername,
    usertype: button.closest('tr').dataset.userRole,
    is_active: button.dataset.active !== 'false'
  };
  setDialog(button.dataset.userAction, account);
});

dialogForm?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const submit = dialogForm.querySelector('button[type="submit"]');
  const kind = dialogForm.dataset.kind;
  const id = dialogForm.dataset.userId;
  dialogError.textContent = '';
  submit.disabled = true;
  try {
    if (kind === 'edit') {
      await requestApi(`/api/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(Object.fromEntries(new FormData(dialogForm)))
      });
    } else if (kind === 'password') {
      const values = Object.fromEntries(new FormData(dialogForm));
      if (values.new_password.length < 4) throw new Error('Password harus memiliki minimal 4 karakter.');
      if (values.new_password !== values.confirm_password) throw new Error('Konfirmasi password tidak cocok.');
      await requestApi(`/api/users/${id}/password`, {
        method: 'PATCH',
        body: JSON.stringify(values)
      });
    } else {
      await requestApi(`/api/users/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: dialogForm.dataset.active === 'true' })
      });
    }
    accountDialog.close();
    await loadUsers();
    showToast(kind === 'password' ? 'Password direset dan sesi pengguna diakhiri.' : 'Informasi akun berhasil diperbarui.');
  } catch (error) {
    dialogError.textContent = error.message;
  } finally {
    submit.disabled = false;
  }
});

searchInput?.addEventListener('input', () => {
  window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => {
    offset = 0;
    loadUsers();
  }, 250);
});
previousButton?.addEventListener('click', () => {
  offset = Math.max(0, offset - pageSize);
  loadUsers();
});
nextButton?.addEventListener('click', () => {
  if (offset + pageSize < total) {
    offset += pageSize;
    loadUsers();
  }
});
