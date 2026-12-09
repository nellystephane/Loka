const express = require('express');
const router = express.Router();
const { getMesPlats, createPlat, updatePlat, deletePlat, getPlats, getPlatCheckoutData } = require('../controllers/platController');
const auth = require('../middleware/auth');

router.get('/moi', auth, getMesPlats);
router.get('/', getPlats);
router.get('/:id/checkout', getPlatCheckoutData);
router.post('/', auth, createPlat);
router.put('/:id', auth, updatePlat);
router.delete('/:id', auth, deletePlat);

module.exports = router;
