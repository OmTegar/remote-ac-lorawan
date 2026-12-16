const express = require('express');
const controller = require('../controllers/auth');
const { requireAuth } = require('../middlewares/auth');
const { login, validate } = require('../validators/schemas');

const router = express.Router();
router.post('/login', validate(login), controller.login);
router.post('/logout', requireAuth, controller.logout);
router.get('/me', controller.me);
module.exports = router;
