const Livreur = require('../models/Livreur');
const AgenceLivraison = require('../models/AgenceLivraison');
const { haversineKm } = require('./geoLivraison');
const { calculerEstimationTarif } = require('./livraisonRules');

// Barème administré par le livreur ou l'agence. Aucun prix forfaitaire Loka
// n'est injecté : sans barème complet ou GPS fiable, le tarif reste à confirmer.
const estimerTarif = async ({ livreurId, agenceId, origine, destination }) => {
  let configuration = null;
  if (livreurId) {
    configuration = await Livreur.findOne({ utilisateur: livreurId });
    if (!configuration) throw new Error('Livreur introuvable.');
  } else if (agenceId) {
    configuration = await AgenceLivraison.findById(agenceId);
    if (!configuration) throw new Error('Agence introuvable.');
  } else {
    throw new Error('Un livreur ou une agence doit être sélectionné.');
  }
  const base = Number.isFinite(Number(configuration.tarifBase)) && configuration.tarifBase !== null ? Number(configuration.tarifBase) : null;
  const supplementKm = Number.isFinite(Number(configuration.supplementKm)) && configuration.supplementKm !== null ? Number(configuration.supplementKm) : null;
  const distanceIncluseKm = Number(configuration.distanceIncluseKm) || 0;
  const distance = haversineKm(origine?.latitude,origine?.longitude,destination?.latitude,destination?.longitude);
  const resultat = calculerEstimationTarif({distanceKm:distance,tarifBase:base,supplementKm,distanceIncluseKm});
  return {...resultat,message:resultat.statut==='a_confirmer'?'Tarif à confirmer avant acceptation de la course.':'Estimation indicative à confirmer par le client.'};
};
module.exports={haversineKm,estimerTarif};
