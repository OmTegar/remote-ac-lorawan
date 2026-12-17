const express = require('express');
const controller = require('../controllers/pages');
const asyncHandler = require('../middlewares/asyncHandler');

const router = express.Router();

router.get('/', controller.home);
router.get('/login', controller.login);
router.get('/dashboard', asyncHandler(controller.dashboard));
router.get('/rooms', asyncHandler(controller.rooms));
router.get('/rooms/new', controller.requireAdmin, controller.newRoom);
router.get('/rooms/:id', asyncHandler(controller.roomDetail));
router.get('/admin/device-types', controller.requireAdmin, asyncHandler(controller.deviceTypes));
router.get('/profile', controller.requirePageAuth, controller.prepareCsrf, asyncHandler(controller.profile));
router.get('/admin/users', controller.requireAdmin, controller.prepareCsrf, asyncHandler(controller.users));
router.use(controller.pageError);

module.exports = router;
