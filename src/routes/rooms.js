const express = require('express');
const controller = require('../controllers/rooms');
const remotes = require('../controllers/remotes');
const { requireAdmin, requireAuth } = require('../middlewares/auth');
const asyncHandler = require('../middlewares/asyncHandler');
const schemas = require('../validators/schemas');

const router = express.Router();
router.use(requireAuth);
router.get('/', asyncHandler(controller.list));
router.post('/', requireAdmin, schemas.validate(schemas.roomCreate), asyncHandler(controller.create));
router.get('/:id', schemas.validate(schemas.idParam, 'params'), asyncHandler(controller.detail));
router.post('/:roomId/remotes', requireAdmin, schemas.validate(schemas.roomIdParam, 'params'), schemas.validate(schemas.remoteCreate), asyncHandler(remotes.add));
router.patch('/:roomId/remotes/replace', schemas.validate(schemas.roomIdParam, 'params'), schemas.validate(schemas.remoteReplace), asyncHandler(remotes.replace));
router.patch('/:roomId/remotes/:remoteId/activate', schemas.validate(schemas.roomRemoteParams, 'params'), schemas.validate(schemas.remoteActivate), asyncHandler(remotes.activate));
module.exports = router;
