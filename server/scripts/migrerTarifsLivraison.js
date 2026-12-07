require('dotenv').config();
const mongoose = require('mongoose');
const { randomInt } = require('node:crypto');
const DemandeLivraison = require('../models/DemandeLivraison');
const Livreur = require('../models/Livreur');

async function main() {
  const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGO_URI ou MONGODB_URI est obligatoire.');
  await mongoose.connect(uri);

  const payees = await DemandeLivraison.updateMany(
    { paiementStatut: 'payé', $or: [{ tarifStatut: { $exists: false } }, { tarifStatut: null }, { tarifStatut: 'a_confirmer' }] },
    [{ $set: { tarifStatut: 'confirme', tarifConfirmePar: '$client', tarifConfirmeLe: { $ifNull: ['$updatedAt', '$createdAt'] } } }]
  );

  const negociees = await DemandeLivraison.updateMany(
    { offreLivraisonOrigine: { $ne: null }, statut: { $in: ['assignée','en_cours','en_route','arrivée','livrée'] }, $or: [{ tarifStatut: { $exists: false } }, { tarifStatut: null }, { tarifStatut: 'a_confirmer' }] },
    [{ $set: { tarifStatut: 'confirme', tarifConfirmePar: '$vendeur', tarifConfirmeLe: { $ifNull: ['$updatedAt', '$createdAt'] }, affectationAccepteeLe: { $ifNull: ['$affectationAccepteeLe', { $ifNull: ['$updatedAt', '$createdAt'] }] } } }]
  );

  let codesRegeneres = 0;
  let retraitsReconstitues = 0;
  let remisesReconstituees = 0;
  const cursor = DemandeLivraison.find({ statut: { $in: ['en_attente','assignée','en_cours','en_route','arrivée','livrée'] } }).cursor();
  for await (const demande of cursor) {
    const update = {};
    if (!demande.codeRecuperation) update.codeRecuperation = String(randomInt(100000,1000000));
    if (!demande.codeLivraison) update.codeLivraison = String(randomInt(100000,1000000));
    if (['en_cours','en_route','arrivée','livrée'].includes(demande.statut) && !demande.affectationAccepteeLe) update.affectationAccepteeLe = demande.updatedAt || demande.createdAt || new Date();
    if (['en_route','arrivée','livrée'].includes(demande.statut) && !demande.recuperationValideeLe) { update.recuperationValideeLe = demande.updatedAt || demande.createdAt || new Date(); retraitsReconstitues += 1; }
    if (demande.statut === 'livrée' && !demande.livraisonValideeLe) { update.livraisonValideeLe = demande.updatedAt || demande.createdAt || new Date(); remisesReconstituees += 1; }
    if (Object.keys(update).length) {
      await DemandeLivraison.updateOne({ _id: demande._id }, { $set: update });
      if (update.codeRecuperation || update.codeLivraison) codesRegeneres += 1;
    }
    if (demande.livreur && ['assignée','en_cours','en_route','arrivée'].includes(demande.statut)) {
      await Livreur.updateOne({ utilisateur: demande.livreur, $or: [{ missionActive: null }, { missionActive: { $exists: false } }] }, { $set: { missionActive: demande._id } });
    }
  }

  console.log(JSON.stringify({
    tarifsCheckoutConfirmes: payees.modifiedCount,
    offresNegocieesConfirmees: negociees.modifiedCount,
    demandesAvecCodesRegeneres: codesRegeneres,
    datesRetraitReconstituees: retraitsReconstitues,
    datesRemiseReconstituees: remisesReconstituees,
  }, null, 2));
  await mongoose.disconnect();
}

main().catch(async (error) => {
  console.error(error);
  await mongoose.disconnect().catch(() => {});
  process.exitCode = 1;
});
