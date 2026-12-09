const express = require('express');
const router = express.Router();
const {
  getMesProduits,
  createProduit,
  updateProduit,
  deleteProduit,
  getProduitById,
  getProduitCheckoutData,
  getProduits
} = require('../controllers/produitController');
const auth = require('../middleware/auth');

// ─── Routes publiques ───
router.get('/moi', auth, getMesProduits);
router.get('/', getProduits);
router.get('/:id/checkout', getProduitCheckoutData);
router.get('/:id', getProduitById);

// ─── Routes protégées ───
router.post('/', auth, createProduit);
router.put('/:id', auth, updateProduit);
router.delete('/:id', auth, deleteProduit);

module.exports = router;
