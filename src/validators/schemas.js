const { z } = require('zod');

const idParam = z.object({ id: z.coerce.number().int().positive() });
const roomIdParam = z.object({ roomId: z.coerce.number().int().positive() });
const remoteIdParam = z.object({ remoteId: z.coerce.number().int().positive() });
const roomRemoteParams = z.object({ roomId: z.coerce.number().int().positive(), remoteId: z.coerce.number().int().positive() });
const login = z.object({ identifier: z.string().trim().min(1).max(160), password: z.string().min(4, 'Password harus memiliki minimal 4 karakter.').max(200) });
const roomCreate = z.object({
  code: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(120),
  floor_or_location: z.string().trim().max(120).optional().nullable()
});
const deviceTypeCreate = z.object({
  category: z.enum(['AC', 'PROJECTOR']),
  type_name: z.string().trim().min(1).max(100),
  brand_model: z.string().trim().max(120).optional().nullable(),
  capabilities: z.record(z.string(), z.unknown()).default({})
});
const remoteCreate = z.object({
  device_type_id: z.coerce.number().int().positive(),
  label: z.string().trim().min(1).max(120)
});
const remoteActivate = z.object({
  category: z.enum(['AC', 'PROJECTOR'])
}).strict();
const remoteReplace = z.object({
  category: z.enum(['AC', 'PROJECTOR']),
  device_type_id: z.coerce.number().int().positive()
}).strict();
const control = z.object({
  action: z.enum(['POWER', 'SET_TEMP', 'SET_MODE', 'SET_FAN', 'SET_SWING', 'SET_ECO', 'SET_TIMER']),
  value: z.unknown().optional()
});
const userIdParam = z.object({ userId: z.coerce.number().int().positive() });
const identityField = z.string().trim().min(3).max(60).regex(/^[a-zA-Z0-9._-]+$/, 'Gunakan huruf, angka, titik, garis bawah, atau tanda hubung.');
const emailField = z.string().trim().email().max(160);
const passwordField = z.string()
  .min(4, 'Password harus memiliki minimal 4 karakter.')
  .max(200, 'Password tidak boleh lebih dari 200 karakter.');
const profileUpdate = z.object({
  name: z.string().trim().min(1).max(120),
  username: identityField,
  email: emailField
}).strict();
const passwordChange = z.object({
  current_password: z.string().min(1).max(200),
  new_password: passwordField,
  confirm_password: z.string().min(1).max(200)
}).strict().refine((data) => data.new_password === data.confirm_password, {
  path: ['confirm_password'],
  message: 'Konfirmasi password tidak cocok.'
}).refine((data) => data.current_password !== data.new_password, {
  path: ['new_password'],
  message: 'Password baru harus berbeda dari password saat ini.'
});
const userCreate = z.object({
  name: z.string().trim().min(1).max(120),
  username: identityField,
  email: emailField,
  password: passwordField,
  usertype: z.enum(['admin', 'user'])
}).strict();
const userUpdate = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  username: identityField.optional(),
  email: emailField.optional(),
  usertype: z.enum(['admin', 'user']).optional(),
  is_active: z.boolean().optional()
}).strict().refine((data) => Object.keys(data).length > 0, {
  message: 'Pilih setidaknya satu informasi untuk diperbarui.'
});
const adminPasswordReset = z.object({
  new_password: passwordField,
  confirm_password: z.string().min(1).max(200)
}).strict().refine((data) => data.new_password === data.confirm_password, {
  path: ['confirm_password'],
  message: 'Konfirmasi password tidak cocok.'
});
const userStatus = z.object({ is_active: z.boolean() }).strict();
const userListQuery = z.object({
  search: z.string().trim().max(100).default(''),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0)
});

function validate(schema, target = 'body') {
  return (req, res, next) => {
    const result = schema.safeParse(req[target]);
    if (!result.success) {
      return res.status(400).json({ error: 'Data tidak valid.', details: result.error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message })) });
    }
    req.validated = { ...(req.validated || {}), [target]: result.data };
    return next();
  };
}

module.exports = {
  idParam,
  roomIdParam,
  remoteIdParam,
  roomRemoteParams,
  userIdParam,
  login,
  roomCreate,
  deviceTypeCreate,
  remoteCreate,
  remoteActivate,
  remoteReplace,
  control,
  profileUpdate,
  passwordChange,
  userCreate,
  userUpdate,
  adminPasswordReset,
  userStatus,
  userListQuery,
  validate
};
