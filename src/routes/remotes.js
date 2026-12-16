const express = require('express');
const controller = require('../controllers/remotes');
const { requireAuth } = require('../middlewares/auth');
const asyncHandler = require('../middlewares/asyncHandler');
const schemas = require('../validators/schemas');

const router = express.Router();
router.use(requireAuth);
router.patch('/:remoteId/control', schemas.validate(schemas.remoteIdParam, 'params'), schemas.validate(schemas.control), asyncHandler(controller.control));
module.exports = router;
