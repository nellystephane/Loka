const Livreur = require('../models/Livreur');
const { echapperRegex } = require('../utils/livraisonRules');

// ─── Devenir livreur (créer son profil) ───
// POST /api/livreurs
const createLivreur = async (req, res) => {
  try {
    const existant = await Livreur.findOne({ utilisateur: req.user._id });
    if (existant) {
      return res.status(409).json({ message: 'Vous avez déjà un profil livreur.' });
    }

    const { zoneCouverture, moyenTransport, tarifBase } = req.body;
    if (zoneCouverture !== undefined && (!Array.isArray(zoneCouverture) || zoneCouverture.some(z => typeof z !== 'string' || !z.trim()))) return res.status(400).json({ message:'Zones de couverture invalides.' });
    for (const [field,value] of Object.entries({tarifBase,supplementKm:req.body.supplementKm,distanceIncluseKm:req.body.distanceIncluseKm})) if (value !== undefined && value !== null && (!Number.isFinite(Number(value)) || Number(value) < 0)) return res.status(400).json({message:`${field} invalide.`});

    const livreur = await Livreur.create({
      utilisateur: req.user._id,
      zoneCouverture: zoneCouverture || [],
      moyenTransport: moyenTransport || 'moto',
      tarifBase: tarifBase === undefined || tarifBase === null || tarifBase === '' ? null : Number(tarifBase),
      supplementKm: req.body.supplementKm === undefined || req.body.supplementKm === null ? null : Number(req.body.supplementKm),
      distanceIncluseKm: req.body.distanceIncluseKm === undefined ? 0 : Number(req.body.distanceIncluseKm)
    });

    res.status(201).json(livreur);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erreur serveur.' });
  }
};

// ─── Mon profil livreur ───
// GET /api/livreurs/moi
const getMonProfil = async (req, res) => {
  try {
    const livreur = await Livreur.findOne({ utilisateur: req.user._id });
    if (!livreur) return res.status(404).json({ message: "Vous n'avez pas encore de profil livreur." });
    res.json(livreur);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erreur serveur.' });
  }
};

// ─── Modifier mon profil / basculer en ligne-hors ligne ───
// PUT /api/livreurs/moi
const updateMonProfil = async (req, res) => {
  try {
    const livreur = await Livreur.findOne({ utilisateur: req.user._id });
    if (!livreur) return res.status(404).json({ message: "Vous n'avez pas encore de profil livreur." });

    if (livreur.missionActive && (req.body.disponibilite !== undefined || req.body.zoneCouverture !== undefined)) return res.status(409).json({ message:'La disponibilité et les zones ne peuvent pas être modifiées pendant une mission active.' });
    if (req.body.zoneCouverture !== undefined && (!Array.isArray(req.body.zoneCouverture) || req.body.zoneCouverture.some(z => typeof z !== 'string' || !z.trim()))) return res.status(400).json({ message:'Zones de couverture invalides.' });
    if (req.body.disponibilite !== undefined && !['en_ligne','hors_ligne'].includes(req.body.disponibilite)) return res.status(400).json({ message:'Disponibilité invalide.' });
    const zonesFinales = req.body.zoneCouverture === undefined ? livreur.zoneCouverture : req.body.zoneCouverture;
    if (req.body.disponibilite === 'en_ligne' && (!Array.isArray(zonesFinales) || zonesFinales.length === 0)) return res.status(409).json({message:'Renseignez au moins une zone de couverture avant de passer en ligne.'});
    for (const field of ['tarifBase','supplementKm','distanceIncluseKm']) if (req.body[field] !== undefined && req.body[field] !== null && (!Number.isFinite(Number(req.body[field])) || Number(req.body[field]) < 0)) return res.status(400).json({message:`${field} invalide.`});
    const champsAutorises = ['zoneCouverture', 'moyenTransport', 'tarifBase', 'supplementKm', 'distanceIncluseKm', 'disponibilite'];
    champsAutorises.forEach((champ) => {
      if (req.body[champ] !== undefined) livreur[champ] = ['tarifBase','supplementKm','distanceIncluseKm'].includes(champ) ? (req.body[champ] === null || req.body[champ] === '' ? null : Number(req.body[champ])) : req.body[champ];
    });

    if (livreur.tarifBase !== null && (!Number.isFinite(livreur.tarifBase) || livreur.tarifBase < 0)) return res.status(400).json({ message: 'Tarif de base invalide.' });
    await livreur.save();
    res.json(livreur);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erreur serveur.' });
  }
};

// ─── Annuaire des livreurs disponibles ───
// GET /api/livreurs?ville=
const getLivreurs = async (req, res) => {
  try {
    const { ville } = req.query;
    const filtre = { statut: 'active', disponibilite: 'en_ligne' };
    if (ville) filtre.zoneCouverture = new RegExp(echapperRegex(ville), 'i');

    const livreurs = await Livreur.find(filtre)
      .populate('utilisateur', 'nom prenom photo telephone localisation')
      .sort({ 'abonnementPro.priorite': -1, createdAt: -1 });

    res.json(livreurs);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erreur serveur.' });
  }
};

// ─── Profil public d'un livreur ───
// GET /api/livreurs/:id
const getLivreurPublic = async (req, res) => {
  try {
    const livreur = await Livreur.findOne({ _id: req.params.id, statut: 'active' })
      .populate('utilisateur', 'nom prenom photo telephone localisation');
    if (!livreur) return res.status(404).json({ message: 'Livreur introuvable.' });
    res.json(livreur);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erreur serveur.' });
  }
};

module.exports = { createLivreur, getMonProfil, updateMonProfil, getLivreurs, getLivreurPublic };
