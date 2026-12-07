const Boutique = require('../models/Boutique');
const Restaurant = require('../models/Restaurant');
const Hotel = require('../models/Hotel');
const Livreur = require('../models/Livreur');
const AgenceLivraison = require('../models/AgenceLivraison');
const User = require('../models/User');
const Annonce = require('../models/Annonce');
const Produit = require('../models/Produit');
const Plat = require('../models/Plat');

const escape = value => String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const search = async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) return res.json({ results: [] });
    const rx = new RegExp(escape(q), 'i');

    const users = await User.find({ $or: [{ nom: rx }, { prenom: rx }] }).select('_id').limit(50).lean();
    const [boutiques, restaurants, hotels, livreurs, agences, annonces, produits, plats] = await Promise.all([
      Boutique.find({ statut: 'active', nom: rx }).limit(20).lean(),
      Restaurant.find({ statut: 'active', nom: rx }).limit(20).lean(),
      Hotel.find({ statut: 'active', nom: rx }).limit(20).lean(),
      Livreur.find({ statut: 'active', $or: [
        { utilisateur: { $in: users.map(user => user._id) } },
        { zoneCouverture: rx }, { zonesDetaillees: rx }, { moyenTransport: rx }
      ] }).populate('utilisateur', 'nom prenom photo localisation').limit(20).lean(),
      AgenceLivraison.find({ statut: 'active', $or: [{ nom: rx }, { description: rx }, { zones: rx }] }).limit(20).lean(),
      Annonce.find({ statut: 'actif', $or: [{ titre: rx }, { description: rx }, { categorie: rx }] }).limit(20).lean(),
      Produit.find({ statut: 'disponible', $or: [{ nom: rx }, { description: rx }, { categorie: rx }] }).populate('boutique', 'nom statut').limit(20).lean(),
      Plat.find({ disponible: true, $or: [{ nom: rx }, { description: rx }, { categorie: rx }] }).populate('restaurant', 'nom statut').limit(20).lean()
    ]);

    const results = [
      ...boutiques.map(x => ({ ...x, entityType: 'boutique' })),
      ...restaurants.map(x => ({ ...x, entityType: 'restaurant' })),
      ...hotels.map(x => ({ ...x, entityType: 'hotel' })),
      ...livreurs.map(x => ({ ...x, nom: [x.utilisateur?.prenom, x.utilisateur?.nom].filter(Boolean).join(' '), description: (x.zoneCouverture || []).length ? `Livreur · ${(x.zoneCouverture || []).join(', ')}` : 'Livreur indépendant', entityType: 'livreur' })),
      ...agences.map(x => ({ ...x, entityType: 'agence' })),
      ...annonces.map(x => ({ ...x, entityType: 'annonce' })),
      ...produits.map(x => ({ ...x, entityType: 'produit' })),
      ...plats.map(x => ({ ...x, entityType: 'plat' }))
    ];
    res.json({ query: q, results });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Recherche indisponible.' });
  }
};

module.exports = { search };
