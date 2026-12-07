const TransactionPaiement = require('../models/TransactionPaiement');
const Remboursement = require('../models/Remboursement');
const Ledger = require('../models/Ledger');
const { creerEntree } = require('../utils/ledger');
const { recupererTransactionFedaPay } = require('../utils/fedapayClient');
const Produit = require('../models/Produit');
const Commande = require('../models/Commande');
const CommandeRestaurant = require('../models/CommandeRestaurant');
const Offre = require('../models/Offre');
const DemandeLivraison = require('../models/DemandeLivraison');
const MissionLivraison = require('../models/MissionLivraison');
const Livreur = require('../models/Livreur');
const mongoose = require('mongoose');

const montantRemboursements = async (transactionId) => {
  const agg = await Remboursement.aggregate([
    { $match: { transactionPaiement: transactionId, statut: { $in: ['demande', 'en_cours', 'réussi'] } } },
    { $group: { _id: null, total: { $sum: '$montant' } } }
  ]);
  return Number(agg[0]?.total || 0);
};

const demander = async (req, res) => {
  try {
    const { transactionId, montant, motif } = req.body || {};
    const t = await TransactionPaiement.findById(transactionId);
    if (!t) return res.status(404).json({ message: 'Transaction introuvable.' });
    if (t.initiateur.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Accès refusé.' });
    }
    if (!['approuvé'].includes(t.statut)) {
      return res.status(409).json({ message: 'Seul un paiement approuvé peut être remboursé.' });
    }

    const deja = await montantRemboursements(t._id);
    const m = Number(montant);
    if (!Number.isFinite(m) || m <= 0 || m + deja > t.montant) {
      return res.status(400).json({ message: 'Montant de remboursement invalide.' });
    }

    const r = await Remboursement.create({
      transactionPaiement: t._id,
      demandeur: req.user._id,
      montant: m,
      motif: String(motif).trim(),
      referenceIdempotence: `refund_${t._id}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    });
    res.status(201).json(r);
  } catch (e) {
    res.status(400).json({ message: e.message });
  }
};

const verifierRemboursementExterne = async (transaction, referenceFedaPay) => {
  if (!referenceFedaPay || String(referenceFedaPay).trim() !== String(transaction.referenceFedaPay || '').trim()) {
    throw new Error('La référence FedaPay de la transaction originale est obligatoire pour confirmer le remboursement.');
  }
  const remote = await recupererTransactionFedaPay(transaction.referenceFedaPay);
  const statut = String(remote?.status || remote?.statut || '').toLowerCase();
  const statutsRembourses = new Set([
    'refunded',
    'partially_refunded',
    'transferred_refunded',
    'transferred_partially_refunded'
  ]);
  if (!statutsRembourses.has(statut)) {
    throw new Error(`FedaPay ne confirme pas encore le remboursement (statut distant: ${statut || 'inconnu'}).`);
  }
  return remote;
};

const creerDebitsRemboursement = async (r, t) => {
  const credits = await Ledger.find({ transactionPaiement: t._id, sens: 'credit' }).sort({ createdAt: 1 });
  if (!credits.length) {
    // Une course Loka payée avant la remise ne crée la créance du
    // livreur qu'au moment de la livraison. Si elle est remboursée avant
    // cette étape, aucun débit ledger n'est nécessaire.
    if (t.contexte?.type === 'livraison') return;
    throw new Error('Aucune écriture bénéficiaire trouvée pour cette transaction.');
  }

  const debitsExistants = await Ledger.aggregate([
    { $match: { transactionPaiement: t._id, sens: 'debit', type: 'remboursement' } },
    { $group: { _id: '$beneficiaire', total: { $sum: '$montantNet' } } }
  ]);
  const dejaParBeneficiaire = new Map(debitsExistants.map((d) => [String(d._id), Number(d.total || 0)]));

  let reste = Number(r.montant);
  for (const credit of credits) {
    if (reste <= 0) break;
    const deja = dejaParBeneficiaire.get(String(credit.beneficiaire)) || 0;
    const disponibleSurCredit = Math.max(0, Number(credit.montantNet) - deja);
    const montant = Math.min(reste, disponibleSurCredit);
    if (montant <= 0) continue;

    await creerEntree({
      transactionPaiement: t._id,
      commande: { modele: credit.commande.modele, id: credit.commande.id },
      beneficiaire: credit.beneficiaire,
      montantBrut: montant,
      montantNet: montant,
      fraisPaiement: 0,
      type: 'remboursement',
      sens: 'debit',
      note: `Remboursement ${r._id}`,
      idempotencyKey: `refund_${r._id}_${credit._id}`
    });
    reste -= montant;
    dejaParBeneficiaire.set(String(credit.beneficiaire), deja + montant);
  }
  if (reste > 0) throw new Error('Le remboursement dépasse le montant encore attribué aux bénéficiaires.');
};


const restaurerStockSiNecessaire = async (commande) => {
  if (!commande || ['livrée','en_livraison'].includes(commande.statut) || !Array.isArray(commande.articles)) return;
  const livraison = await DemandeLivraison.findOne({ sourceType:'vente', sourceId:commande._id }).select('recuperationValideeLe');
  if (livraison?.recuperationValideeLe) return;
  for (const article of commande.articles) {
    if (article.produit) {
      await Produit.findByIdAndUpdate(article.produit, { $inc: { quantiteDisponible: Number(article.quantite || 0) } });
    }
  }
  commande.statut = 'annulée';
  await commande.save();
};

const synchroniserLivraisonsRemboursees = async (transaction) => {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      let demandes = await DemandeLivraison.find({ paiementTransaction: transaction._id }).session(session);
      if (!demandes.length && transaction.contexte?.type === 'livraison' && transaction.donnees?.demandeLivraisonId) {
        const demande = await DemandeLivraison.findById(transaction.donnees.demandeLivraisonId).session(session);
        if (demande) demandes = [demande];
      }
      const idsTraites = new Set();
      const missionsTraitees = new Set();
      for (const demande of demandes) {
        if (idsTraites.has(String(demande._id)) || ['livrée','annulée'].includes(demande.statut) || demande.livraisonValideeLe || demande.remboursementLitige?.transactionPaiement?.toString() === transaction._id.toString()) continue;
        idsTraites.add(String(demande._id));
        if (demande.missionGroupee) {
          const missionId = String(demande.missionGroupee);
          if (missionsTraitees.has(missionId)) continue;
          missionsTraitees.add(missionId);
          const mission = await MissionLivraison.findById(missionId).session(session);
          if (mission && Number(mission.arretCourant || 0) === 0 && !mission.stops.some(s => s.valideeLe)) {
            const demandesMission = await DemandeLivraison.find({ missionGroupee: mission._id }).session(session);
            const premiereId = mission.stops.slice().sort((a,b)=>a.ordre-b.ordre)[0]?.demandeLivraison;
            if (mission.livreur && premiereId) await Livreur.updateOne({ utilisateur: mission.livreur, missionActive: premiereId }, { $set: { missionActive: null } }, { session });
            for (const liee of demandesMission) {
              const remboursee = String(liee._id) === String(demande._id) || liee.paiementTransaction?.toString() === transaction._id.toString();
              liee.livreur = null; liee.agence = null; liee.agenceStatut = null; liee.affectationAccepteeLe = null; liee.missionGroupee = null; liee.typeLivraison = 'independante';
              liee.statut = remboursee ? 'annulée' : 'en_attente';
              if (remboursee) { liee.annuleeLe = new Date(); liee.annulationRaison = 'Commande remboursée intégralement avant le démarrage de la mission groupée.'; }
              liee.historiqueStatuts.push({ statut: liee.statut, par: transaction.initiateur, note: remboursee ? 'Livraison annulée après remboursement intégral.' : 'Tournée annulée avant démarrage ; livraison remise à disposition après remboursement d’une commande liée.' });
              await liee.save({ session });
            }
            mission.livreur = null; mission.agence = null; mission.agenceStatut = null; mission.statut = 'annulée'; mission.annuleeLe = new Date();
            mission.historique.push({ statut: 'annulée', par: transaction.initiateur, note: 'Mission groupée annulée automatiquement après remboursement intégral avant le premier arrêt.' });
            await mission.save({ session });
          } else {
            const demandesMission = await DemandeLivraison.find({ missionGroupee: mission?._id || demande.missionGroupee }).session(session);
            for (const liee of demandesMission) {
              if (liee.paiementTransaction?.toString() !== transaction._id.toString()) continue;
              liee.remboursementLitige = { transactionPaiement: transaction._id, date: new Date(), motif: 'Remboursement intégral reçu après le démarrage d’une mission groupée ; intervention opérationnelle requise.' };
              liee.historiqueStatuts.push({ statut: liee.statut, par: transaction.initiateur, note: 'Remboursement intégral reçu après démarrage ; progression suspendue pour traitement manuel.' });
              await liee.save({ session });
            }
          }
        } else if (!demande.recuperationValideeLe && ['en_attente','assignée','en_cours'].includes(demande.statut)) {
          if (demande.livreur) await Livreur.updateOne({ utilisateur: demande.livreur, missionActive: demande._id }, { $set: { missionActive: null } }, { session });
          demande.statut = 'annulée'; demande.livreur = null; demande.agence = null; demande.agenceStatut = null; demande.affectationAccepteeLe = null; demande.annuleeLe = new Date();
          demande.annulationPar = transaction.initiateur; demande.annulationRaison = 'Commande remboursée intégralement avant le retrait.';
          demande.historiqueStatuts.push({ statut: 'annulée', par: transaction.initiateur, note: 'Livraison annulée et affectation libérée après remboursement intégral avant retrait.' });
          await demande.save({ session });
        } else {
          demande.remboursementLitige = { transactionPaiement: transaction._id, date: new Date(), motif: 'Remboursement intégral reçu après validation du retrait ; intervention opérationnelle requise.' };
          demande.historiqueStatuts.push({ statut: demande.statut, par: transaction.initiateur, note: 'Remboursement intégral reçu après retrait ; livraison signalée pour traitement manuel.' });
          await demande.save({ session });
        }
      }
    });
  } finally { await session.endSession(); }
};

const finaliserRemboursementMetier = async (transaction) => {
  if (transaction.statut !== 'remboursé') return;
  const type = transaction.contexte?.type;
  if (type === 'panier_boutique') {
    const commande = await Commande.findOne({ transactionPaiement: transaction._id });
    await restaurerStockSiNecessaire(commande);
  } else if (type === 'panier_multi') {
    const [commandes, restaurants] = await Promise.all([
      Commande.find({ transactionPaiement: transaction._id }),
      CommandeRestaurant.find({ transactionPaiement: transaction._id })
    ]);
    for (const commande of commandes) await restaurerStockSiNecessaire(commande);
    for (const commande of restaurants) {
      const livraison = await DemandeLivraison.findOne({ sourceType:'restauration', sourceId:commande._id }).select('recuperationValideeLe');
      if (!['livrée','en_livraison'].includes(commande.statut) && !livraison?.recuperationValideeLe) { commande.statut = 'annulée'; await commande.save(); }
    }
  } else if (type === 'offre') {
    const offre = await Offre.findById(transaction.contexte.id);
    if (offre?.contexte?.type === 'produit') {
      const commande = await Commande.findOne({ transactionPaiement: transaction._id });
      await restaurerStockSiNecessaire(commande);
    }
  } else if (type === 'reservation_restaurant') {
    const ReservationRestaurant = require('../models/ReservationRestaurant');
    const TableRestaurant = require('../models/TableRestaurant');
    const reservation = await ReservationRestaurant.findById(transaction.contexte.id);
    if (reservation) {
      reservation.statut = 'annulee';
      reservation.paiementStatut = 'rembourse';
      await reservation.save();
      if (reservation.table) await TableRestaurant.findByIdAndUpdate(reservation.table, { statut:'disponible' });
    }
  }
  await synchroniserLivraisonsRemboursees(transaction);
};
const traiter = async (req, res) => {
  try {
    const { statut, referenceFedaPay, erreur } = req.body || {};
    const r = await Remboursement.findById(req.params.id);
    if (!r) return res.status(404).json({ message: 'Remboursement introuvable.' });
    if (!['en_cours', 'réussi', 'échoué', 'annulé'].includes(statut)) {
      return res.status(400).json({ message: 'Statut invalide.' });
    }

    if (statut === 'réussi') {
      if (r.statut === 'réussi') return res.json(r);
      const t = await TransactionPaiement.findById(r.transactionPaiement);
      if (!t) return res.status(404).json({ message: 'Transaction introuvable.' });

      // FedaPay ne doit pas être déclaré remboursé par une simple saisie
      // administrative : on vérifie l'état distant avant de toucher au ledger.
      await verifierRemboursementExterne(t, referenceFedaPay);
      await creerDebitsRemboursement(r, t);

      const cumul = await Remboursement.aggregate([
        { $match: { transactionPaiement: t._id, statut: 'réussi' } },
        { $group: { _id: null, total: { $sum: '$montant' } } }
      ]);
      const totalRembourse = Number(cumul[0]?.total || 0) + Number(r.montant || 0);
      t.statut = totalRembourse >= t.montant ? 'remboursé' : 'approuvé';
      if (t.statut === 'remboursé') await finaliserRemboursementMetier(t);
      await t.save();
      r.statut = 'réussi';
      r.referenceFedaPay = String(referenceFedaPay).trim();
      r.traiteLe = new Date();
      await r.save();
      return res.json(r);
    }

    r.statut = statut;
    r.erreur = String(erreur || '').trim();
    if (['échoué', 'annulé'].includes(statut)) r.traiteLe = new Date();
    await r.save();
    res.json(r);
  } catch (e) {
    res.status(400).json({ message: e.message || 'Traitement du remboursement impossible.' });
  }
};

module.exports = { demander, traiter, finaliserRemboursementMetier, synchroniserLivraisonsRemboursees };
