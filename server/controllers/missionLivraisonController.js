const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');
const MissionLivraison = require('../models/MissionLivraison');
const DemandeLivraison = require('../models/DemandeLivraison');
const Livreur = require('../models/Livreur');
const AgenceLivraison = require('../models/AgenceLivraison');
const TransactionPaiement = require('../models/TransactionPaiement');
const { creerMissionGroupee, rattacherDemandeMission } = require('../utils/missionLivraison');
const { zoneCompatible, sanitiserCodesLivraison } = require('../utils/livraisonRules');
const { creerEntree } = require('../utils/ledger');
const { creerNotification } = require('../utils/notifier');

const obtenirDemandes = async (mission, session = null, { pending = true, minimum = 2 } = {}) => {
  const ids = [...new Set(mission.stops.map(s => String(s.demandeLivraison || '')).filter(Boolean))];
  if (ids.length < minimum) throw new Error('Une mission groupée doit réunir au moins deux commandes distinctes.');
  let query = DemandeLivraison.find({ _id: { $in: ids } });
  if (session) query = query.session(session);
  const demandes = await query;
  if (demandes.length !== ids.length) throw new Error('Une commande liée à cette mission est introuvable.');
  const parId = new Map(demandes.map(d => [String(d._id), d]));
  const demandesOrdonnees = ids.map(id => parId.get(id)).filter(Boolean);
  for (const demande of demandesOrdonnees) {
    const stops = mission.stops.filter(s => String(s.demandeLivraison) === String(demande._id));
    if (stops.filter(s => s.type === 'pickup').length !== 1 || stops.filter(s => s.type === 'dropoff').length !== 1) {
      throw new Error('Chaque commande doit avoir exactement un arrêt de retrait et un arrêt de remise.');
    }
    if (demande.missionGroupee?.toString() !== mission._id.toString()) throw new Error('Une commande liée ne référence plus cette mission.');
    if (pending && (demande.statut !== 'en_attente' || demande.livreur || demande.agence)) throw new Error('Une commande liée n’est plus disponible pour cette mission.');
    if (demande.tarifStatut !== 'confirme' || !['payé', 'a_la_livraison'].includes(demande.paiementStatut)) {
      throw new Error('Chaque commande doit avoir un tarif confirmé et un mode de paiement valide.');
    }
  }
  return demandesOrdonnees;
};

const creer = async (req, res) => {
  try {
    const mission = await creerMissionGroupee({ ...req.body, createur: req.user._id });
    res.status(201).json(mission);
  } catch (e) { res.status(400).json({ message: e.message }); }
};

const rattacher = async (req, res) => {
  try {
    const result = await rattacherDemandeMission({ demandeId: req.body.demandeId, missionId: req.params.id, createur: req.user._id });
    res.json({ demande: sanitiserCodesLivraison(result.demande, 'vendeur'), mission: result.mission });
  } catch (e) { res.status(400).json({ message: e.message }); }
};

const mine = async (req, res) => {
  try {
    const agence = await AgenceLivraison.findOne({ proprietaire: req.user._id }).select('_id').lean();
    const clauses = [{ createur: req.user._id }, { livreur: req.user._id }];
    if (agence?._id) clauses.push({ agence: agence._id });
    const missions = await MissionLivraison.find({ $or: clauses }).populate('stops.demandeLivraison','modePaiementCommande montantAEncaisser paiementStatut encaissementEspeces').sort({ createdAt: -1 }).lean();
    res.json(missions);
  } catch (e) { res.status(500).json({ message: 'Impossible de charger les missions groupées.' }); }
};

const affecter = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    let resultat;
    await session.withTransaction(async () => {
      const mission = await MissionLivraison.findOne({ _id: req.params.id, createur: req.user._id, statut: 'en_attente', livreur: null, agence: null }).session(session);
      if (!mission) throw new Error('Mission introuvable, déjà affectée ou non modifiable.');
      const demandes = await obtenirDemandes(mission, session);
      const { livreurId, agenceId } = req.body || {};
      if (livreurId) {
        const profil = await Livreur.findOne({ utilisateur: livreurId, statut: 'active', disponibilite: 'en_ligne', missionActive: null }).session(session);
        if (!profil) throw new Error('Livreur introuvable, inactif, hors ligne ou déjà engagé.');
        if (demandes.some(d => !zoneCompatible(profil.zoneCouverture, d.adresseLivraison?.ville))) throw new Error('Le livreur ne couvre pas toutes les destinations de la mission.');
        const verrou = await Livreur.findOneAndUpdate({ _id: profil._id, missionActive: null, statut: 'active', disponibilite: 'en_ligne' }, { $set: { missionActive: demandes[0]._id } }, { new: true, session });
        if (!verrou) throw new Error('Le livreur vient d’être affecté à une autre mission.');
        mission.livreur = profil.utilisateur;
        mission.agence = null;
        mission.statut = 'assignée';
        mission.affectationProposeeLe = new Date();
        mission.historique.push({ statut: 'assignée', par: req.user._id, note: 'Mission groupée proposée au livreur.' });
        for (const d of demandes) {
          d.livreur = profil.utilisateur; d.agence = null; d.statut = 'assignée'; d.affectationAccepteeLe = null;
          d.typeLivraison = 'groupée';
          d.historiqueStatuts.push({ statut: 'assignée', par: req.user._id, note: 'Mission groupée proposée au livreur.' });
          await d.save({ session });
        }
        resultat = { mission, notification: { utilisateur: profil.utilisateur, type: 'mission_groupee_proposee', titre: 'Mission groupée proposée', message: 'Une mission groupée vous est proposée. Acceptez-la pour commencer.' } };
      } else if (agenceId) {
        const agence = await AgenceLivraison.findOne({ _id: agenceId, statut: 'active' }).session(session);
        if (!agence) throw new Error('Agence introuvable ou inactive.');
        if (demandes.some(d => !zoneCompatible(agence.zones, d.adresseLivraison?.ville))) throw new Error('L’agence ne couvre pas toutes les destinations de la mission.');
        mission.agence = agence._id; mission.agenceStatut = 'proposee'; mission.livreur = null; mission.statut = 'assignée'; mission.affectationProposeeLe = new Date();
        mission.historique.push({ statut: 'assignée', par: req.user._id, note: 'Mission groupée proposée à l’agence.' });
        for (const d of demandes) {
          d.agence = agence._id; d.agenceStatut = 'proposee'; d.livreur = null; d.statut = 'assignée'; d.affectationAccepteeLe = null;
          d.typeLivraison = 'groupée';
          d.historiqueStatuts.push({ statut: 'assignée', par: req.user._id, note: 'Mission groupée proposée à l’agence.' });
          await d.save({ session });
        }
        resultat = { mission, notification: { utilisateur: agence.proprietaire, type: 'mission_groupee_agence', titre: 'Mission groupée proposée', message: 'Une mission groupée est proposée à votre agence.' } };
      } else throw new Error('Choisissez un livreur ou une agence.');
      await mission.save({ session });
      if (!resultat) resultat = { mission };
    });
    if (resultat?.notification) await creerNotification(req.app.get('io'), resultat.notification.utilisateur, resultat.notification.type, resultat.notification.titre, resultat.notification.message, '/pro/livraisons');
    res.json(resultat?.mission || resultat);
  } catch (e) { res.status(400).json({ message: e.message || 'Affectation de la mission impossible.' }); }
  finally { await session.endSession(); }
};

const repondreAgence = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    const decision = req.body?.decision;
    if (!['acceptee', 'refusee'].includes(decision)) return res.status(400).json({ message: 'Décision invalide.' });
    let resultat;
    await session.withTransaction(async () => {
      const agence = await AgenceLivraison.findOne({ proprietaire: req.user._id, statut: 'active' }).session(session);
      if (!agence) throw new Error('Agence introuvable ou inactive.');
      const mission = await MissionLivraison.findOne({ _id: req.params.id, agence: agence._id, agenceStatut: 'proposee', statut: 'assignée', livreur: null, affectationAccepteeLe: null }).session(session);
      if (!mission) throw new Error('Proposition de mission introuvable ou déjà traitée.');
      const demandes = await obtenirDemandes(mission, session, { pending: false });
      if (decision === 'refusee') {
        mission.agence = null; mission.agenceStatut = 'refusee'; mission.statut = 'en_attente'; mission.affectationProposeeLe = null;
        for (const d of demandes) { d.agence = null; d.agenceStatut = 'refusee'; d.statut = 'en_attente'; d.historiqueStatuts.push({ statut: 'en_attente', par: req.user._id, note: 'Mission groupée refusée par l’agence.' }); await d.save({ session }); }
      } else {
        mission.agenceStatut = 'acceptee';
        for (const d of demandes) { d.agenceStatut = 'acceptee'; d.historiqueStatuts.push({ statut: 'assignée', par: req.user._id, note: 'Mission groupée acceptée par l’agence.' }); await d.save({ session }); }
      }
      mission.historique.push({ statut: decision === 'acceptee' ? 'assignée' : 'en_attente', par: req.user._id, note: decision === 'acceptee' ? 'Mission acceptée par l’agence.' : 'Mission refusée par l’agence.' });
      await mission.save({ session }); resultat = mission;
    });
    res.json(resultat);
  } catch (e) { res.status(400).json({ message: e.message }); }
  finally { await session.endSession(); }
};

const affecterLivreurAgence = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    let resultat;
    await session.withTransaction(async () => {
      const agence = await AgenceLivraison.findOne({ proprietaire: req.user._id, statut: 'active' }).session(session);
      if (!agence) throw new Error('Agence introuvable ou inactive.');
      const mission = await MissionLivraison.findOne({ _id: req.params.id, agence: agence._id, agenceStatut: 'acceptee', statut: 'assignée', livreur: null, affectationAccepteeLe: null }).session(session);
      if (!mission) throw new Error('Mission non disponible pour affectation.');
      const demandes = await obtenirDemandes(mission, session, { pending: false });
      if (demandes.some(d => d.agenceStatut !== 'acceptee')) throw new Error('L’agence doit accepter la mission avant d’affecter un livreur.');
      const livreurId = String(req.body?.livreurId || '');
      if (!livreurId || !agence.livreurs.some(id => String(id) === livreurId)) throw new Error('Ce livreur n’a pas accepté son rattachement à l’agence.');
      const profil = await Livreur.findOne({ utilisateur: livreurId, statut: 'active', disponibilite: 'en_ligne', missionActive: null }).session(session);
      if (!profil) throw new Error('Livreur introuvable, hors ligne ou déjà engagé.');
      if (demandes.some(d => !zoneCompatible(profil.zoneCouverture, d.adresseLivraison?.ville))) throw new Error('Le livreur ne couvre pas toutes les destinations de la mission.');
      const verrou = await Livreur.findOneAndUpdate({ _id: profil._id, missionActive: null, statut: 'active', disponibilite: 'en_ligne' }, { $set: { missionActive: demandes[0]._id } }, { new: true, session });
      if (!verrou) throw new Error('Le livreur vient d’être engagé sur une autre mission.');
      mission.livreur = profil.utilisateur; mission.affectationProposeeLe = new Date();
      mission.historique.push({ statut: 'assignée', par: req.user._id, note: 'Mission groupée proposée à un livreur de l’agence.' });
      for (const d of demandes) { d.livreur = profil.utilisateur; d.affectationAccepteeLe = null; d.historiqueStatuts.push({ statut: 'assignée', par: req.user._id, note: 'Mission groupée proposée au livreur de l’agence.' }); await d.save({ session }); }
      await mission.save({ session }); resultat = { mission, livreur: profil.utilisateur };
    });
    if (resultat?.livreur) await creerNotification(req.app.get('io'), resultat.livreur, 'mission_groupee_proposee', 'Mission groupée proposée', 'Votre agence vous propose une mission groupée.', '/pro/livraisons');
    res.json(resultat?.mission || resultat);
  } catch (e) { res.status(400).json({ message: e.message }); }
  finally { await session.endSession(); }
};

const accepter = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    let resultat;
    await session.withTransaction(async () => {
      const mission = await MissionLivraison.findOne({ _id: req.params.id, livreur: req.user._id, statut: 'assignée', affectationAccepteeLe: null }).session(session);
      if (!mission) throw new Error('Aucune proposition de mission groupée en attente.');
      const demandes = await obtenirDemandes(mission, session, { pending: false });
      const profil = await Livreur.findOne({ utilisateur: req.user._id, statut: 'active', disponibilite: 'en_ligne' }).session(session);
      if (!profil || String(profil.missionActive || '') !== String(demandes[0]._id)) throw new Error('Votre profil livreur n’est pas disponible pour cette mission.');
      if (demandes.some(d => !zoneCompatible(profil.zoneCouverture, d.adresseLivraison?.ville))) throw new Error('Votre profil ne couvre pas toutes les destinations.');
      const date = new Date();
      for (const d of demandes) { d.affectationAccepteeLe = date; d.historiqueStatuts.push({ statut: 'assignée', par: req.user._id, note: 'Mission groupée acceptée par le livreur.' }); await d.save({ session }); }
      mission.affectationAccepteeLe = date; mission.statut = 'en_route'; mission.historique.push({ statut: 'en_route', par: req.user._id, note: 'Le livreur a accepté la mission groupée.' });
      await mission.save({ session }); resultat = mission;
    });
    res.json(resultat);
  } catch (e) { res.status(400).json({ message: e.message }); }
  finally { await session.endSession(); }
};

const refuser = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    let resultat;
    await session.withTransaction(async () => {
      const mission = await MissionLivraison.findOne({ _id: req.params.id, livreur: req.user._id, statut: 'assignée', affectationAccepteeLe: null }).session(session);
      if (!mission) throw new Error('Aucune proposition de mission groupée en attente.');
      const demandes = await obtenirDemandes(mission, session, { pending: false });
      const profil = await Livreur.findOne({ utilisateur: req.user._id }).session(session);
      if (profil) await Livreur.updateOne({ _id: profil._id, missionActive: demandes[0]._id }, { $set: { missionActive: null } }, { session });
      for (const d of demandes) { d.livreur = null; d.statut = mission.agence ? 'assignée' : 'en_attente'; d.affectationAccepteeLe = null; d.historiqueStatuts.push({ statut: d.statut, par: req.user._id, note: 'Mission groupée refusée par le livreur.' }); await d.save({ session }); }
      mission.livreur = null; mission.statut = mission.agence ? 'assignée' : 'en_attente'; mission.affectationProposeeLe = null;
      mission.historique.push({ statut: mission.statut, par: req.user._id, note: 'Mission groupée refusée par le livreur.' });
      await mission.save({ session }); resultat = mission;
    });
    res.json(resultat);
  } catch (e) { res.status(400).json({ message: e.message }); }
  finally { await session.endSession(); }
};

const validerArret = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    let resultat;
    await session.withTransaction(async () => {
      const mission = await MissionLivraison.findOne({ _id: req.params.id, livreur: req.user._id, statut: 'en_route', affectationAccepteeLe: { $ne: null } }).session(session);
      if (!mission) throw new Error('Mission groupée introuvable ou non acceptée.');
      const stops = [...mission.stops].sort((a, b) => a.ordre - b.ordre);
      const stop = stops[mission.arretCourant];
      if (!stop || String(stop._id) !== String(req.params.stopId)) throw new Error('Cet arrêt n’est pas le prochain arrêt de la mission.');
      if (stop.valideeLe) throw new Error('Cet arrêt a déjà été validé.');
      const demande = await DemandeLivraison.findOne({ _id: stop.demandeLivraison, missionGroupee: mission._id, livreur: req.user._id }).session(session);
      if (!demande || !demande.affectationAccepteeLe) throw new Error('Commande liée à cet arrêt introuvable ou non acceptée.');
      if (demande.remboursementLitige?.transactionPaiement) throw new Error('Un remboursement a été confirmé pour cette commande. La progression nécessite une résolution manuelle.');
      const codeAttendu = stop.type === 'pickup' ? demande.codeRecuperation : demande.codeLivraison;
      const code = String(req.body?.code || '').trim();
      if (!code || !codeAttendu || code !== codeAttendu) throw new Error(stop.type === 'pickup' ? 'Code de récupération invalide.' : 'Code de remise invalide.');
      const date = new Date();
      if (stop.type === 'pickup') {
        if (demande.recuperationValideeLe || demande.statut !== 'assignée') throw new Error('Le retrait de cette commande n’est pas validable.');
        demande.recuperationValideeLe = date; demande.statut = 'en_route';
        demande.historiqueStatuts.push({ statut: 'en_route', par: req.user._id, note: 'Retrait validé dans la mission groupée.' });
      } else {
        if (!demande.recuperationValideeLe || demande.livraisonValideeLe || !['en_route', 'arrivée'].includes(demande.statut)) throw new Error('Le retrait doit être validé avant la remise.');
        let encaissementEspeces = null;
        if (demande.modePaiementCommande === 'especes') {
          const montantEncaisse = Number(req.body?.montantEncaisse);
          if (req.body?.confirmerPaiementEspeces !== true) throw new Error('Confirmez explicitement la réception des espèces avant de valider la remise.');
          if (!Number.isFinite(montantEncaisse) || montantEncaisse !== Number(demande.montantAEncaisser)) throw new Error(`Le montant encaissé doit correspondre exactement à ${Number(demande.montantAEncaisser).toLocaleString('fr-FR')} FCFA.`);
          if (demande.paiementStatut !== 'a_la_livraison' || demande.encaissementEspeces?.statut === 'confirme') throw new Error('Cet encaissement a déjà été confirmé ou ne peut plus être encaissé.');
          encaissementEspeces = {reference:`CASH-${randomUUID()}`,montant:montantEncaisse,confirmePar:req.user._id,confirmeLe:date,statut:'confirme'};
          const ModeleCommande = demande.sourceModel === 'Commande' ? require('../models/Commande') : require('../models/CommandeRestaurant');
          const sync = await ModeleCommande.updateOne({_id:demande.sourceId,modePaiementCommande:'especes',paiementStatut:'a_la_livraison'},{$set:{paiementStatut:'collecte_confirmee',paiementConfirmeLe:date,encaissementEspeces}},{session});
          if (!sync.matchedCount && !await ModeleCommande.exists({_id:demande.sourceId,modePaiementCommande:'especes',paiementStatut:'collecte_confirmee'}).session(session)) throw new Error('La commande ne peut pas être marquée comme payée.');
          demande.encaissementEspeces = encaissementEspeces;
          demande.paiementStatut = 'collecte_confirmee';
        }
        demande.livraisonValideeLe = date; demande.statut = 'livrée'; demande.preuveLivraison = { type: 'code', valideeLe: date, missionGroupee: mission._id, stop: stop._id, ...(encaissementEspeces?{paiementEspeces:encaissementEspeces}:{}) };
        demande.historiqueStatuts.push({ statut: 'livrée', par: req.user._id, note: encaissementEspeces ? `Remise validée et espèces encaissées (${encaissementEspeces.montant} FCFA, reçu ${encaissementEspeces.reference}).` : 'Remise validée dans la mission groupée.' });
        if (demande.paiementTransaction && Number(demande.montantLivreur) > 0) {
          const transaction = await TransactionPaiement.findById(demande.paiementTransaction).session(session);
          if (transaction?.statut === 'approuvé') {
            const cle = `livraison_${demande._id}_${demande.livreur}`;
            await creerEntree({ transactionPaiement: transaction._id, commande: { modele: demande.sourceModel || 'DemandeLivraison', id: demande.sourceId || demande._id }, beneficiaire: demande.livreur, montantBrut: Number(demande.montantLivreur), montantNet: Number(demande.montantLivreur), fraisPaiement: 0, type: 'vente', idempotencyKey: cle, session });
          }
        }
      }
      stop.valideeLe = date;
      mission.arretCourant += 1;
      const terminee = mission.arretCourant >= stops.length;
      if (terminee) { mission.statut = 'terminée'; mission.termineeLe = date; mission.historique.push({ statut: 'terminée', par: req.user._id, note: 'Tous les arrêts de la mission ont été validés.' }); }
      else mission.historique.push({ statut: 'en_route', par: req.user._id, note: `Arrêt ${stop.ordre} validé (${stop.type}).` });
      await demande.save({ session }); await mission.save({ session });
      if (terminee) {
        const premiereId = stops[0]?.demandeLivraison;
        if (premiereId) await Livreur.updateOne({ utilisateur: req.user._id, missionActive: premiereId }, { $set: { missionActive: null } }, { session });
      }
      resultat = { mission, demande, stopValide: stop._id, missionTerminee: terminee };
    });
    if (resultat?.demande) {
      const titre = resultat.stopValide ? 'Arrêt de livraison validé' : 'Mise à jour de la tournée';
      const message = resultat.demande.statut === 'livrée' ? 'Votre commande a été remise. La livraison est terminée.' : 'La commande a été récupérée et la tournée continue.';
      try {
        await creerNotification(req.app.get('io'), resultat.demande.client, 'statut_livraison_groupee', titre, message, '/profil');
        if (resultat.demande.encaissementEspeces?.statut==='confirme') await creerNotification(req.app.get('io'),resultat.demande.vendeur,'paiement_especes_confirme','Paiement en espèces confirmé',`Le livreur a confirmé l’encaissement de ${Number(resultat.demande.encaissementEspeces.montant||0).toLocaleString('fr-FR')} FCFA. Le reçu ${resultat.demande.encaissementEspeces.reference} est enregistré.`,resultat.demande.sourceType==='vente'?'/vente':'/restauration');
      } catch(notificationError) { console.error('Notification de tournée non bloquante:',notificationError.message); }
      res.json({ ...resultat, demande: sanitiserCodesLivraison(resultat.demande, 'livreur') });
    } else res.json(resultat);
  } catch (e) { res.status(409).json({ message: e.message || 'Validation de l’arrêt impossible.' }); }
  finally { await session.endSession(); }
};

const annuler = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    let resultat;
    await session.withTransaction(async () => {
      const mission = await MissionLivraison.findOne({ _id: req.params.id, statut: { $in: ['en_attente', 'assignée', 'en_route'] }, arretCourant: 0 }).session(session);
      if (!mission) throw new Error('Une mission déjà démarrée ne peut pas être annulée depuis cet écran.');
      let estAutorise = String(mission.createur) === String(req.user._id);
      if (mission.agence) { const agence = await AgenceLivraison.findOne({ _id: mission.agence, proprietaire: req.user._id }).session(session); estAutorise = estAutorise || !!agence; }
      if (!estAutorise) throw new Error('Vous ne pouvez pas annuler cette mission.');
      if (mission.stops.some(stop => stop.valideeLe)) throw new Error('Une tournée ayant déjà validé un arrêt ne peut plus être annulée automatiquement.');
      const demandes = await obtenirDemandes(mission, session, { pending: false, minimum: 0 });
      if (mission.livreur) {
        const profil = await Livreur.findOne({ utilisateur: mission.livreur }).session(session);
        if (profil) await Livreur.updateOne({ _id: profil._id, missionActive: demandes[0]._id }, { $set: { missionActive: null } }, { session });
      }
      for (const d of demandes) { d.livreur = null; d.agence = null; d.agenceStatut = null; d.missionGroupee = null; d.typeLivraison = 'independante'; d.statut = 'en_attente'; d.affectationAccepteeLe = null; d.historiqueStatuts.push({ statut: 'en_attente', par: req.user._id, note: 'Mission groupée annulée avant démarrage.' }); await d.save({ session }); }
      mission.statut = 'annulée'; mission.annuleeLe = new Date(); mission.historique.push({ statut: 'annulée', par: req.user._id, note: String(req.body?.raison || 'Mission annulée avant démarrage.').slice(0, 500) }); await mission.save({ session }); resultat = mission;
    });
    res.json(resultat);
  } catch (e) { res.status(409).json({ message: e.message }); }
  finally { await session.endSession(); }
};

module.exports = { creer, rattacher, mine, affecter, repondreAgence, affecterLivreurAgence, accepter, refuser, validerArret, annuler };
