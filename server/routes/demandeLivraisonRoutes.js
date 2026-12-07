const express = require('express');
const router = express.Router();
const {
  createDemande,
  getDemandesDisponibles,
  accepterDemande,
  updateStatutDemande,
  getMesLivraisons,
  getLivraisonsClient,
  getMesDemandes,
  estimerLivraison,
  listerOptionsLivraison,
  creerDevisLivraison,
  confirmerTarif,
  accepterAffectation,
  refuserAffectation,
  validerRecuperation,
  validerLivraison,
  assignerLivraison,
  getDemandeById
} = require('../controllers/demandeLivraisonController');
const auth = require('../middleware/auth');

router.post('/', auth, createDemande);
router.post('/estimer', auth, estimerLivraison);
router.post('/options', auth, listerOptionsLivraison);
router.post('/devis', auth, creerDevisLivraison);
router.put('/:id/tarif/confirmer', auth, confirmerTarif);
router.put('/:id/accepter-affectation', auth, accepterAffectation);
router.put('/:id/refuser-affectation', auth, refuserAffectation);
router.get('/disponibles', auth, getDemandesDisponibles);
router.get('/mes-livraisons', auth, getMesLivraisons);
router.get('/mes-livraisons-client', auth, getLivraisonsClient);
router.get('/mes-demandes', auth, getMesDemandes);
router.get('/:id', auth, getDemandeById);
router.put('/:id/accepter', auth, accepterDemande);
router.put('/:id/assigner', auth, assignerLivraison);
router.put('/:id/statut', auth, updateStatutDemande);
router.put('/:id/recuperation', auth, validerRecuperation);
router.put('/:id/livraison', auth, validerLivraison);

module.exports = router;
