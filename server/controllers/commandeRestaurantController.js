const CommandeRestaurant = require('../models/CommandeRestaurant');
const Plat = require('../models/Plat');
const Restaurant = require('../models/Restaurant');
const { creerNotification } = require('../utils/notifier');

// ─── ⚠️ DÉPRÉCIÉ — n'est plus monté sur aucune route (voir
// routes/commandeRestaurantRoutes.js). Le parcours actif est
// POST /api/paiements-commande/initier (paiementCommandeController.js). ───
// POST /api/commandes-restaurant
const createCommande = async (req, res) => {
  try {
    const { restaurantId, articles, modeService, adresseLivraison, note } = req.body;

    if (!restaurantId || !Array.isArray(articles) || articles.length === 0) {
      return res.status(400).json({ message: 'La commande doit contenir au moins un plat.' });
    }

    let adresseLivraisonFinale = {};
    if (modeService === 'livraison') {
      const description = (adresseLivraison?.details || '').trim();
      if (!description) {
        return res.status(400).json({ message: 'Merci de décrire comment trouver votre lieu de livraison.' });
      }
      adresseLivraisonFinale = {
        ville: (adresseLivraison?.ville || '').trim(),
        quartier: (adresseLivraison?.quartier || '').trim(),
        details: description,
        latitude: typeof adresseLivraison?.latitude === 'number' ? adresseLivraison.latitude : null,
        longitude: typeof adresseLivraison?.longitude === 'number' ? adresseLivraison.longitude : null,
        mapUrl: (adresseLivraison?.mapUrl || '').trim(),
        formattedAddress: (adresseLivraison?.formattedAddress || '').trim()
      };
    }

    const restaurant = await Restaurant.findById(restaurantId);
    if (!restaurant) return res.status(404).json({ message: 'Restaurant introuvable.' });

    if (restaurant.proprietaire.toString() === req.user._id.toString()) {
      return res.status(400).json({ message: 'Vous ne pouvez pas commander dans votre propre restaurant.' });
    }

    const articlesValides = [];
    let montantTotal = 0;

    for (const item of articles) {
      const plat = await Plat.findById(item.platId);
      if (!plat || plat.restaurant.toString() !== restaurantId || !plat.disponible) {
        return res.status(400).json({ message: `Plat invalide ou indisponible dans la commande.` });
      }
      const quantite = Math.max(1, parseInt(item.quantite) || 1);
      articlesValides.push({ plat: plat._id, nom: plat.nom, prixUnitaire: plat.prix, quantite });
      montantTotal += plat.prix * quantite;
    }

    const commande = await CommandeRestaurant.create({
      client: req.user._id,
      vendeur: restaurant.proprietaire,
      restaurant: restaurant._id,
      articles: articlesValides,
      montantTotal,
      modeService: modeService || 'a_emporter',
      adresseLivraison: adresseLivraisonFinale,
      note: note || ''
    });

    await creerNotification(
      req.app.get('io'),
      restaurant.proprietaire,
      'nouvelle_commande',
      'Nouvelle commande',
      `${req.user.prenom} ${req.user.nom} a passé une commande de ${montantTotal.toLocaleString('fr-FR')} XOF sur ${restaurant.nom}.`,
      '/restauration'
    );

    res.status(201).json(commande);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erreur serveur.' });
  }
};

// ─── Mes commandes passées ───
// GET /api/commandes-restaurant/mes-achats
const getMesAchats = async (req, res) => {
  try {
    const commandes = await CommandeRestaurant.find({ client: req.user._id })
      .populate('restaurant', 'nom logo')
      .populate('livraison', '_id')
      .sort({ createdAt: -1 });
    res.json(commandes);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erreur serveur.' });
  }
};

// ─── Commandes reçues (restaurateur) ───
// GET /api/commandes-restaurant/recues
const getCommandesRecues = async (req, res) => {
  try {
    const commandes = await CommandeRestaurant.find({ vendeur: req.user._id })
      .populate('client', 'nom prenom photo telephone')
      .sort({ createdAt: -1 });
    res.json(commandes);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erreur serveur.' });
  }
};

// ─── Mettre à jour le statut ───
// PUT /api/commandes-restaurant/:id/statut
const updateStatutCommande = async (req, res) => {
  try {
    const { statut } = req.body;
    const statutsValides = ['en_attente', 'confirmée', 'en_préparation', 'prête', 'en_livraison', 'livrée', 'terminée', 'annulée'];
    if (!statutsValides.includes(statut)) {
      return res.status(400).json({ message: 'Statut invalide.' });
    }

    const commande = await CommandeRestaurant.findById(req.params.id);
    if (!commande) return res.status(404).json({ message: 'Commande non trouvée.' });
    if (commande.vendeur.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Seul le restaurateur peut mettre à jour cette commande.' });
    }

    const transitions = {
      en_attente: ['confirmée', 'annulée'],
      confirmée: ['en_préparation', 'annulée'],
      en_préparation: ['prête'],
      prête: commande.livraison ? ['en_livraison'] : ['terminée'],
      en_livraison: ['livrée'],
      livrée: ['terminée'],
      terminée: [],
      annulée: []
    };
    if (!transitions[commande.statut]?.includes(statut)) {
      return res.status(409).json({ message: `Transition ${commande.statut} → ${statut} interdite.` });
    }
    if (statut === 'annulée') {
      return res.status(409).json({ message: 'Une commande déjà payée ne peut pas être annulée directement. Utilisez le parcours de remboursement.' });
    }
    if (commande.livraison && ['livrée','terminée'].includes(statut)) {
      const DemandeLivraison = require('../models/DemandeLivraison');
      const livraison = await DemandeLivraison.findById(commande.livraison).select('statut livraisonValideeLe');
      if (!livraison || livraison.statut !== 'livrée' || !livraison.livraisonValideeLe) {
        return res.status(409).json({ message: 'La commande ne peut être livrée avant la validation de sa remise.' });
      }
    }
    commande.statut = statut;
    await commande.save();

    await creerNotification(
      req.app.get('io'),
      commande.client,
      'statut_commande',
      'Commande mise à jour',
      `Votre commande au restaurant est maintenant : ${statut.replace('_', ' ')}.`,
      '/profil'
    );

    res.json(commande);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erreur serveur.' });
  }
};

module.exports = { createCommande, getMesAchats, getCommandesRecues, updateStatutCommande };
