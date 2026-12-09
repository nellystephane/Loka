const Chambre = require('../models/Chambre');
const Hotel = require('../models/Hotel');
const { accordeMiseEnAvant } = require('../utils/abonnementPro');

const exigerHotel = async (userId) => {
  const hotel = await Hotel.findOne({ proprietaire: userId });
  if (!hotel) {
    const err = new Error("Vous devez d'abord créer votre établissement.");
    err.status = 400;
    throw err;
  }
  return hotel;
};

const createChambre = async (req, res) => {
  try {
    const hotel = await exigerHotel(req.user._id);
    const { nom, type, typeNormalise, description, prixParNuit, capacite, capaciteAdultes, capaciteEnfants, nombreUnites, photos, equipements, servicesInclus, options } = req.body;

    if (!type || prixParNuit === undefined) {
      return res.status(400).json({ message: 'Type et prix par nuit sont obligatoires.' });
    }

    const chambre = await Chambre.create({
      hotel: hotel._id,
      createur: req.user._id,
      nom: nom || '',
      type,
      typeNormalise: typeNormalise || type,
      description: description || '',
      prixParNuit,
      capacite: capacite || 2,
      capaciteAdultes: capaciteAdultes || capacite || 2,
      capaciteEnfants: capaciteEnfants || 0,
      nombreUnites: nombreUnites || 1,
      photos: photos || [],
      equipements: equipements || [],
      servicesInclus: servicesInclus || [],
      options: options || []
    });

    res.status(201).json(chambre);
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message || 'Erreur serveur.' });
  }
};

const updateChambre = async (req, res) => {
  try {
    const chambre = await Chambre.findById(req.params.id);
    if (!chambre) return res.status(404).json({ message: 'Chambre non trouvée.' });
    if (chambre.createur.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Vous ne pouvez modifier que vos propres chambres.' });
    }

    const champsAutorises = ['nom', 'type', 'typeNormalise', 'description', 'prixParNuit', 'capacite', 'capaciteAdultes', 'capaciteEnfants', 'nombreUnites', 'photos', 'equipements', 'servicesInclus', 'options', 'disponible'];
    champsAutorises.forEach((champ) => {
      if (req.body[champ] !== undefined) chambre[champ] = req.body[champ];
    });

    if (req.body.estMisEnAvant !== undefined) {
      const hotel = await Hotel.findById(chambre.hotel);
      if (accordeMiseEnAvant(hotel?.abonnementPro)) {
        chambre.estMisEnAvant = !!req.body.estMisEnAvant;
      } else if (req.body.estMisEnAvant) {
        return res.status(403).json({ message: "La mise en avant nécessite un abonnement Pro pour votre établissement." });
      }
    }

    await chambre.save();
    res.json(chambre);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erreur serveur.' });
  }
};

const deleteChambre = async (req, res) => {
  try {
    const chambre = await Chambre.findById(req.params.id);
    if (!chambre) return res.status(404).json({ message: 'Chambre non trouvée.' });
    if (chambre.createur.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Vous ne pouvez supprimer que vos propres chambres.' });
    }
    await chambre.deleteOne();
    res.json({ message: 'Chambre supprimée avec succès.' });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erreur serveur.' });
  }
};

// ─── Catalogue public des chambres (tous établissements confondus) ───
// GET /api/chambres?ville=&recherche=&page=&limite=
const getChambres = async (req, res) => {
  try {
    const { ville, recherche, page = 1, limite = 20 } = req.query;
    const pageNormalisee = Math.max(1, parseInt(page) || 1);
    const limiteNormalisee = Math.min(50, Math.max(1, parseInt(limite) || 20));

    const filtre = { disponible: true };
    if (recherche) filtre.$text = { $search: recherche };

    let requete = Chambre.find(filtre).populate({
      path: 'hotel',
      match: ville ? { 'localisation.ville': new RegExp(ville, 'i') } : {}
    });

    const toutesLesChambres = await requete
      .sort({ estMisEnAvant: -1, prixParNuit: 1 })
      .skip((pageNormalisee - 1) * limiteNormalisee)
      .limit(limiteNormalisee);

    const chambres = toutesLesChambres.filter((c) => c.hotel);

    res.json({ chambres, page: pageNormalisee });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erreur serveur.' });
  }
};

// ─── Mes chambres (tous statuts, propriétaire uniquement) ───
// GET /api/chambres/moi
const getMesChambres = async (req, res) => {
  try {
    const chambres = await Chambre.find({ createur: req.user._id }).sort({ createdAt: -1 });
    res.json({ chambres });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Impossible de charger vos chambres.' });
  }
};

module.exports = {
  getMesChambres, createChambre, updateChambre, deleteChambre, getChambres };
