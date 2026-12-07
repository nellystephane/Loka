const mongoose = require('mongoose');
const MissionLivraison = require('../models/MissionLivraison');
const DemandeLivraison = require('../models/DemandeLivraison');
const { calculerRepartitionProportionnelle } = require('./livraisonRules');

const recalculerAllocations = async (mission, session = null) => {
  const stops = mission.stops.filter(s => s.type === 'dropoff');
  const total = Number(mission.montantTotal) || 0;
  if (mission.partageFrais === 'gratuit') {
    stops.forEach(s => { s.montantAlloue = 0; });
  } else if (mission.partageFrais === 'proportionnel') {
    const poids = stops.map(s => Math.max(0, Number(s.montantAlloue) || 0));
    if (total > 0 && poids.every(v => v <= 0)) throw new Error('Les montants de référence des arrêts sont nécessaires pour répartir les frais.');
    const allocations = calculerRepartitionProportionnelle(total, poids);
    stops.forEach((stop,index) => { stop.montantAlloue = allocations[index]; });
  } else {
    const somme = stops.reduce((a,s) => a + Math.max(0, Number(s.montantAlloue) || 0), 0);
    if (somme !== total) throw new Error('En partage fixe, la somme des frais alloués doit correspondre au montant total.');
  }
  await mission.save(session ? { session } : undefined);
  return mission;
};

const creerMissionGroupee = async ({ createur, stops, montantTotal=0, partageFrais='proportionnel' }) => {
  if (!createur) throw new Error('Créateur de mission obligatoire.');
  if (stops !== undefined && !Array.isArray(stops)) throw new Error('Les arrêts doivent être une liste.');
  if ((stops || []).length > 50) throw new Error('Une mission ne peut pas dépasser 50 arrêts.');
  // Une mission groupée est créée comme un conteneur vide ; les arrêts sont
  // générés exclusivement depuis les demandes de livraison réellement liées.
  if ((stops || []).length) throw new Error('Créez la mission sans arrêts : ils seront ajoutés depuis les commandes sélectionnées.');
  if (!['proportionnel','fixe','gratuit'].includes(partageFrais)) throw new Error('Mode de partage des frais invalide.');
  if (!Number.isFinite(Number(montantTotal)) || Number(montantTotal) !== 0) throw new Error('Le total d’une mission groupée est calculé depuis les tarifs confirmés de ses commandes.');
  const ordres = (stops || []).map(s => Number(s.ordre));
  if (ordres.some(n => !Number.isInteger(n) || n < 1) || new Set(ordres).size !== ordres.length) throw new Error('Chaque arrêt doit avoir un ordre unique et valide.');
  const stopsSecurises = (stops || []).map((stop) => {
    if (!stop || !['pickup','dropoff'].includes(stop.type)) throw new Error('Type d’arrêt invalide.');
    const ordre = Number(stop.ordre);
    if (!Number.isInteger(ordre) || ordre < 1) throw new Error('Ordre d’arrêt invalide.');
    const adresse = stop.adresse || {};
    const ville = String(adresse.ville || '').trim().slice(0, 100);
    const details = String(adresse.details || '').trim().slice(0, 500);
    if (!ville || !details) throw new Error('Chaque arrêt doit avoir une ville et des indications détaillées.');
    const latitude = adresse.latitude == null ? null : Number(adresse.latitude);
    const longitude = adresse.longitude == null ? null : Number(adresse.longitude);
    if ((latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) || (longitude !== null && (!Number.isFinite(longitude) || longitude < -180 || longitude > 180))) throw new Error('Coordonnées GPS invalides.');
    return { type:stop.type, ordre, adresse:{ ville, quartier:String(adresse.quartier||'').trim().slice(0,100), details, latitude, longitude, mapUrl:String(adresse.mapUrl||'').trim().slice(0,1000) }, montantAlloue:Math.max(0,Number(stop.montantAlloue)||0) };
  });
  const ordresSecurises = stopsSecurises.map(s => s.ordre);
  if (new Set(ordresSecurises).size !== ordresSecurises.length) throw new Error('Chaque arrêt doit avoir un ordre unique.');
  return MissionLivraison.create({ createur, stops:stopsSecurises, montantTotal:0, partageFrais, historique:[{statut:'en_attente',par:createur,note:'Mission groupée créée.'}] });
};

const rattacherDemandeMission = async ({ demandeId, missionId, createur }) => {
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      const d = await DemandeLivraison.findById(demandeId).session(session);
      const m = await MissionLivraison.findById(missionId).session(session);
      if (!d || !m) throw new Error('Demande ou mission introuvable.');
      if (String(m.createur) !== String(createur) || String(d.vendeur) !== String(createur)) throw new Error('Seul le professionnel propriétaire des commandes peut regrouper ces livraisons.');
      if (d.statut !== 'en_attente' || d.livreur || d.agence) throw new Error('Seule une demande en attente et non affectée peut être regroupée.');
      if (d.tarifStatut !== 'confirme') throw new Error('Le tarif de chaque livraison doit être confirmé avant regroupement.');
      if (d.missionGroupee) throw new Error('Cette demande appartient déjà à une mission.');
      if (m.statut !== 'en_attente' || m.livreur || m.agence) throw new Error('Une mission déjà affectée ou démarrée ne peut plus recevoir de commande.');
      if (!d.sourceId || !d.sourceModel) throw new Error('Seules les commandes Loka identifiées peuvent être regroupées dans une mission.');
      const already = m.stops.some(s => String(s.demandeLivraison || '') === String(d._id) || (s.commande?.id && String(s.commande.id) === String(d.sourceId)));
      if (already) throw new Error('Cette commande figure déjà dans la mission.');
      if (m.stops.length + 2 > 50) throw new Error('Une mission groupée ne peut pas dépasser 25 commandes (50 arrêts).');
      const ordre = m.stops.reduce((max,s) => Math.max(max, Number(s.ordre)||0), 0);
      m.stops.push(
        { type:'pickup', ordre:ordre+1, utilisateur:d.vendeur, commande:{modele:d.sourceModel,id:d.sourceId}, demandeLivraison:d._id, adresse:d.adresseRecuperation, montantAlloue:0 },
        { type:'dropoff', ordre:ordre+2, utilisateur:d.client, commande:{modele:d.sourceModel,id:d.sourceId}, demandeLivraison:d._id, adresse:d.adresseLivraison, montantAlloue:Number(d.montantLivreur)||0 }
      );
      d.typeLivraison = 'groupée';
      d.missionGroupee = m._id;
      await d.save({session});
      const demandesLiees = await DemandeLivraison.find({ missionGroupee: m._id }).session(session);
      m.montantTotal = demandesLiees.reduce((sum, item) => sum + Math.max(0, Number(item.montantLivreur) || 0), 0);
      if (m.partageFrais === 'gratuit' && m.montantTotal > 0) throw new Error('Une mission gratuite ne peut pas regrouper des frais de livraison positifs.');
      await recalculerAllocations(m, session);
      m.historique.push({statut:'en_attente',par:createur,note:`Commande ${d.sourceId} ajoutée à la mission groupée.`});
      await m.save({session});
      result = { demande:d, mission:m };
    });
    return result;
  } finally {
    await session.endSession();
  }
};

module.exports = { creerMissionGroupee, rattacherDemandeMission, recalculerAllocations };
