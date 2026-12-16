const { z } = require('zod');

const idParam = z.object({ id: z.coerce.number().int().positive() });
const roomIdParam = z.object({ roomId: z.coerce.number().int().positive() });
const remoteIdParam = z.object({ remoteId: z.coerce.number().int().positive() });
const roomRemoteParams = z.object({ roomId: z.coerce.number().int().positive(), remoteId: z.coerce.number().int().positive() });
const login = z.object({ identifier: z.string().trim().min(1).max(160), password: z.string().min(1).max(200) });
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
const control = z.object({
  action: z.enum(['POWER', 'SET_TEMP', 'SET_MODE', 'SET_FAN', 'SET_SWING', 'SET_ECO', 'SET_TIMER', 'SET_INPUT', 'SET_VOLUME', 'MUTE', 'BLANK', 'FREEZE', 'SET_ASPECT', 'ADJUST_KEYSTONE', 'ADJUST_FOCUS']),
  value: z.unknown().optional()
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

module.exports = { idParam, roomIdParam, remoteIdParam, roomRemoteParams, login, roomCreate, deviceTypeCreate, remoteCreate, control, validate };
