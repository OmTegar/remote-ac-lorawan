const express = require('express');
const controller = require('../controllers/deviceTypes');
const { requireAdmin, requireAuth } = require('../middlewares/auth');
const asyncHandler = require('../middlewares/asyncHandler');
const { deviceTypeCreate, validate } = require('../validators/schemas');

const router = express.Router();
router.use(requireAuth);
router.get('/', asyncHandler(controller.list));
router.post('/', requireAdmin, validate(deviceTypeCreate), asyncHandler(controller.create));
module.exports = router;
