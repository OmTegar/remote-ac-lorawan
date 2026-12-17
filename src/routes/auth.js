const express = require('express');
const controller = require('../controllers/auth');
const { requireAuth } = require('../middlewares/auth');
const { requireCsrf } = require('../middlewares/csrf');
const schemas = require('../validators/schemas');
const asyncHandler = require('../middlewares/asyncHandler');

const router = express.Router();
router.post('/login', schemas.validate(schemas.login), controller.login);
router.post('/logout', requireAuth, controller.logout);
router.patch('/profile', requireAuth, requireCsrf, schemas.validate(schemas.profileUpdate), asyncHandler(controller.updateProfile));
router.patch('/password', requireAuth, requireCsrf, schemas.validate(schemas.passwordChange), asyncHandler(controller.changePassword));
router.get('/me', controller.me);
module.exports = router;
