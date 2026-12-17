const express = require('express');
const controller = require('../controllers/users');
const asyncHandler = require('../middlewares/asyncHandler');
const { requireAuth, requireAdmin } = require('../middlewares/auth');
const { requireCsrf } = require('../middlewares/csrf');
const schemas = require('../validators/schemas');

const router = express.Router();
router.use(requireAuth, requireAdmin);
router.get('/', schemas.validate(schemas.userListQuery, 'query'), asyncHandler(controller.list));
router.post('/', requireCsrf, schemas.validate(schemas.userCreate), asyncHandler(controller.create));
router.patch('/:userId', requireCsrf, schemas.validate(schemas.userIdParam, 'params'), schemas.validate(schemas.userUpdate), asyncHandler(controller.update));
router.patch('/:userId/password', requireCsrf, schemas.validate(schemas.userIdParam, 'params'), schemas.validate(schemas.adminPasswordReset), asyncHandler(controller.resetPassword));
router.patch('/:userId/status', requireCsrf, schemas.validate(schemas.userIdParam, 'params'), schemas.validate(schemas.userStatus), asyncHandler(controller.updateStatus));

module.exports = router;
