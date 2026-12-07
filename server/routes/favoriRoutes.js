const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const { getFavoris, getStatutFavori, definirFavori, fusionFavorisInvites, getFavoriPublic } = require('../controllers/favoriController');

router.get('/public/:type/:cibleId', getFavoriPublic);
router.get('/', auth, getFavoris);
router.post('/fusion', auth, fusionFavorisInvites);
router.get('/:type/:cibleId', auth, getStatutFavori);
router.put('/:type/:cibleId', auth, definirFavori);

module.exports = router;
