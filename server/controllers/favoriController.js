const mongoose = require('mongoose');
const Favori = require('../models/Favori');
const User = require('../models/User');
const MODELES = {
  annonce: require('../models/Annonce'),
  produit: require('../models/Produit'),
  boutique: require('../models/Boutique'),
  restaurant: require('../models/Restaurant'),
  hotel: require('../models/Hotel'),
  livreur: require('../models/Livreur'),
  agence: require('../models/AgenceLivraison')
};

const TYPES = Object.keys(MODELES);
const validerCible = (type, id) => TYPES.includes(type) && mongoose.Types.ObjectId.isValid(id);

async function chargerCibles(favoris) {
  const groupes = new Map();
  for (const favori of favoris) {
    if (!groupes.has(favori.type)) groupes.set(favori.type, []);
    groupes.get(favori.type).push(String(favori.cible));
  }
  const resultats = new Map();
  await Promise.all([...groupes.entries()].map(async ([type, ids]) => {
    let query = MODELES[type].find({ _id: { $in: ids } });
    if (type === 'livreur') query = query.populate('utilisateur', 'nom prenom photo localisation telephone');
    if (type === 'produit') query = query.populate('boutique', 'nom statut');
    const docs = await query.lean();
    for (const doc of docs) resultats.set(`${type}:${doc._id}`, doc);
  }));
  return resultats;
}


function estCiblePublique(type, cible) {
  if (!cible) return false;
  if (type === 'annonce') return cible.statut === 'actif';
  if (type === 'produit') return cible.statut === 'disponible' && Boolean(cible.boutique) && cible.boutique.statut === 'active';
  if (type === 'livreur') return cible.statut === 'active';
  return cible.statut === 'active';
}

async function chargerCible(type, id) {
  let query = MODELES[type].findById(id);
  if (type === 'livreur') query = query.populate('utilisateur', 'nom prenom photo localisation telephone');
  if (type === 'produit') query = query.populate('boutique', 'nom statut');
  return query.lean();
}

function serialiser(favori, cible) {
  if (!cible) return { id: String(favori._id), type: favori.type, cibleId: String(favori.cible), titre: 'Contenu indisponible', description: 'Ce contenu n’est plus accessible.', image: '', href: '', indisponible: true, createdAt: favori.createdAt };
  const type = favori.type;
  const livreurUser = type === 'livreur' ? cible.utilisateur : null;
  const titre = type === 'annonce' ? cible.titre
    : type === 'livreur' ? [livreurUser?.prenom, livreurUser?.nom].filter(Boolean).join(' ') || 'Livreur'
    : cible.nom || cible.raisonSociale || 'Contenu Loka';
  const description = cible.description || (type === 'livreur' ? `Livreur · ${(cible.zoneCouverture || []).join(', ')}` : '');
  const image = type === 'annonce' ? cible.photos?.[0] || ''
    : type === 'produit' ? cible.photos?.[0] || ''
    : type === 'hotel' ? cible.photoHero || cible.logo || cible.photos?.[0] || ''
    : type === 'livreur' ? livreurUser?.photo || ''
    : cible.logo || cible.banniere || '';
  const href = ({ annonce: `/annonce/${cible._id}`, produit: `/produit/${cible._id}`, boutique: `/boutique/${cible._id}`, restaurant: `/restaurant/${cible._id}`, hotel: `/hotel/${cible._id}`, livreur: `/livreur/${cible._id}`, agence: `/agence/${cible._id}` })[type];
  const indisponible = !estCiblePublique(type, cible);
  const lieu = cible.localisation?.ville || (type === 'livreur' ? livreurUser?.localisation?.ville : '') || (type === 'agence' ? (cible.zones || []).join(', ') : '');
  return { id: String(favori._id), type, cibleId: String(cible._id), titre, description, image, href, lieu, indisponible, prix: cible.prix?.montant ?? cible.prix ?? null, createdAt: favori.createdAt };
}


const getFavoriPublic = async (req, res) => {
  const { type, cibleId } = req.params;
  if (!validerCible(type, cibleId)) return res.status(400).json({ message: 'Type ou référence de favori invalide.' });
  try {
    const cible = await chargerCible(type, cibleId);
    if (!estCiblePublique(type, cible)) return res.status(404).json({ message: 'Ce contenu n’est plus disponible.' });
    const item = serialiser({ _id: null, type, cible: cibleId, createdAt: null }, cible);
    return res.json(item);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ message: 'Impossible de charger cette découverte.' });
  }
};

const getFavoris = async (req, res) => {
  try {
    // Compatibilité : les favoris d’annonces enregistrés dans l’ancien champ User.favoris
    // sont repris dans le nouveau registre polymorphe sans perte de données.
    const user = await User.findById(req.user._id).select('favoris').lean();
    if (user?.favoris?.length) {
      await Favori.bulkWrite(user.favoris.map(cible => ({ updateOne: { filter: { utilisateur: req.user._id, type: 'annonce', cible }, update: { $setOnInsert: { utilisateur: req.user._id, type: 'annonce', cible } }, upsert: true } })), { ordered: false });
    }
    const favoris = await Favori.find({ utilisateur: req.user._id }).sort({ createdAt: -1 }).limit(200).lean();
    const cibles = await chargerCibles(favoris);
    res.json(favoris.map(f => serialiser(f, cibles.get(`${f.type}:${f.cible}`))));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Impossible de charger vos favoris.' });
  }
};

const getStatutFavori = async (req, res) => {
  const { type, cibleId } = req.params;
  if (!validerCible(type, cibleId)) return res.status(400).json({ message: 'Type ou référence de favori invalide.' });
  try {
    const favori = await Favori.exists({ utilisateur: req.user._id, type, cible: cibleId });
    const legacy = type === 'annonce' ? await User.exists({ _id: req.user._id, favoris: cibleId }) : false;
    res.json({ favori: Boolean(favori || legacy) });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Impossible de vérifier ce favori.' });
  }
};

const definirFavori = async (req, res) => {
  const { type, cibleId } = req.params;
  const { favori } = req.body || {};
  if (!validerCible(type, cibleId)) return res.status(400).json({ message: 'Type ou référence de favori invalide.' });
  if (typeof favori !== 'boolean') return res.status(400).json({ message: 'Précisez si ce contenu doit être conservé dans vos favoris.' });
  try {
    if (favori) {
      const cible = await chargerCible(type, cibleId);
      if (!estCiblePublique(type, cible)) return res.status(404).json({ message: 'Ce contenu n’est plus disponible.' });
    }
    if (type === 'annonce') {
      if (favori) await User.updateOne({ _id: req.user._id }, { $addToSet: { favoris: cibleId } });
      else await User.updateOne({ _id: req.user._id }, { $pull: { favoris: cibleId } });
    }
    if (favori) await Favori.updateOne({ utilisateur: req.user._id, type, cible: cibleId }, { $setOnInsert: { utilisateur: req.user._id, type, cible: cibleId } }, { upsert: true });
    else await Favori.deleteOne({ utilisateur: req.user._id, type, cible: cibleId });
    res.json({ favori });
  } catch (error) {
    if (favori && error?.code === 11000) {
      if (type === 'annonce') await User.updateOne({ _id: req.user._id }, { $addToSet: { favoris: cibleId } });
      return res.json({ favori: true });
    }
    console.error(error);
    res.status(500).json({ message: 'Impossible de mettre à jour vos favoris.' });
  }
};


const fusionFavorisInvites = async (req, res) => {
  const elements = req.body?.favoris;
  if (!Array.isArray(elements) || elements.length > 100) {
    return res.status(400).json({ message: 'La sélection de favoris est invalide (100 éléments maximum).' });
  }
  try {
    const uniques = new Map();
    for (const item of elements) {
      const type = String(item?.type || '');
      const cibleId = String(item?.cibleId || '');
      if (!validerCible(type, cibleId)) continue;
      uniques.set(`${type}:${cibleId}`, { type, cibleId });
    }
    const validItems = [...uniques.values()];
    const checks = await Promise.all(validItems.map(async item => {
      const doc = await chargerCible(item.type, item.cibleId);
      return estCiblePublique(item.type, doc) ? item : null;
    }));
    const accepted = checks.filter(Boolean);
    if (accepted.length) {
      await Favori.bulkWrite(accepted.map(item => ({
        updateOne: {
          filter: { utilisateur: req.user._id, type: item.type, cible: item.cibleId },
          update: { $setOnInsert: { utilisateur: req.user._id, type: item.type, cible: item.cibleId } },
          upsert: true
        }
      })), { ordered: false });
      const annonces = accepted.filter(item => item.type === 'annonce').map(item => item.cibleId);
      if (annonces.length) await User.updateOne({ _id: req.user._id }, { $addToSet: { favoris: { $each: annonces } } });
    }
    return res.json({ fusionnes: accepted.length, ignores: elements.length - accepted.length });
  } catch (error) {
    if (error?.code === 11000) return res.json({ fusionnes: 0, ignores: elements.length, dejaPresents: true });
    console.error(error);
    return res.status(500).json({ message: 'Impossible de fusionner les favoris invités.' });
  }
};

module.exports = { getFavoris, getStatutFavori, definirFavori, fusionFavorisInvites, getFavoriPublic };
