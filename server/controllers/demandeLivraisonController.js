const mongoose = require('mongoose');
const DemandeLivraison = require('../models/DemandeLivraison');
const Commande = require('../models/Commande');
const CommandeRestaurant = require('../models/CommandeRestaurant');
const Livreur = require('../models/Livreur');
const EvaluationLivreur = require('../models/EvaluationLivreur');
const { creerNotification } = require('../utils/notifier');
const { estimerTarif } = require('../utils/calculLivraison');
const { creerEntree } = require('../utils/ledger');
const TransactionPaiement = require('../models/TransactionPaiement');
const AgenceLivraison = require('../models/AgenceLivraison');
const Boutique = require('../models/Boutique');
const Restaurant = require('../models/Restaurant');
const DevisLivraison = require('../models/DevisLivraison');
const { randomInt, randomUUID } = require('node:crypto');
const { zoneCompatible, echapperRegex, repartitionTarifValide, transitionAutorisee, sanitiserCodesLivraison } = require('../utils/livraisonRules');
const serialiserDemande = sanitiserCodesLivraison;


// ─── Créer une demande de livraison à partir d'une commande (vente ou restauration) ───
// POST /api/demandes-livraison
const createDemande = async (req, res) => {
  try {
    const { sourceType, sourceId, adresseRecuperation, tarif } = req.body;
    const tarifFourni = tarif !== undefined && tarif !== null && tarif !== '' && Number.isFinite(Number(tarif)) && Number(tarif) >= 0;

    if (!['vente', 'restauration'].includes(sourceType) || !sourceId) {
      return res.status(400).json({ message: 'Type de commande et identifiant sont obligatoires.' });
    }

    const Model = sourceType === 'vente' ? Commande : CommandeRestaurant;
    const sourceModel = sourceType === 'vente' ? 'Commande' : 'CommandeRestaurant';
    const commande = await Model.findById(sourceId);

    if (!commande) return res.status(404).json({ message: 'Commande introuvable.' });
    if (commande.vendeur.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Seul le vendeur de cette commande peut demander une livraison.' });
    }

    const adresse = commande.adresseLivraison || {};
    if (!adresse.ville || !adresse.details) return res.status(400).json({message:'La ville et les indications détaillées de destination sont obligatoires.'});
    if (commande.livraison) return res.status(409).json({message:'Une livraison est déjà rattachée à cette commande.'});
    const existante = await DemandeLivraison.findOne({ sourceType, sourceId });
    if (existante) {
      return res.status(409).json({ message: 'Une demande de livraison existe déjà pour cette commande.' });
    }

    const demande = await DemandeLivraison.create({
      sourceType,
      sourceId,
      sourceModel,
      vendeur: commande.vendeur,
      client: commande.client,
      adresseRecuperation: adresseRecuperation || {},
      adresseLivraison: commande.adresseLivraison || {},
      tarif: tarifFourni ? Number(tarif) : 0,
      tarifStatut: tarifFourni ? 'propose' : 'a_confirmer',
      montantClient: tarifFourni ? Number(tarif) : 0,
      montantLivreur: tarifFourni ? Number(tarif) : 0,
      paiementStatut: 'a_la_livraison',
      codeRecuperation: String(randomInt(100000, 1000000)),
      codeLivraison: String(randomInt(100000, 1000000)),
      historiqueStatuts: [{ statut:'en_attente', par:req.user._id, note:'Demande créée.' }]
    });

    commande.livraison = demande._id;
    await commande.save();

    // ─── Prévient les livreurs déjà en ligne dont la zone couverte
    // correspond à la ville de livraison — sans casser le fonctionnement
    // existant (les livreurs continuent aussi de voir la demande en
    // consultant l'onglet "Demandes" à tout moment). Best-effort : un souci
    // de notification ne doit jamais faire échouer la création de la demande. ───
    try {
      const ville = demande.adresseLivraison?.ville;
      if (ville) {
        const livreursEnZone = await Livreur.find({
          statut: 'active',
          disponibilite: 'en_ligne',
          zoneCouverture: new RegExp(echapperRegex(ville), 'i')
        }).select('utilisateur');

        const io = req.app.get('io');
        for (const l of livreursEnZone) {
          await creerNotification(
            io,
            l.utilisateur,
            'nouvelle_livraison',
            'Nouvelle livraison disponible',
            `Une livraison est disponible à ${ville}.`,
            '/livraison'
          );
        }
      }
    } catch (notifError) {
      console.error('Notification livreurs zone échouée :', notifError.message);
    }

    res.status(201).json(serialiserDemande(demande, 'vendeur'));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erreur serveur.' });
  }
};

// ─── Demandes disponibles pour les livreurs (non assignées) ───
// GET /api/demandes-livraison/disponibles?ville=
const getDemandesDisponibles = async (req, res) => {
  try {
    const { ville } = req.query;
    const profil = await Livreur.findOne({ utilisateur:req.user._id, statut:'active', disponibilite:'en_ligne' });
    if (!profil) return res.status(403).json({ message:'Activez votre profil livreur et votre disponibilité pour consulter les missions.' });
    if (profil.missionActive) return res.json([]);
    const zones = (profil.zoneCouverture||[]).map(z=>String(z).trim()).filter(Boolean);
    if (!zones.length) return res.json([]);
    const zonesRegex = zones.map(z=>new RegExp('^'+echapperRegex(z)+'$', 'i'));
    const filtre = { statut:'en_attente', tarifStatut:'confirme', paiementStatut:{$in:['payé','a_la_livraison']}, livreur:null, agence:null, missionGroupee:null, 'adresseLivraison.ville': { $in: zonesRegex } };
    if (ville) filtre.$and = [{ 'adresseLivraison.ville': new RegExp(echapperRegex(ville), 'i') }];

    const demandes = await DemandeLivraison.find(filtre)
      .populate('vendeur', 'nom prenom telephone')
      .sort({ createdAt: -1 });

    res.json(demandes.map(d => serialiserDemande(d, 'livreur')));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erreur serveur.' });
  }
};

// ─── Accepter une demande (le livreur s'assigne lui-même) ───
// PUT /api/demandes-livraison/:id/accepter
const accepterDemande = async (req, res) => {
  try {
    const profil = await Livreur.findOne({ utilisateur: req.user._id, statut: 'active', disponibilite: 'en_ligne' });
    if (!profil) return res.status(403).json({ message: 'Votre profil livreur doit être actif et disponible en ligne.' });
    const cible = await DemandeLivraison.findById(req.params.id);
    if (!cible) return res.status(404).json({ message: 'Demande introuvable.' });
    if (cible.missionGroupee) return res.status(409).json({message:'Cette demande est intégrée à une mission groupée et ne peut pas être acceptée séparément.'});
    if (cible.tarifStatut !== 'confirme') return res.status(409).json({ message: 'Le tarif doit être confirmé par le client avant acceptation de la course.' });
    if (!['payé','a_la_livraison'].includes(cible.paiementStatut)) return res.status(409).json({message:'Le paiement doit être confirmé ou le mode à la livraison choisi.'});
    if (!zoneCompatible(profil.zoneCouverture, cible.adresseLivraison?.ville)) return res.status(403).json({ message: 'Cette livraison est en dehors de vos zones de couverture.' });
    const verrou = await Livreur.findOneAndUpdate({ _id: profil._id, missionActive: null, statut: 'active', disponibilite: 'en_ligne' }, { $set: { missionActive: cible._id } }, { new: true });
    if (!verrou) return res.status(409).json({ message: 'Vous avez déjà une mission active ou votre disponibilité a changé.' });
    const demande = await DemandeLivraison.findOneAndUpdate(
      { _id:req.params.id, statut:'en_attente', livreur:null, agence:null, tarifStatut:'confirme', paiementStatut:{$in:['payé','a_la_livraison']} },
      { $set:{livreur:req.user._id,statut:'assignée',origineAffectation:'livreur',affectationAccepteeLe:new Date()}, $push:{historiqueStatuts:{statut:'assignée',par:req.user._id,note:'Livreur assigné.'}} },
      { new:true }
    );
    if (!demande) { await Livreur.updateOne({ _id: profil._id, missionActive: cible._id }, { $set: { missionActive: null } }); return res.status(409).json({ message: 'Cette demande a déjà été prise en charge ou ses conditions ont changé.' }); }

    await creerNotification(
      req.app.get('io'),
      demande.vendeur,
      'demande_livraison_acceptee',
      'Livreur trouvé',
      `${req.user.prenom} ${req.user.nom} a accepté votre demande de livraison.`,
      '/vente'
    );

    res.json(serialiserDemande(demande, 'livreur'));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erreur serveur.' });
  }
};

// ─── Mettre à jour le statut (livreur assigné uniquement) ───
// PUT /api/demandes-livraison/:id/statut
const updateStatutDemande = async (req, res) => {
  try {
    const { statut, raison } = req.body || {};
    const demande = await DemandeLivraison.findById(req.params.id);
    if (!demande) return res.status(404).json({ message:'Demande introuvable.' });
    const user = String(req.user._id);
    if (statut === 'annulée') {
      if (demande.missionGroupee) return res.status(409).json({message:'Cette livraison appartient à une mission groupée. Annulez la mission complète avant son démarrage ou contactez le support.'});
      const raisonTexte = String(raison || '').trim();
      if (raisonTexte.length < 5) return res.status(400).json({ message:'Précisez le motif de l’annulation (5 caractères minimum).' });
      const estClientOuVendeur = [demande.client, demande.vendeur].some(x=>String(x)===user);
      const estLivreur = String(demande.livreur||'')===user;
      const agence = demande.agence ? await AgenceLivraison.findById(demande.agence).select('proprietaire') : null;
      const estAgence = agence && String(agence.proprietaire)===user;
      const avantPriseEnCharge = ['en_attente','assignée'].includes(demande.statut) && !demande.livreur;
      const livreurPeutAnnuler = estLivreur && ['assignée','en_cours'].includes(demande.statut) && !demande.recuperationValideeLe;
      const agencePeutAnnuler = estAgence && demande.statut==='assignée' && !demande.livreur;
      if (!((estClientOuVendeur && avantPriseEnCharge) || livreurPeutAnnuler || agencePeutAnnuler)) return res.status(403).json({ message:'Vous ne pouvez plus annuler cette livraison à cette étape. Contactez le support pour une intervention.' });
      const annulee = await DemandeLivraison.findOneAndUpdate({_id:demande._id,statut:demande.statut,livraisonValideeLe:null},{$set:{statut:'annulée',annulationPar:req.user._id,annulationRaison:raisonTexte,annuleeLe:new Date()},$push:{historiqueStatuts:{statut:'annulée',par:req.user._id,note:raisonTexte}}},{new:true});
      if (!annulee) return res.status(409).json({message:'La livraison a changé entre-temps.'});
      if (demande.livreur) await Livreur.updateOne({utilisateur:demande.livreur,missionActive:demande._id},{$set:{missionActive:null}});
      await creerNotification(req.app.get('io'),demande.client,'livraison_annulee','Livraison annulée','La livraison a été annulée. Consultez le motif dans le détail de votre activité.','/profil');
      const role = estLivreur ? 'livreur' : String(demande.client)===user && String(demande.vendeur)===user ? 'client_vendeur' : String(demande.client)===user ? 'client' : 'vendeur';
      return res.json(serialiserDemande(annulee, role));
    }

    if (!['en_cours','arrivée'].includes(statut)) return res.status(400).json({ message:'Statut invalide. Le retrait et la remise sont validés par code.' });
    if (statut==='en_cours' && !['payé','a_la_livraison'].includes(demande.paiementStatut)) return res.status(409).json({message:'Le paiement Loka doit être confirmé, ou le mode paiement à la livraison explicitement choisi, avant le démarrage.'});
    if (demande.missionGroupee) return res.status(409).json({message:'Cette livraison appartient à une mission groupée. Utilisez le suivi de la mission.'});
    if (!demande.livreur || String(demande.livreur)!==user) return res.status(403).json({ message:'Seul le livreur affecté peut mettre à jour cette mission.' });
    if (!demande.affectationAccepteeLe) return res.status(409).json({message:'Le livreur doit accepter explicitement cette affectation avant de démarrer.'});
    if (!transitionAutorisee(demande.statut, statut)) return res.status(409).json({ message:`Transition ${demande.statut} → ${statut} interdite.` });
    const updated = await DemandeLivraison.findOneAndUpdate({_id:demande._id,livreur:req.user._id,statut:demande.statut,paiementStatut:{$in:['payé','a_la_livraison']}},{$set:{statut},$push:{historiqueStatuts:{statut,par:req.user._id,note:'Statut de livraison mis à jour.'}}},{new:true});
    if (!updated) return res.status(409).json({message:'La mission a changé entre-temps.'});
    const messages = { en_cours:'Votre livreur a démarré la course.', arrivée:'Votre livreur est arrivé.' };
    await creerNotification(req.app.get('io'),demande.client,'statut_livraison',statut==='arrivée'?'Livreur arrivé':'Livraison en cours',messages[statut],'/profil');
    res.json(serialiserDemande(updated,'livreur'));
  } catch (error) { console.error(error); res.status(500).json({ message:'Erreur serveur.' }); }
};

// ─── Historique des livraisons du livreur connecté ───
// GET /api/demandes-livraison/mes-livraisons
const getMesLivraisons = async (req, res) => {
  try {
    const demandes = await DemandeLivraison.find({ livreur: req.user._id })
      .populate('vendeur', 'nom prenom telephone')
      .sort({ createdAt: -1 });

    // ─── Rattache l'évaluation du client à chaque livraison, quand elle
    // existe déjà (visible directement dans l'historique du livreur, pas
    // seulement agrégée dans sa note moyenne). ───
    const evaluations = await EvaluationLivreur.find({ livraison: { $in: demandes.map((d) => d._id) } })
      .select('livraison note commentaire createdAt');
    const evaluationParLivraison = new Map(evaluations.map((e) => [e.livraison.toString(), e]));

    const demandesAvecEvaluation = demandes.map((d) => ({
      ...serialiserDemande(d, 'livreur'),
      evaluation: evaluationParLivraison.get(d._id.toString()) || null
    }));

    res.json(demandesAvecEvaluation);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erreur serveur.' });
  }
};


// Historique des livraisons rattachées aux achats du client connecté.
// GET /api/demandes-livraison/mes-livraisons-client
const getLivraisonsClient = async (req, res) => {
  try {
    const demandes = await DemandeLivraison.find({ client: req.user._id })
      .populate('vendeur', 'nom prenom telephone')
      .populate('livreur', 'nom prenom telephone')
      .populate('agence', 'nom zones telephone')
      .sort({ createdAt: -1 });
    res.json(demandes.map(d => serialiserDemande(d, 'client')));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Impossible de charger vos livraisons.' });
  }
};

const getDemandeById = async (req,res) => {
  try {
    const demande = await DemandeLivraison.findById(req.params.id)
      .populate('vendeur','nom prenom telephone')
      .populate('client','nom prenom telephone')
      .populate('livreur','nom prenom telephone');
    if(!demande) return res.status(404).json({message:'Livraison introuvable.'});
    const user=String(req.user._id);
    const visible=[demande.client,demande.vendeur,demande.livreur].filter(Boolean).some(x=>String(x._id||x)===user);
    if(!visible) return res.status(403).json({message:'Accès refusé.'});
    const isClient = String(demande.client?._id||demande.client)===user;
    const isSeller = String(demande.vendeur?._id||demande.vendeur)===user;
    const role = isClient && isSeller ? 'client_vendeur' : isClient ? 'client' : isSeller ? 'vendeur' : 'livreur';
    res.json(serialiserDemande(demande, role));
  }catch(e){res.status(500).json({message:'Impossible de charger la livraison.'});}
};

// ─── Demandes créées par le vendeur connecté ───
// GET /api/demandes-livraison/mes-demandes
const getMesDemandes = async (req, res) => {
  try {
    const demandes = await DemandeLivraison.find({ vendeur: req.user._id })
      .populate('livreur', 'nom prenom telephone')
      .sort({ createdAt: -1 });
    res.json(demandes.map(d => serialiserDemande(d, 'vendeur')));
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erreur serveur.' });
  }
};

// PUT /api/demandes-livraison/:id/tarif/confirmer — confirmation explicite du client.
const confirmerTarif = async (req, res) => {
  try {
    const montant = req.body?.montant === undefined ? null : Number(req.body.montant);
    if (montant !== null && (!Number.isFinite(montant) || montant < 0)) return res.status(400).json({ message: 'Montant invalide.' });
    const demande = await DemandeLivraison.findOne({ _id:req.params.id, client:req.user._id, statut:'en_attente', livreur:null, agence:null, tarifStatut:{$in:['a_confirmer','propose']} });
    if (!demande) return res.status(404).json({ message: 'Demande introuvable, déjà confirmée ou non modifiable.' });
    const montantFinal = montant === null ? Number(demande.tarif) : montant;
    if (!Number.isFinite(montantFinal) || montantFinal < 0) return res.status(400).json({ message: 'Montant invalide.' });
    const priseEnCharge = req.body?.priseEnCharge || 'client';
    if (!['client','vendeur','partage','gratuite'].includes(priseEnCharge)) return res.status(400).json({message:'Mode de prise en charge invalide.'});
    let montantClient;
    let montantVendeur;
    if (priseEnCharge === 'client') { montantClient = montantFinal; montantVendeur = 0; }
    else if (priseEnCharge === 'vendeur' || priseEnCharge === 'gratuite') { montantClient = 0; montantVendeur = montantFinal; }
    else {
      montantClient = req.body?.montantClient === undefined ? null : Number(req.body.montantClient);
      if (montantClient === null || !Number.isFinite(montantClient) || montantClient < 0 || montantClient > montantFinal) return res.status(400).json({message:'Pour un partage, indiquez la part exacte prise en charge par le client.'});
      montantVendeur = montantFinal - montantClient;
    }
    const montantLivreur = req.body?.montantLivreur === undefined ? montantFinal : Number(req.body.montantLivreur);
    if (!repartitionTarifValide({total:montantFinal,montantClient,montantVendeur,montantLivreur})) return res.status(400).json({ message: 'La part client et la part vendeur doivent couvrir le tarif, et le montant livreur doit correspondre au tarif total.' });
    const updated = await DemandeLivraison.findOneAndUpdate({ _id:demande._id, client:req.user._id, statut:'en_attente', livreur:null, agence:null, tarifStatut:{$in:['a_confirmer','propose']} }, { $set:{ tarif:montantFinal, montantClient, montantVendeur, montantLivreur, priseEnChargePar:priseEnCharge, tarifStatut:'confirme', tarifConfirmePar:req.user._id, tarifConfirmeLe:new Date() } }, { new:true });
    if (!updated) return res.status(409).json({ message: 'Le tarif a été confirmé ou modifié entre-temps.' });
    res.json(serialiserDemande(updated, 'client'));
  } catch (e) { console.error(e); res.status(500).json({ message: 'Impossible de confirmer le tarif.' }); }
};

// Origine fiable : coordonnées configurées et confirmées par le propriétaire de l'établissement.
const chargerContexteDevis = async ({ sourceType, sourceId, destination, clientId }) => {
  if (!['vente','restauration'].includes(sourceType) || !sourceId) throw new Error('Établissement de départ obligatoire.');
  const Source = sourceType === 'vente' ? Boutique : Restaurant;
  const source = await Source.findOne({_id:sourceId,statut:'active'}).select('localisation proprietaire nom');
  if (!source) throw new Error('Établissement introuvable ou inactif.');
  if (String(source.proprietaire) === String(clientId)) throw new Error('Vous ne pouvez pas commander dans votre propre établissement.');
  const origine = source.localisation || {};
  if (!origine.coordonneesVerifieesLe || !Number.isFinite(Number(origine.latitude)) || !Number.isFinite(Number(origine.longitude))) throw new Error('Les coordonnées GPS de départ doivent être enregistrées et confirmées par l’établissement.');
  if (!destination || !String(destination.ville||'').trim() || !String(destination.details||'').trim()) throw new Error('La ville et les indications de destination sont obligatoires.');
  if (destination.latitude == null || destination.longitude == null) throw new Error('La destination doit comporter des coordonnées GPS valides.');
  const latitude = Number(destination.latitude), longitude = Number(destination.longitude);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) throw new Error('La destination doit comporter des coordonnées GPS valides.');
  return {
    source,
    origine: { ville:origine.ville || '', quartier:origine.quartier || '', details:origine.details || '', latitude:Number(origine.latitude), longitude:Number(origine.longitude) },
    destination: { ville:String(destination.ville).trim().slice(0,100), quartier:String(destination.quartier||'').trim().slice(0,100), details:String(destination.details).trim().slice(0,500), latitude, longitude, mapUrl:String(destination.mapUrl||'').trim().slice(0,1000), formattedAddress:String(destination.formattedAddress||'').trim().slice(0,300) }
  };
};

const listerOptionsLivraison = async (req,res) => {
  try {
    const {sourceType,sourceId,destination}=req.body||{};
    const {source}=await chargerContexteDevis({sourceType,sourceId,destination,clientId:req.user._id});
    const ville=String(destination.ville).trim();
    const [livreurs,agences]=await Promise.all([
      Livreur.find({statut:'active',disponibilite:'en_ligne',missionActive:null,tarifBase:{$ne:null},supplementKm:{$ne:null}}).populate('utilisateur','nom prenom photo telephone').limit(100),
      AgenceLivraison.find({statut:'active',tarifBase:{$ne:null},supplementKm:{$ne:null}}).limit(100)
    ]);
    const options=[];
    for(const profil of livreurs){
      if(!zoneCompatible(profil.zoneCouverture,ville))continue;
      options.push({type:'livreur',id:profil.utilisateur._id,nom:[profil.utilisateur.prenom,profil.utilisateur.nom].filter(Boolean).join(' ')||'Livreur indépendant',photo:profil.utilisateur.photo||'',telephone:profil.utilisateur.telephone||'',moyenTransport:profil.moyenTransport,tarifBase:profil.tarifBase,supplementKm:profil.supplementKm,distanceIncluseKm:profil.distanceIncluseKm||0});
    }
    for(const agence of agences){
      if(!zoneCompatible(agence.zones,ville))continue;
      options.push({type:'agence',id:agence._id,nom:agence.nom,telephone:agence.telephone||'',tarifBase:agence.tarifBase,supplementKm:agence.supplementKm,distanceIncluseKm:agence.distanceIncluseKm||0});
    }
    res.json({etablissement:{id:source._id,nom:source.nom},options});
  }catch(e){res.status(400).json({message:e.message||'Impossible de rechercher les prestataires disponibles.'});}
};

const creerDevisLivraison = async (req,res) => {
  try {
    const {sourceType,sourceId,destination,providerType,providerId}=req.body||{};
    if(!['livreur','agence'].includes(providerType)||!providerId)return res.status(400).json({message:'Prestataire de livraison obligatoire.'});
    const {source,origine,destination:destinationFinale}=await chargerContexteDevis({sourceType,sourceId,destination,clientId:req.user._id});
    let provider;
    if(providerType==='livreur') provider=await Livreur.findOne({utilisateur:providerId,statut:'active',disponibilite:'en_ligne',missionActive:null});
    else provider=await AgenceLivraison.findOne({_id:providerId,statut:'active'});
    if(!provider)return res.status(409).json({message:'Le prestataire sélectionné n’est plus disponible.'});
    const zones=providerType==='livreur'?provider.zoneCouverture:provider.zones;
    if(!zoneCompatible(zones,destinationFinale.ville))return res.status(409).json({message:'Le prestataire ne couvre pas cette destination.'});
    const estimation=await estimerTarif({livreurId:providerType==='livreur'?providerId:null,agenceId:providerType==='agence'?providerId:null,origine,destination:destinationFinale});
    if(estimation.statut!=='estimation'||estimation.total===null)return res.status(409).json({message:'Le barème ou les coordonnées ne permettent pas encore de calculer un tarif fiable.'});
    const devis=await DevisLivraison.create({client:req.user._id,sourceType,sourceId,providerType,providerId,origine,destination:destinationFinale,distanceKm:estimation.distanceKm,tarifBase:estimation.base,supplementKm:estimation.supplement,distanceIncluseKm:Number(provider.distanceIncluseKm)||0,montant:estimation.total,expiresAt:new Date(Date.now()+10*60*1000)});
    res.status(201).json({devisId:devis._id,montant:devis.montant,devise:devis.devise,distanceKm:devis.distanceKm,expiresAt:devis.expiresAt,prestataire:{type:providerType,id:providerId,nom:providerType==='agence'?provider.nom:undefined}});
  }catch(e){res.status(400).json({message:e.message||'Impossible de créer le devis de livraison.'});}
};

// Estimation non engageante ; le paiement exige le devis serveur dédié.
const estimerLivraison = async (req,res) => {
  try {
    const { sourceType, sourceId, livreurId, agenceId, destination } = req.body || {};
    if (!!livreurId === !!agenceId) return res.status(400).json({message:'Sélectionnez un seul livreur ou une seule agence.'});
    const {source,origine,destination:destinationFinale}=await chargerContexteDevis({sourceType,sourceId,destination,clientId:req.user._id});
    const fournisseur=livreurId?await Livreur.findOne({utilisateur:livreurId,statut:'active',disponibilite:'en_ligne',missionActive:null}):await AgenceLivraison.findOne({_id:agenceId,statut:'active'});
    if(!fournisseur)return res.status(409).json({message:'Le prestataire sélectionné est indisponible.'});
    if(!zoneCompatible(livreurId?fournisseur.zoneCouverture:fournisseur.zones,destinationFinale.ville))return res.status(409).json({message:'Le prestataire ne couvre pas cette destination.'});
    const estimation=await estimerTarif({livreurId,agenceId,origine,destination:destinationFinale});
    if(estimation.statut!=='estimation'||estimation.total===null)return res.status(409).json({message:'Le barème ou les coordonnées ne permettent pas encore de calculer un tarif fiable.',estimation});
    res.json({...estimation,etablissement:{id:source._id,nom:source.nom},prestataire:{type:livreurId?'livreur':'agence',id:livreurId||agenceId},engageant:false});
  }catch(e){res.status(400).json({message:e.message||'Impossible de calculer le tarif.'});}
};

// PUT /api/demandes-livraison/:id/recuperation
const validerRecuperation = async (req,res) => {
  try {
    const demande=await DemandeLivraison.findById(req.params.id);
    if(!demande) return res.status(404).json({message:'Demande introuvable.'});
    // Vérifier l'identité et l'affectation AVANT toute comparaison OTP :
    // sinon un tiers peut utiliser la différence 403/409 comme oracle de code.
    if(!demande.livreur || demande.livreur.toString()!==req.user._id.toString()) return res.status(403).json({message:'Seul le livreur assigné peut valider la récupération.'});
    if(demande.missionGroupee) return res.status(409).json({message:'Cette livraison appartient à une mission groupée. Validez l’arrêt depuis la mission.'});
    if(demande.remboursementLitige?.transactionPaiement) return res.status(409).json({message:'Un remboursement a été confirmé. Le retrait est suspendu jusqu’à la résolution manuelle du dossier.'});
    const code=String(req.body?.code || '').trim();
    if(!code || !demande.codeRecuperation || code !== demande.codeRecuperation) return res.status(409).json({message:'Code de récupération invalide.'});
    if(!demande.affectationAccepteeLe) return res.status(409).json({message:'L’affectation doit être acceptée avant le retrait.'});
    if (demande.recuperationValideeLe || demande.statut !== 'en_cours') return res.status(409).json({ message: 'La récupération doit être en cours et ne peut être validée qu’une seule fois.' });
    const miseAJour = await DemandeLivraison.findOneAndUpdate({ _id: demande._id, livreur: req.user._id, statut: 'en_cours', recuperationValideeLe: null, paiementStatut: { $in: ['payé','a_la_livraison'] } }, { $set: { recuperationValideeLe: new Date(), statut: 'en_route' }, $push: { historiqueStatuts: { statut: 'en_route', par: req.user._id, note: 'Récupération validée.' } } }, { new: true });
    if (!miseAJour) return res.status(409).json({ message: 'Cette récupération a déjà été validée ou la mission a changé.' });
    Object.assign(demande, miseAJour.toObject());
    await creerNotification(req.app.get('io'),demande.client,'statut_livraison','Commande récupérée','Votre livraison est maintenant en route.','/profil');
    res.json(serialiserDemande(demande, 'livreur'));
  }catch(e){console.error(e);res.status(500).json({message:'Erreur serveur.'});}
};

// PUT /api/demandes-livraison/:id/livraison
const validerLivraison = async (req,res) => {
  const session = await mongoose.startSession();
  try {
    let demande = null;
    let terminee = null;
    let encaissementEspeces = null;
    await session.withTransaction(async () => {
      demande = await DemandeLivraison.findById(req.params.id).session(session);
      if(!demande) throw Object.assign(new Error('Demande introuvable.'),{status:404});
      if(!demande.livreur || demande.livreur.toString()!==req.user._id.toString()) throw Object.assign(new Error('Seul le livreur assigné peut valider la remise.'),{status:403});
      if(demande.missionGroupee) throw Object.assign(new Error('Cette livraison appartient à une mission groupée. Validez l’arrêt depuis la mission.'),{status:409});
      if(demande.remboursementLitige?.transactionPaiement) throw Object.assign(new Error('Un remboursement a été confirmé après le retrait. La remise nécessite une résolution manuelle avant de continuer.'),{status:409});
      const code=String(req.body?.code || '').trim();
      if(!code || !demande.codeLivraison || code !== demande.codeLivraison) throw Object.assign(new Error('Code de remise invalide.'),{status:409});
      if(!demande.affectationAccepteeLe) throw Object.assign(new Error('L’affectation doit être acceptée avant la remise.'),{status:409});
      if (!demande.recuperationValideeLe || !['en_route', 'arrivée'].includes(demande.statut)) throw Object.assign(new Error('La livraison doit être en route ou arrivée avant la remise.'),{status:409});
      if (demande.modePaiementCommande === 'especes') {
        const montantEncaisse = Number(req.body?.montantEncaisse);
        if (req.body?.confirmerPaiementEspeces !== true) throw Object.assign(new Error('Confirmez explicitement la réception des espèces avant de valider la remise.'),{status:400});
        if (!Number.isFinite(montantEncaisse) || montantEncaisse !== Number(demande.montantAEncaisser)) throw Object.assign(new Error(`Le montant encaissé doit correspondre exactement à ${Number(demande.montantAEncaisser).toLocaleString('fr-FR')} FCFA.`),{status:409});
        if (demande.paiementStatut !== 'a_la_livraison' || demande.encaissementEspeces?.statut === 'confirme') throw Object.assign(new Error('Cet encaissement a déjà été confirmé ou ne peut plus être encaissé.'),{status:409});
        encaissementEspeces = {reference:`CASH-${randomUUID()}`,montant:montantEncaisse,confirmePar:req.user._id,confirmeLe:new Date(),statut:'confirme'};
      }
      const date = new Date();
      const preuve = { type:'code', valideeLe:date, ...(encaissementEspeces?{paiementEspeces:encaissementEspeces}: {}) };
      const setFinal = { livraisonValideeLe:date, statut:'livrée', preuveLivraison:preuve, ...(encaissementEspeces?{encaissementEspeces,paiementStatut:'collecte_confirmee'}:{}) };
      terminee = await DemandeLivraison.findOneAndUpdate({ _id: demande._id, livreur: req.user._id, statut: { $in: ['en_route', 'arrivée'] }, recuperationValideeLe: { $ne: null }, livraisonValideeLe: null, paiementStatut: { $in: ['payé','a_la_livraison'] } }, { $set:setFinal, $push: { historiqueStatuts: { statut: 'livrée', par: req.user._id, note: encaissementEspeces ? `Remise validée et espèces encaissées (${encaissementEspeces.montant} FCFA, reçu ${encaissementEspeces.reference}).` : 'Remise validée par code.' } } }, { new: true, session });
      if (!terminee) throw Object.assign(new Error('Cette livraison a déjà été validée ou son état a changé.'),{status:409});
      if (encaissementEspeces && demande.sourceId && demande.sourceModel) {
        const ModeleCommande = demande.sourceModel === 'Commande' ? Commande : CommandeRestaurant;
        const sync = await ModeleCommande.updateOne({_id:demande.sourceId,modePaiementCommande:'especes',paiementStatut:'a_la_livraison'},{$set:{paiementStatut:'collecte_confirmee',paiementConfirmeLe:encaissementEspeces.confirmeLe,encaissementEspeces}},{session});
        if (!sync.matchedCount && !await ModeleCommande.exists({_id:demande.sourceId,modePaiementCommande:'especes',paiementStatut:'collecte_confirmee'}).session(session)) throw new Error('La commande ne peut pas être marquée comme payée. La remise n’a pas été finalisée.');
      }
    });
    Object.assign(demande, terminee.toObject());
    if (demande.paiementTransaction && Number(demande.montantLivreur) > 0) {
      const transaction = await TransactionPaiement.findById(demande.paiementTransaction);
      if (transaction && transaction.statut === 'approuvé') {
        let beneficiaireId = demande.livreur || null;
        if (!beneficiaireId && demande.agence) {
          const agence = await AgenceLivraison.findById(demande.agence).select('proprietaire');
          beneficiaireId = agence?.proprietaire || null;
        }
        if (beneficiaireId) await creerEntree({
          transactionPaiement: transaction._id,
          commande: { modele: demande.sourceModel || 'DemandeLivraison', id: demande.sourceId || demande._id },
          beneficiaire: beneficiaireId,
          montantBrut: Number(demande.montantLivreur),
          montantNet: Number(demande.montantLivreur),
          fraisPaiement: 0,
          type: 'vente',
          idempotencyKey: `livraison_${demande._id}_${beneficiaireId}`,
          note: `Rémunération de livraison ${demande._id}`
        });
      }
    }
    await Livreur.updateOne({ utilisateur: req.user._id, missionActive: demande._id }, { $set: { missionActive: null } });
    try {
      await creerNotification(req.app.get('io'),demande.client,'livraison_terminee','Livraison terminée',encaissementEspeces?'La remise et le paiement en espèces ont été confirmés par le livreur.':'La remise de votre commande a été validée.','/profil');
      if (encaissementEspeces) await creerNotification(req.app.get('io'),demande.vendeur,'paiement_especes_confirme','Paiement en espèces confirmé',`Le livreur a confirmé l’encaissement de ${encaissementEspeces.montant.toLocaleString('fr-FR')} FCFA pour la commande ${demande.sourceId}. Le reçu ${encaissementEspeces.reference} est enregistré.`,demande.sourceType==='vente'?'/vente':'/restauration');
    } catch(notificationError) { console.error('Notification de remise non bloquante:',notificationError.message); }
    res.json(serialiserDemande(demande, 'livreur'));
  }catch(e){console.error(e);res.status(e.status||500).json({message:e.message||'Impossible de confirmer la remise.'});}
  finally { await session.endSession(); }
};

// Le livreur doit accepter une affectation proposée par un professionnel ou une agence.
const accepterAffectation = async (req,res) => {
  try {
    const demande = await DemandeLivraison.findOne({_id:req.params.id,livreur:req.user._id,statut:'assignée',affectationAccepteeLe:null});
    if (!demande) return res.status(404).json({message:'Aucune affectation en attente pour ce livreur.'});
    if (demande.missionGroupee) return res.status(409).json({message:'Cette livraison appartient à une mission groupée. Acceptez la mission complète.'});
    if (demande.tarifStatut!=='confirme') return res.status(409).json({message:'Le tarif doit être confirmé avant acceptation.'});
    if (!['payé','a_la_livraison'].includes(demande.paiementStatut)) return res.status(409).json({message:'Le paiement doit être confirmé ou le mode à la livraison choisi avant acceptation.'});
    const profil = await Livreur.findOne({utilisateur:req.user._id,statut:'active',disponibilite:'en_ligne'});
    if (!profil) return res.status(403).json({message:'Votre profil doit être actif et disponible en ligne.'});
    if (!zoneCompatible(profil.zoneCouverture,demande.adresseLivraison?.ville)) return res.status(403).json({message:'Cette mission est hors de vos zones de couverture.'});
    const verrou = await Livreur.findOneAndUpdate({_id:profil._id,missionActive:null,statut:'active',disponibilite:'en_ligne'},{$set:{missionActive:demande._id}},{new:true});
    if (!verrou) return res.status(409).json({message:'Vous avez déjà une mission active.'});
    const accepted = await DemandeLivraison.findOneAndUpdate({_id:demande._id,livreur:req.user._id,statut:'assignée',affectationAccepteeLe:null,paiementStatut:{$in:['payé','a_la_livraison']}},{$set:{affectationAccepteeLe:new Date()},$push:{historiqueStatuts:{statut:'assignée',par:req.user._id,note:'Affectation acceptée par le livreur.'}}},{new:true});
    if (!accepted) { await Livreur.updateOne({_id:profil._id,missionActive:demande._id},{$set:{missionActive:null}}); return res.status(409).json({message:'Cette affectation a changé entre-temps.'}); }
    await creerNotification(req.app.get('io'),demande.vendeur,'livraison_assignee','Livreur confirmé','Le livreur a accepté la mission.','/pro/livraisons');
    if (demande.agence) { const agence = await AgenceLivraison.findById(demande.agence).select('proprietaire'); if (agence) await creerNotification(req.app.get('io'),agence.proprietaire,'livreur_agence_confirme','Livreur confirmé','Le livreur a accepté la mission de votre agence.','/pro/livraisons'); }
    res.json(serialiserDemande(accepted,'livreur'));
  } catch(e) { console.error(e); res.status(500).json({message:'Impossible d’accepter cette affectation.'}); }
};

const refuserAffectation = async (req,res) => {
  try {
    const demande = await DemandeLivraison.findOne({_id:req.params.id,livreur:req.user._id,statut:'assignée',affectationAccepteeLe:null});
    if (!demande) return res.status(404).json({message:'Aucune affectation en attente pour ce livreur.'});
    if (demande.missionGroupee) return res.status(409).json({message:'Cette livraison appartient à une mission groupée. Répondez depuis la mission complète.'});
    const updated = await DemandeLivraison.findOneAndUpdate({_id:demande._id,livreur:req.user._id,statut:'assignée',affectationAccepteeLe:null,paiementStatut:{$in:['payé','a_la_livraison']}},{$set:{livreur:null,statut:demande.agence?'assignée':'en_attente',affectationAccepteeLe:null},$push:{historiqueStatuts:{statut:demande.agence?'assignée':'en_attente',par:req.user._id,note:String(req.body?.raison||'Affectation refusée par le livreur').slice(0,500)}}},{new:true});
    if (!updated) return res.status(409).json({message:'Cette affectation a changé entre-temps.'});
    await creerNotification(req.app.get('io'),demande.vendeur,'livraison_refusee','Affectation refusée','Le livreur ne peut pas prendre cette mission.','/pro/livraisons');
    if (demande.agence) { const agence = await AgenceLivraison.findById(demande.agence).select('proprietaire'); if (agence) await creerNotification(req.app.get('io'),agence.proprietaire,'livreur_agence_refuse','Affectation refusée','Le livreur ne peut pas prendre cette mission.','/pro/livraisons'); }
    res.json(serialiserDemande(updated,'livreur'));
  } catch(e) { console.error(e); res.status(500).json({message:'Impossible de refuser cette affectation.'}); }
};

// PUT /api/demandes-livraison/:id/assigner
// Permet au vendeur/restaurant de choisir son livreur interne ou une agence,
// sans passer par le marché des demandes publiques.
const assignerLivraison = async (req,res) => {
  try {
    const { livreurId, agenceId, type='independante' } = req.body || {};
    const demande = await DemandeLivraison.findById(req.params.id);
    if (!demande) return res.status(404).json({message:'Demande introuvable.'});
    if (demande.missionGroupee) return res.status(409).json({message:'Cette livraison appartient à une mission groupée et ne peut pas être affectée séparément.'});
    if (String(demande.vendeur) !== String(req.user._id)) return res.status(403).json({message:'Seul le professionnel à l’origine de la commande peut assigner la livraison.'});
    if (demande.statut !== 'en_attente' || demande.livreur || demande.agence) return res.status(409).json({message:'Cette demande n’est plus disponible pour une affectation.'});
    if (demande.tarifStatut !== 'confirme') return res.status(409).json({message:'Le tarif doit être confirmé par le client avant affectation.'});
    if (!['payé','a_la_livraison'].includes(demande.paiementStatut)) return res.status(409).json({message:'Le paiement doit être confirmé ou le mode à la livraison choisi avant affectation.'});

    let update = {};
    if (livreurId) {
      if (!['interne', 'independante'].includes(type)) return res.status(400).json({message:'Type de livraison invalide.'});
      const filtre = { utilisateur: livreurId, statut:'active', disponibilite:'en_ligne' };
      if (type === 'interne') filtre.employeur = req.user._id;
      const profil = await Livreur.findOne(filtre);
      if (!profil) return res.status(404).json({message:'Livreur introuvable, inactif ou indisponible.'});
      if (!zoneCompatible(profil.zoneCouverture, demande.adresseLivraison?.ville)) return res.status(409).json({message:'Le livreur ne couvre pas la zone de destination.'});
      if (profil.missionActive) return res.status(409).json({message:'Ce livreur est déjà engagé sur une mission.'});
      update = { livreur: profil.utilisateur, agence: null, agenceStatut:null, affectationAccepteeLe:null, typeLivraison:type, origineAffectation:type==='interne'?'interne':'vendeur' };
    } else if (agenceId) {
      const agence = await AgenceLivraison.findOne({_id:agenceId, statut:'active'});
      if (!agence) return res.status(404).json({message:'Agence introuvable ou inactive.'});
      if (!zoneCompatible(agence.zones, demande.adresseLivraison?.ville)) return res.status(409).json({message:'Cette agence ne couvre pas la zone de destination.'});
      update = { agence:agence._id, agenceStatut:'proposee', livreur:null, affectationAccepteeLe:null, typeLivraison:'agence', origineAffectation:'agence' };
    } else return res.status(400).json({message:'Livreur ou agence obligatoire.'});

    const affectee = await DemandeLivraison.findOneAndUpdate(
      {_id:demande._id, statut:'en_attente', livreur:null, agence:null, tarifStatut:'confirme', paiementStatut:{$in:['payé','a_la_livraison']}},
      {$set:{...update, statut:'assignée'}, $push:{historiqueStatuts:{statut:'assignée',par:req.user._id,note:'Livraison affectée par le professionnel.'}}},
      {new:true}
    );
    if (!affectee) return res.status(409).json({message:'La demande a été affectée entre-temps.'});
    await creerNotification(req.app.get('io'),demande.client,'livraison_assignee','Livraison affectée','La prise en charge de votre livraison est en cours.','/profil');
    if (livreurId) await creerNotification(req.app.get('io'),livreurId,'affectation_livraison','Nouvelle mission proposée','Un professionnel vous propose une mission. Acceptez-la pour commencer.','/pro/livraisons');
    if (agenceId) { const agenceCible = await AgenceLivraison.findById(agenceId).select('proprietaire'); if (agenceCible) await creerNotification(req.app.get('io'),agenceCible.proprietaire,'mission_agence_proposee','Nouvelle mission proposée','Un professionnel propose une livraison à votre agence.','/pro/livraisons'); }
    res.json(serialiserDemande(affectee, 'vendeur'));
  } catch(e) { console.error(e); res.status(500).json({message:'Impossible d’affecter la livraison.'}); }
};

module.exports = {
  createDemande,
  getDemandesDisponibles,
  accepterDemande,
  updateStatutDemande,
  getMesLivraisons,
  getLivraisonsClient,
  getMesDemandes,
  estimerLivraison,
  listerOptionsLivraison,
  creerDevisLivraison,
  confirmerTarif,
  accepterAffectation,
  refuserAffectation,
  validerRecuperation,
  validerLivraison,
  assignerLivraison,
  getDemandeById
};
