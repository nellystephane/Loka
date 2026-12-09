const Plat = require('../models/Plat');
const Restaurant = require('../models/Restaurant');
const { accordeMiseEnAvant } = require('../utils/abonnementPro');

const exigerRestaurant = async (userId) => {
  const restaurant = await Restaurant.findOne({ proprietaire: userId });
  if (!restaurant) {
    const err = new Error("Vous devez d'abord créer votre restaurant.");
    err.status = 400;
    throw err;
  }
  return restaurant;
};

// ─── Ajouter un plat à la carte ───
// POST /api/plats

const getPlatCheckoutData = async (req,res) => {
  try {
    const plat = await Plat.findById(req.params.id).select('nom prix disponible livraisonPossible livraisonGratuite paiementALaLivraisonPossible');
    if (!plat || !plat.disponible) return res.status(404).json({message:'Plat indisponible.'});
    const restaurant = await Restaurant.findById(plat.restaurant).select('statut');
    if (!restaurant || restaurant.statut !== 'active') return res.status(404).json({message:'Restaurant indisponible.'});
    res.json({id:plat._id,nom:plat.nom,prix:plat.prix,livraisonPossible:plat.livraisonPossible!==false,livraisonGratuite:plat.livraisonPossible!==false&&!!plat.livraisonGratuite,paiementALaLivraisonPossible:!!plat.paiementALaLivraisonPossible});
  } catch(error) { res.status(500).json({message:'Impossible de vérifier les conditions du plat.'}); }
};

const createPlat = async (req, res) => {
  try {
    const restaurant = await exigerRestaurant(req.user._id);
    const { nom, description, categorie, prix, photos, epice, disponible, livraisonPossible, livraisonGratuite, paiementALaLivraisonPossible } = req.body;

    if (!nom || !categorie || prix === undefined) {
      return res.status(400).json({ message: 'Nom, catégorie et prix sont obligatoires.' });
    }

    const plat = await Plat.create({
      restaurant: restaurant._id,
      createur: req.user._id,
      nom, description: description || '', categorie, prix,
      photos: photos || [], epice: !!epice, disponible: disponible ?? true, livraisonPossible:livraisonPossible??true, livraisonGratuite:!!livraisonGratuite && livraisonPossible!==false, paiementALaLivraisonPossible:!!paiementALaLivraisonPossible
    });

    res.status(201).json(plat);
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message || 'Erreur serveur.' });
  }
};

// ─── Modifier un plat ───
// PUT /api/plats/:id
const updatePlat = async (req, res) => {
  try {
    const plat = await Plat.findById(req.params.id);
    if (!plat) return res.status(404).json({ message: 'Plat non trouvé.' });
    if (plat.createur.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Vous ne pouvez modifier que vos propres plats.' });
    }

    const champsAutorises = ['nom', 'description', 'categorie', 'prix', 'photos', 'epice', 'disponible','livraisonPossible','livraisonGratuite','paiementALaLivraisonPossible'];
    champsAutorises.forEach((champ) => {
      if (req.body[champ] !== undefined) plat[champ] = req.body[champ];
    });
    if (plat.livraisonPossible === false) plat.livraisonGratuite = false;

    if (req.body.estMisEnAvant !== undefined) {
      const restaurant = await Restaurant.findById(plat.restaurant);
      if (accordeMiseEnAvant(restaurant?.abonnementPro)) {
        plat.estMisEnAvant = !!req.body.estMisEnAvant;
      } else if (req.body.estMisEnAvant) {
        return res.status(403).json({ message: "La mise en avant nécessite un abonnement Pro pour votre restaurant." });
      }
    }

    await plat.save();
    res.json(plat);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erreur serveur.' });
  }
};

// ─── Supprimer un plat ───
// DELETE /api/plats/:id
const deletePlat = async (req, res) => {
  try {
    const plat = await Plat.findById(req.params.id);
    if (!plat) return res.status(404).json({ message: 'Plat non trouvé.' });
    if (plat.createur.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Vous ne pouvez supprimer que vos propres plats.' });
    }
    await plat.deleteOne();
    res.json({ message: 'Plat supprimé avec succès.' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erreur serveur.' });
  }
};

// ─── Catalogue public des plats (toutes cartes confondues) ───
// GET /api/plats?categorie=&ville=&recherche=&page=&limite=
const getPlats = async (req, res) => {
  try {
    const { categorie, ville, recherche, page = 1, limite = 20 } = req.query;
    const pageNormalisee = Math.max(1, parseInt(page) || 1);
    const limiteNormalisee = Math.min(50, Math.max(1, parseInt(limite) || 20));

    const filtre = { disponible: true };
    if (categorie) filtre.categorie = categorie;
    if (recherche) filtre.$text = { $search: recherche };

    let requete = Plat.find(filtre).populate({
      path: 'restaurant',
      match: ville ? { 'localisation.ville': new RegExp(ville, 'i') } : {}
    });

    const tousLesPlats = await requete
      .sort({ estMisEnAvant: -1, createdAt: -1 })
      .skip((pageNormalisee - 1) * limiteNormalisee)
      .limit(limiteNormalisee);

    const plats = tousLesPlats.filter((p) => p.restaurant);

    res.json({ plats, page: pageNormalisee });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erreur serveur.' });
  }
};

// ─── Mes plats (tous statuts, propriétaire uniquement) ───
// GET /api/plats/moi
const getMesPlats = async (req, res) => {
  try {
    const plats = await Plat.find({ createur: req.user._id }).sort({ createdAt: -1 });
    res.json({ plats });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Impossible de charger votre carte.' });
  }
};

module.exports = {
  getMesPlats, createPlat, updatePlat, deletePlat, getPlats, getPlatCheckoutData };
