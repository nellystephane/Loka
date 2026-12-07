const TransactionPaiement = require('../models/TransactionPaiement');
const Paiement = require('../models/Paiement');
const Ledger = require('../models/Ledger');
const Offre = require('../models/Offre');
const OffreLivraison = require('../models/OffreLivraison');
const DemandeLivraison = require('../models/DemandeLivraison');
const DevisLivraison = require('../models/DevisLivraison');
const Livreur = require('../models/Livreur');
const AgenceLivraison = require('../models/AgenceLivraison');
const { zoneCompatible, paiementEspecesAutorise, livraisonPriseEnCharge, calculerMontantAEncaisser } = require('../utils/livraisonRules');
const { randomInt, randomUUID } = require('node:crypto');
const Boutique = require('../models/Boutique');
const Restaurant = require('../models/Restaurant');
const Produit = require('../models/Produit');
const Plat = require('../models/Plat');
const { creerCheckoutFedaPay, construireEvenementWebhook } = require('../utils/fedapayClient');
const { creerNotification } = require('../utils/notifier');
const { libererArticles, confirmerVenteArticles, reserverArticles } = require('../utils/stock');
const mongoose = require('mongoose');
const { expirerSiNecessaire, finaliserOffrePayee } = require('./offreController');

// ─── Construit l'objet "customer" FedaPay à partir d'un utilisateur
// Loka, sans jamais transmettre de donnée sensible superflue. ───
const clientFedaPay = (user) => ({
  firstname: user.prenom,
  lastname: user.nom,
  email: user.email,
  ...(user.telephone ? { phone_number: { number: user.telephone, country: 'bj' } } : {})
});

const calculerPartLivraisonClient = ({ fraisLivraison=0, priseEnCharge='client', partClient=null }) => {
  const frais = Math.max(0, Number(fraisLivraison) || 0);
  if (priseEnCharge === 'gratuite' || priseEnCharge === 'vendeur') return 0;
  if (priseEnCharge === 'partage') return Math.min(frais, Math.max(0, Number(partClient ?? Math.ceil(frais/2)) || 0));
  return frais;
};

const verifierDevisLivraison = async ({ devisId, clientId, sourceType, sourceId, adresseLivraison }) => {
  if (!devisId) throw new Error('Un devis de livraison serveur est obligatoire avant paiement.');
  const devis = await DevisLivraison.findOne({ _id: devisId, client: clientId, sourceType, sourceId, statut: 'actif', expiresAt: { $gt: new Date() } });
  if (!devis) throw new Error('Le devis de livraison est expiré, déjà utilisé ou ne correspond pas à cette commande. Recalculez les frais.');
  const destination = devis.destination || {};
  const normaliser = value => String(value || '').trim().toLocaleLowerCase('fr');
  if (normaliser(destination.ville) !== normaliser(adresseLivraison?.ville)
    || normaliser(destination.quartier) !== normaliser(adresseLivraison?.quartier)
    || String(destination.details || '').trim() !== String(adresseLivraison?.details || '').trim()
    || Number(destination.latitude) !== Number(adresseLivraison?.latitude)
    || Number(destination.longitude) !== Number(adresseLivraison?.longitude)) {
    throw new Error('La destination a changé depuis le devis. Recalculez les frais avant paiement.');
  }
  const Source = sourceType === 'vente' ? Boutique : Restaurant;
  const source = await Source.findOne({ _id: sourceId, statut: 'active' }).select('localisation');
  if (!source?.localisation?.coordonneesVerifieesLe
    || Number(source.localisation.latitude) !== Number(devis.origine.latitude)
    || Number(source.localisation.longitude) !== Number(devis.origine.longitude)) {
    throw new Error('Le point de départ de l’établissement a changé. Recalculez le devis.');
  }
  if (devis.providerType === 'livreur') {
    const profil = await Livreur.findOne({ utilisateur: devis.providerId, statut: 'active', disponibilite: 'en_ligne', missionActive: null });
    if (!profil) throw new Error('Le livreur du devis n’est plus disponible. Choisissez un autre prestataire.');
    if (!zoneCompatible(profil.zoneCouverture, destination.ville)) throw new Error('Le livreur ne couvre plus cette destination. Recalculez le devis.');
  } else {
    const agence = await AgenceLivraison.findOne({ _id: devis.providerId, statut: 'active' });
    if (!agence) throw new Error('L’agence du devis n’est plus disponible. Choisissez un autre prestataire.');
    if (!zoneCompatible(agence.zones, destination.ville)) throw new Error('L’agence ne couvre plus cette destination. Recalculez le devis.');
  }
  return devis;
};

const idsDevisDansDonnees = (donnees, type) => {
  if (type === 'panier_boutique' || type === 'panier_restaurant') return donnees?.devisLivraisonId ? [donnees.devisLivraisonId] : [];
  if (type === 'panier_multi') return (donnees?.groupes || []).map(g => g.devisLivraisonId).filter(Boolean);
  return [];
};

const reserverDevis = async ({ donnees, type, clientId }) => {
  const ids = idsDevisDansDonnees(donnees, type);
  const reserves = [];
  for (const id of ids) {
    const devis = await DevisLivraison.findOneAndUpdate({ _id: id, client: clientId, statut: 'actif', expiresAt: { $gt: new Date() } }, { $set: { statut: 'reserve' } }, { new: true });
    if (!devis) {
      if (reserves.length) await DevisLivraison.updateMany({ _id: { $in: reserves }, statut: 'reserve', transactionPaiement: null }, { $set: { statut: 'actif' } });
      throw new Error('Un devis de livraison a expiré ou a déjà été utilisé. Recalculez les frais.');
    }
    reserves.push(devis._id);
  }
  return reserves;
};

const creerDemandeLivraisonAutomatique = async ({ sourceType, commande, fraisLivraison, priseEnCharge, montantClient, montantLivreur, transactionPaiement, devisLivraisonId, modePaiementCommande='loka', montantAEncaisser=0, notifier=true, io, session }) => {
  if (!((sourceType==='vente' && commande.livraisonDemandee) || (sourceType==='restauration' && commande.modeService==='livraison'))) return null;
  const existanteQuery = DemandeLivraison.findOne({sourceType,sourceId:commande._id});
  const existante = await (session ? existanteQuery.session(session) : existanteQuery);
  if (existante) { if (!commande.livraison) { commande.livraison=existante._id; await commande.save(session ? {session} : undefined); } if (devisLivraisonId) await DevisLivraison.updateOne({_id:devisLivraisonId,statut:'reserve',...(transactionPaiement?{transactionPaiement}:{})},{ $set:{statut:'consomme'} },session?{session}:{}); return existante; }
  const tarif = Number(fraisLivraison)||0;
  const filtreDevis = {_id:devisLivraisonId,statut:'reserve',...(transactionPaiement?{transactionPaiement}:{})};
  const devisQuery = devisLivraisonId ? DevisLivraison.findOne(filtreDevis) : null;
  const devis = devisQuery ? await (session ? devisQuery.session(session) : devisQuery) : null;
  if (devisLivraisonId && !devis) throw new Error('Le devis lié à la livraison est introuvable ou n’est plus réservé.');
  let livreur = devis?.providerType === 'livreur' ? devis.providerId : null;
  let agence = devis?.providerType === 'agence' ? devis.providerId : null;
  if (livreur) { const query = Livreur.exists({utilisateur:livreur,statut:'active',disponibilite:'en_ligne',missionActive:null}); if (!(session ? await query.session(session) : await query)) livreur = null; }
  if (agence) { const query = AgenceLivraison.exists({_id:agence,statut:'active'}); if (!(session ? await query.session(session) : await query)) agence = null; }
  const statut = livreur || agence ? 'assignée' : 'en_attente';
  const demandeData = { sourceType, sourceId:commande._id, sourceModel:sourceType==='vente'?'Commande':'CommandeRestaurant', vendeur:commande.vendeur, client:commande.client, adresseRecuperation:devis?.origine||{}, adresseLivraison:commande.adresseLivraison||{}, tarif, tarifStatut:'confirme', tarifConfirmePar:commande.client, tarifConfirmeLe:new Date(), montantClient:Number(montantClient)||0, montantLivreur:Number(montantLivreur)||0, montantVendeur:Math.max(0,tarif-(Number(montantClient)||0)), paiementStatut:modePaiementCommande==='especes'?'a_la_livraison':'payé', paiementTransaction:transactionPaiement||null, modePaiementCommande, montantAEncaisser:Number(montantAEncaisser)||0, encaissementEspeces:{statut:modePaiementCommande==='especes'?'a_confirmer':'non_requis'}, priseEnChargePar:priseEnCharge||'client', livreur, agence, agenceStatut:agence?'proposee':null, origineAffectation:agence?'agence':livreur?'client':'client', typeLivraison:agence?'agence':'independante', statut, codeRecuperation:String(randomInt(100000,1000000)), codeLivraison:String(randomInt(100000,1000000)), historiqueStatuts:[{statut,par:commande.client,note:devis?(livreur||agence?'Demande créée après paiement et proposée au prestataire choisi.':'Le prestataire choisi est devenu indisponible ; le professionnel doit réaffecter la livraison au tarif déjà confirmé.'):'Demande créée automatiquement après confirmation du paiement.'}] };
  const demandesCreees = session ? await DemandeLivraison.create([demandeData], {session}) : [await DemandeLivraison.create(demandeData)];
  const demande = demandesCreees[0];
  commande.livraison=demande._id; await commande.save(session ? {session} : undefined);
  if (devis) { devis.statut='consomme'; await devis.save(session ? {session} : undefined); }
  if (notifier && livreur) await creerNotification(io,livreur,'nouvelle_mission_livraison','Nouvelle mission de livraison','Une nouvelle livraison issue d’une commande confirmée vous est proposée.','/pro/livraisons');
  if (notifier && agence) { const agenceDoc=await AgenceLivraison.findById(agence).select('proprietaire'); if (agenceDoc) await creerNotification(io,agenceDoc.proprietaire,'nouvelle_mission_livraison','Nouvelle mission de livraison','Une nouvelle livraison issue d’une commande confirmée est proposée à votre agence.','/pro/livraisons'); }
  return demande;
};

const libererStockDuPanier = async ({ donnees, type }) => {
  if (donnees?.articles && type === 'panier_boutique') return libererArticles(donnees.articles.map(a => ({ produitId:a.produitId, quantite:a.quantite })));
  if (donnees?.groupes && type === 'panier_multi') {
    const articles = donnees.groupes.filter(g => g.type === 'boutique').flatMap(g => g.articles.map(a => ({ produitId:a.produitId, quantite:a.quantite })));
    if (articles.length) return libererArticles(articles);
  }
};

const creerCommandesEspeces = async ({ donnees, type, io }) => {
  const Commande = require('../models/Commande');
  const CommandeRestaurant = require('../models/CommandeRestaurant');
  const session = await mongoose.startSession();
  const commandes = [];
  const demandes = [];
  const produitsVendus = [];
  try {
    await session.withTransaction(async () => {
      commandes.length = 0; demandes.length = 0; produitsVendus.length = 0;
      const creerUne = async (groupe, sourceType) => {
        const estBoutique = sourceType === 'vente';
        const montantTotal = calculerMontantAEncaisser({sousTotal:groupe.sousTotal,partClientLivraison:groupe.partClientLivraison});
        const donneesCommande = estBoutique ? {
          client:donnees.client, vendeur:groupe.vendeur, boutique:groupe.boutiqueId,
          articles:groupe.articles.map(a=>({produit:a.produitId,nom:a.nom,prixUnitaire:a.prixUnitaire,quantite:a.quantite,varianteChoisie:a.varianteChoisie||''})),
          montantTotal, sousTotal:groupe.sousTotal, fraisLivraison:groupe.fraisLivraison||0,
          priseEnChargeLivraison:groupe.priseEnChargeLivraison||'client', montantLivreur:groupe.montantLivreur||0,
          livraisonDemandee:true, adresseLivraison:groupe.adresseLivraison,
          modePaiementCommande:'especes', paiementStatut:'a_la_livraison', encaissementEspeces:{statut:'a_confirmer'}, statut:'confirmée'
        } : {
          client:donnees.client, vendeur:groupe.vendeur, restaurant:groupe.restaurantId,
          articles:groupe.articles, montantTotal, sousTotal:groupe.sousTotal,
          fraisLivraison:groupe.fraisLivraison||0, priseEnChargeLivraison:groupe.priseEnChargeLivraison||'client',
          montantLivreur:groupe.montantLivreur||0, modeService:'livraison', adresseLivraison:groupe.adresseLivraison,
          modePaiementCommande:'especes', paiementStatut:'a_la_livraison', encaissementEspeces:{statut:'a_confirmer'}, statut:'confirmée'
        };
        const Modele = estBoutique ? Commande : CommandeRestaurant;
        const [commande] = await Modele.create([donneesCommande], {session});
        commandes.push({doc:commande,sourceType});
        if(estBoutique) produitsVendus.push(...groupe.articles.map(a=>({produitId:a.produitId,quantite:a.quantite})));
        const demande = await creerDemandeLivraisonAutomatique({
          sourceType, commande, fraisLivraison:groupe.fraisLivraison, priseEnCharge:groupe.priseEnChargeLivraison,
          montantClient:groupe.partClientLivraison, montantLivreur:groupe.montantLivreur,
          devisLivraisonId:groupe.devisLivraisonId, modePaiementCommande:'especes', montantAEncaisser:montantTotal,
          notifier:false, io, session
        });
        if (!demande) throw new Error('La demande de livraison n’a pas pu être créée pour une commande en espèces.');
        demandes.push(demande);
      };

      if(type==='panier_boutique') await creerUne(donnees,'vente');
      else if(type==='panier_restaurant') await creerUne(donnees,'restauration');
      else if(type==='panier_multi') {
        for(const groupe of donnees.groupes) await creerUne(groupe,groupe.type==='boutique'?'vente':'restauration');
      } else throw new Error('Type de panier incompatible avec le paiement en espèces.');

      if(produitsVendus.length) await confirmerVenteArticles(produitsVendus,{session});
    });
  } finally {
    try { await session.endSession(); } catch (sessionError) { console.error('Fermeture de session commande espèces :', sessionError.message); }
  }

  // Les notifications sont volontairement hors transaction : une panne de
  // notification ne doit jamais annuler une commande déjà enregistrée.
  try {
    for (const demande of demandes) {
      if (demande.livreur) await creerNotification(io,demande.livreur,'nouvelle_mission_livraison','Nouvelle mission de livraison','Une commande avec paiement en espèces vous est proposée. Le montant devra être confirmé à la remise.','/pro/livraisons');
      if (demande.agence) { const agenceDoc=await AgenceLivraison.findById(demande.agence).select('proprietaire'); if (agenceDoc) await creerNotification(io,agenceDoc.proprietaire,'nouvelle_mission_livraison','Nouvelle mission de livraison','Une commande avec paiement en espèces est proposée à votre agence.','/pro/livraisons'); }
    }
    for (const item of commandes) await creerNotification(io,item.doc.vendeur,'nouvelle_commande_especes','Nouvelle commande — paiement à la livraison',`Une commande de ${Number(item.doc.montantTotal||0).toLocaleString('fr-FR')} FCFA attend sa remise et la confirmation du paiement en espèces.`,item.sourceType==='vente'?'/vente':'/restauration');
    await creerNotification(io,donnees.client,'commande_confirmee','Commande confirmée','Votre commande est enregistrée. Le paiement en espèces sera confirmé par le livreur au moment de la remise.','/profil');
  } catch(notificationError) { console.error('Notification commande espèces non bloquante:',notificationError.message); }

  return commandes.map(({doc,sourceType})=>({id:doc._id,reference:doc.reference,type:sourceType==='vente'?'boutique':'restaurant',statut:doc.statut,nomEspace:sourceType==='vente'?'Boutique':'Restaurant',livraisonId:demandes.find(x=>String(x.sourceId)===String(doc._id))?._id}));
};

// ─── Point d'entrée unique pour démarrer un paiement FedaPay, que ce soit
// pour une offre négociée dans le chat ou pour un panier boutique/restaurant
// classique. Le frontend ne fait jamais que demander un lien de paiement —
// il ne crée ni ne valide jamais la commande lui-même (règle transversale n°2). ───
// POST /api/paiements-commande/initier
const initierPaiement = async (req, res) => {
  try {
    const { contexte } = req.body;
    if (!contexte?.type) {
      return res.status(400).json({ message: 'Contexte de paiement manquant.' });
    }

    const payeur = req.user;
    let montant;
    let description;
    let contextePaiement;
    let donnees = null;

    if (contexte.type === 'offre') {
      let offre = await Offre.findById(contexte.id);
      if (!offre) return res.status(404).json({ message: 'Offre introuvable.' });
      if (offre.destinataire.toString() !== payeur._id.toString()) {
        return res.status(403).json({ message: 'Seul le destinataire de cette offre peut la payer.' });
      }
      const io = req.app.get('io');
      offre = await expirerSiNecessaire(offre, io);
      if (offre.statut !== 'proposée') {
        return res.status(409).json({ message: `Cette offre est ${offre.statut} et ne peut plus être payée.` });
      }
      montant = offre.montantTotal;
      description = `Loka — ${offre.contexte.titre}`;
      contextePaiement = { type: 'offre', id: offre._id };

    } else if (contexte.type === 'livraison') {
      const offreLivraison = await OffreLivraison.findById(contexte.id);
      if (!offreLivraison) return res.status(404).json({ message: 'Proposition de livraison introuvable.' });
      if (offreLivraison.statut !== 'acceptée' || offreLivraison.modePaiement !== 'loka') {
        return res.status(409).json({ message: 'Cette livraison n’est pas disponible pour un paiement Loka.' });
      }
      if (offreLivraison.expediteur.toString() !== payeur._id.toString()) {
        return res.status(403).json({ message: 'Seul le demandeur de la livraison peut effectuer le paiement.' });
      }
      if (!offreLivraison.demandeLivraisonCreee) return res.status(409).json({ message: 'Demande de livraison introuvable.' });
      const demande = await DemandeLivraison.findById(offreLivraison.demandeLivraisonCreee);
      if (!demande) return res.status(404).json({ message: 'Demande de livraison introuvable.' });
      montant = Number(offreLivraison.contrePropositionPrix ?? offreLivraison.prixPropose);
      description = 'Loka — livraison';
      contextePaiement = { type: 'livraison', id: offreLivraison._id };
      donnees = { offreLivraisonId: offreLivraison._id, demandeLivraisonId: demande._id };

    } else if (contexte.type === 'panier_boutique') {
      const { boutiqueId, articles, livraisonDemandee, adresseLivraison, devisLivraisonId, priseEnChargeLivraison='client', partClientLivraison=null } = contexte.panier || {};
      let fraisLivraison = 0;
      let devisLivraison = null;
      if (livraisonDemandee && !['client','vendeur'].includes(priseEnChargeLivraison)) return res.status(400).json({message:'Mode de prise en charge des frais invalide.'});
      if (!boutiqueId || !Array.isArray(articles) || articles.length === 0) {
        return res.status(400).json({ message: 'Panier invalide.' });
      }
      const boutique = await Boutique.findById(boutiqueId);
      if (!boutique) return res.status(404).json({ message: 'Boutique introuvable.' });
      if (boutique.proprietaire.toString() === payeur._id.toString()) {
        return res.status(400).json({ message: 'Vous ne pouvez pas commander dans votre propre boutique.' });
      }

      const articlesValides = [];
      let montantTotal = 0;
      for (const item of articles) {
        const produit = await Produit.findById(item.produitId);
        if (!produit || produit.boutique.toString() !== boutiqueId) {
          return res.status(400).json({ message: 'Produit invalide dans le panier.' });
        }
        const quantite = Math.max(1, parseInt(item.quantite) || 1);
        if (produit.quantiteDisponible < quantite) {
          return res.status(409).json({ message: `Stock insuffisant pour "${produit.nom}" (${produit.quantiteDisponible} disponible(s)).` });
        }
        if (livraisonDemandee && !produit.livraisonPossible) return res.status(400).json({message:`${produit.nom} ne peut pas être livré.`});
        articlesValides.push({ produitId: produit._id, nom: produit.nom, prixUnitaire: produit.prix, quantite, varianteChoisie: item.varianteChoisie || '', livraisonGratuite:!!produit.livraisonGratuite, paiementALaLivraisonPossible:!!produit.paiementALaLivraisonPossible });
        montantTotal += produit.prix * quantite;
      }

      let adresseFinale = {};
      if (livraisonDemandee) {
        devisLivraison = await verifierDevisLivraison({devisId:devisLivraisonId,clientId:payeur._id,sourceType:'vente',sourceId:boutiqueId,adresseLivraison});
        fraisLivraison = Number(devisLivraison.montant);
        if (!Number.isFinite(fraisLivraison) || fraisLivraison <= 0) return res.status(400).json({message:'Le devis serveur ne contient pas un tarif valide.'});
        if (!['client','vendeur'].includes(priseEnChargeLivraison)) return res.status(400).json({message:'Mode de prise en charge des frais invalide.'});
        const description2 = (adresseLivraison?.details || '').trim();
        if (!description2 || !(adresseLivraison?.ville||'').trim()) return res.status(400).json({ message: 'La ville et les indications détaillées du lieu de livraison sont obligatoires.' });
        adresseFinale = {
          ville: (adresseLivraison?.ville || '').trim(),
          quartier: (adresseLivraison?.quartier || '').trim(),
          details: description2,
          latitude: typeof adresseLivraison?.latitude === 'number' ? adresseLivraison.latitude : null,
          longitude: typeof adresseLivraison?.longitude === 'number' ? adresseLivraison.longitude : null,
          mapUrl: (adresseLivraison?.mapUrl || '').trim(),
          formattedAddress: (adresseLivraison?.formattedAddress || '').trim()
        };
      }

      // ─── Réservation atomique (Disponible → Réservé) AVANT de générer le
      // lien de paiement, exactement comme pour une offre de chat. ───
      const reservation = await reserverArticles(articlesValides.map((a) => ({ produitId: a.produitId, quantite: a.quantite })));
      if (!reservation.ok) {
        return res.status(409).json({ message: 'Stock insuffisant — une autre transaction vient de réserver ce produit.' });
      }

      const priseEnChargeEffective = livraisonPriseEnCharge({livraisonDemandee,articles:articlesValides});
      const fraisClient = livraisonDemandee ? calculerPartLivraisonClient({fraisLivraison,priseEnCharge:priseEnChargeEffective}) : 0;
      const chargeVendeurLivraison = livraisonDemandee ? Math.max(0, fraisLivraison-fraisClient) : 0;
      if (chargeVendeurLivraison > montantTotal) return res.status(400).json({message:'La part des frais de livraison à la charge du vendeur dépasse le sous-total de la commande.'});
      const montantVendeur = Math.max(0, montantTotal - chargeVendeurLivraison);
      montant = montantTotal + fraisClient;
      description = `Loka — ${boutique.nom}`;
      contextePaiement = { type: 'panier_boutique', id: null };
      donnees = { boutiqueId, client: payeur._id, vendeur: boutique.proprietaire, articles: articlesValides, sousTotal:montantTotal, fraisLivraison:Number(fraisLivraison)||0, devisLivraisonId:devisLivraison?._id||null, priseEnChargeLivraison:priseEnChargeEffective, partClientLivraison:fraisClient, montantVendeur, montantLivreur:Number(fraisLivraison)||0, livraisonDemandee: !!livraisonDemandee, adresseLivraison: adresseFinale };

    } else if (contexte.type === 'panier_restaurant') {
      const { restaurantId, articles, modeService, adresseLivraison, devisLivraisonId, priseEnChargeLivraison='client', partClientLivraison=null } = contexte.panier || {};
      let fraisLivraison = 0;
      let devisLivraison = null;
      if (modeService === 'livraison' && !['client','vendeur'].includes(priseEnChargeLivraison)) return res.status(400).json({message:'Mode de prise en charge des frais invalide.'});
      if (!restaurantId || !Array.isArray(articles) || articles.length === 0) {
        return res.status(400).json({ message: 'Panier invalide.' });
      }
      const restaurant = await Restaurant.findById(restaurantId);
      if (!restaurant) return res.status(404).json({ message: 'Restaurant introuvable.' });
      if (restaurant.proprietaire.toString() === payeur._id.toString()) {
        return res.status(400).json({ message: 'Vous ne pouvez pas commander dans votre propre restaurant.' });
      }

      const articlesValides = [];
      let montantTotal = 0;
      for (const item of articles) {
        const plat = await Plat.findById(item.platId);
        if (!plat || plat.restaurant.toString() !== restaurantId || !plat.disponible) {
          return res.status(400).json({ message: 'Plat invalide ou indisponible.' });
        }
        const quantite = Math.max(1, parseInt(item.quantite) || 1);
        if (modeService==='livraison' && !plat.livraisonPossible) return res.status(400).json({message:`${plat.nom} ne peut pas être livré.`});
            articlesValides.push({ plat: plat._id, nom: plat.nom, prixUnitaire: plat.prix, quantite, livraisonGratuite:!!plat.livraisonGratuite, paiementALaLivraisonPossible:!!plat.paiementALaLivraisonPossible });
        montantTotal += plat.prix * quantite;
      }

      let adresseFinale = {};
      if (modeService === 'livraison') {
        devisLivraison = await verifierDevisLivraison({devisId:devisLivraisonId,clientId:payeur._id,sourceType:'restauration',sourceId:restaurantId,adresseLivraison});
        fraisLivraison = Number(devisLivraison.montant);
        if (!Number.isFinite(fraisLivraison) || fraisLivraison <= 0) return res.status(400).json({message:'Le devis serveur ne contient pas un tarif valide.'});
        if (!['client','vendeur'].includes(priseEnChargeLivraison)) return res.status(400).json({message:'Mode de prise en charge des frais invalide.'});
        const description2 = (adresseLivraison?.details || '').trim();
        if (!description2 || !(adresseLivraison?.ville||'').trim()) return res.status(400).json({ message: 'La ville et les indications détaillées du lieu de livraison sont obligatoires.' });
        adresseFinale = { ...adresseLivraison, details: description2 };
      }

      const priseEnChargeEffective = livraisonPriseEnCharge({livraisonDemandee:modeService==='livraison',articles:articlesValides});
      const fraisClient = modeService === 'livraison' ? calculerPartLivraisonClient({fraisLivraison,priseEnCharge:priseEnChargeEffective}) : 0;
      const chargeVendeurLivraison = modeService==='livraison' ? Math.max(0,fraisLivraison-fraisClient) : 0;
      if (chargeVendeurLivraison > montantTotal) return res.status(400).json({message:'La part des frais de livraison à la charge du restaurant dépasse le sous-total de la commande.'});
      const montantVendeur = Math.max(0, montantTotal-chargeVendeurLivraison);
      montant = montantTotal + fraisClient;
      description = `Loka — ${restaurant.nom}`;
      contextePaiement = { type: 'panier_restaurant', id: null };
      donnees = { restaurantId, client: payeur._id, vendeur: restaurant.proprietaire, articles: articlesValides, sousTotal:montantTotal, fraisLivraison:Number(fraisLivraison)||0, devisLivraisonId:devisLivraison?._id||null, priseEnChargeLivraison:priseEnChargeEffective, partClientLivraison:fraisClient, montantVendeur, montantLivreur:Number(fraisLivraison)||0, modeService: modeService || 'a_emporter', adresseLivraison: adresseFinale };

    } else if (contexte.type === 'panier_multi') {
      // ─── Panier multi-boutiques (section 6.3) : plusieurs groupes
      // (boutique ou restaurant), un seul paiement, découpé en
      // sous-commandes à la confirmation (traiterPaiementApprouve). ───
      const groupes = contexte.panier?.groupes;
      if (!Array.isArray(groupes) || groupes.length === 0) {
        return res.status(400).json({ message: 'Panier invalide.' });
      }

      const groupesValides = [];
      let montantTotalGeneral = 0;
      const tousArticlesProduit = [];

      for (const groupe of groupes) {
        if (groupe.type === 'boutique') {
          const { boutiqueId, articles, livraisonDemandee, adresseLivraison, devisLivraisonId, priseEnChargeLivraison='client', partClientLivraison=null } = groupe;
          let fraisLivraison = 0;
          let devisLivraison = null;
          if (livraisonDemandee && !['client','vendeur'].includes(priseEnChargeLivraison)) return res.status(400).json({message:'Mode de prise en charge des frais invalide.'});
          if (!boutiqueId || !Array.isArray(articles) || articles.length === 0) {
            return res.status(400).json({ message: 'Panier invalide.' });
          }
          const boutique = await Boutique.findById(boutiqueId);
          if (!boutique) return res.status(404).json({ message: 'Boutique introuvable.' });
          if (boutique.proprietaire.toString() === payeur._id.toString()) {
            return res.status(400).json({ message: 'Vous ne pouvez pas commander dans votre propre boutique.' });
          }

          const articlesValides = [];
          let montantGroupe = 0;
          for (const item of articles) {
            const produit = await Produit.findById(item.produitId);
            if (!produit || produit.boutique.toString() !== boutiqueId) {
              return res.status(400).json({ message: 'Produit invalide dans le panier.' });
            }
            const quantite = Math.max(1, parseInt(item.quantite) || 1);
            if (produit.quantiteDisponible < quantite) {
              return res.status(409).json({ message: `Stock insuffisant pour "${produit.nom}" (${produit.quantiteDisponible} disponible(s)).` });
            }
            if (livraisonDemandee && !produit.livraisonPossible) return res.status(400).json({message:`${produit.nom} ne peut pas être livré.`});
        articlesValides.push({ produitId: produit._id, nom: produit.nom, prixUnitaire: produit.prix, quantite, varianteChoisie: item.varianteChoisie || '', livraisonGratuite:!!produit.livraisonGratuite, paiementALaLivraisonPossible:!!produit.paiementALaLivraisonPossible });
            montantGroupe += produit.prix * quantite;
            tousArticlesProduit.push({ produitId: produit._id, quantite });
          }

          let adresseFinale = {};
          if (livraisonDemandee) {
            devisLivraison = await verifierDevisLivraison({devisId:devisLivraisonId,clientId:payeur._id,sourceType:'vente',sourceId:boutiqueId,adresseLivraison});
            fraisLivraison = Number(devisLivraison.montant);
            if (!Number.isFinite(fraisLivraison) || fraisLivraison <= 0) return res.status(400).json({message:`Le devis serveur de ${boutique.nom} est invalide.`});
            if (!['client','vendeur'].includes(priseEnChargeLivraison)) return res.status(400).json({message:'Mode de prise en charge des frais invalide.'});
            const description2 = (adresseLivraison?.details || '').trim();
            if (!description2 || !(adresseLivraison?.ville||'').trim()) return res.status(400).json({ message: `La ville et les indications détaillées sont obligatoires pour ${boutique.nom}.` });
            adresseFinale = {
              ville: (adresseLivraison?.ville || '').trim(),
              quartier: (adresseLivraison?.quartier || '').trim(),
              details: description2,
              latitude: typeof adresseLivraison?.latitude === 'number' ? adresseLivraison.latitude : null,
              longitude: typeof adresseLivraison?.longitude === 'number' ? adresseLivraison.longitude : null,
              mapUrl: (adresseLivraison?.mapUrl || '').trim(),
              formattedAddress: (adresseLivraison?.formattedAddress || '').trim()
            };
          }

          const priseEnChargeEffective = livraisonPriseEnCharge({livraisonDemandee,articles:articlesValides});
          const fraisClient = livraisonDemandee ? calculerPartLivraisonClient({fraisLivraison,priseEnCharge:priseEnChargeEffective}) : 0;
          const chargeVendeurLivraison = livraisonDemandee ? Math.max(0,fraisLivraison-fraisClient) : 0;
          if (chargeVendeurLivraison > montantGroupe) return res.status(400).json({message:`La part des frais à la charge de ${boutique.nom} dépasse le sous-total.`});
          const montantVendeur = Math.max(0,montantGroupe-chargeVendeurLivraison);
          groupesValides.push({ type:'boutique', boutiqueId, vendeur:boutique.proprietaire, articles:articlesValides, sousTotal:montantGroupe, fraisLivraison:Number(fraisLivraison)||0, devisLivraisonId:devisLivraison?._id||null, priseEnChargeLivraison:priseEnChargeEffective, partClientLivraison:fraisClient, montantVendeur, montantLivreur:Number(fraisLivraison)||0, montant:montantGroupe+fraisClient, livraisonDemandee:!!livraisonDemandee, adresseLivraison:adresseFinale });
          montantTotalGeneral += montantGroupe + fraisClient;

        } else if (groupe.type === 'restaurant') {
          const { restaurantId, articles, modeService, adresseLivraison, devisLivraisonId, priseEnChargeLivraison='client', partClientLivraison=null } = groupe;
          let fraisLivraison = 0;
          let devisLivraison = null;
          if (modeService === 'livraison' && !['client','vendeur'].includes(priseEnChargeLivraison)) return res.status(400).json({message:'Mode de prise en charge des frais invalide.'});
          if (!restaurantId || !Array.isArray(articles) || articles.length === 0) {
            return res.status(400).json({ message: 'Panier invalide.' });
          }
          const restaurant = await Restaurant.findById(restaurantId);
          if (!restaurant) return res.status(404).json({ message: 'Restaurant introuvable.' });
          if (restaurant.proprietaire.toString() === payeur._id.toString()) {
            return res.status(400).json({ message: 'Vous ne pouvez pas commander dans votre propre restaurant.' });
          }

          const articlesValides = [];
          let montantGroupe = 0;
          for (const item of articles) {
            const plat = await Plat.findById(item.platId);
            if (!plat || plat.restaurant.toString() !== restaurantId || !plat.disponible) {
              return res.status(400).json({ message: 'Plat invalide ou indisponible.' });
            }
            const quantite = Math.max(1, parseInt(item.quantite) || 1);
            if (modeService==='livraison' && !plat.livraisonPossible) return res.status(400).json({message:`${plat.nom} ne peut pas être livré.`});
            articlesValides.push({ plat: plat._id, nom: plat.nom, prixUnitaire: plat.prix, quantite, livraisonGratuite:!!plat.livraisonGratuite, paiementALaLivraisonPossible:!!plat.paiementALaLivraisonPossible });
            montantGroupe += plat.prix * quantite;
          }

          let adresseFinale = {};
          if (modeService === 'livraison') {
            devisLivraison = await verifierDevisLivraison({devisId:devisLivraisonId,clientId:payeur._id,sourceType:'restauration',sourceId:restaurantId,adresseLivraison});
            fraisLivraison = Number(devisLivraison.montant);
            if (!Number.isFinite(fraisLivraison) || fraisLivraison <= 0) return res.status(400).json({message:`Le devis serveur de ${restaurant.nom} est invalide.`});
            if (!['client','vendeur'].includes(priseEnChargeLivraison)) return res.status(400).json({message:'Mode de prise en charge des frais invalide.'});
            const description2 = (adresseLivraison?.details || '').trim();
            if (!description2 || !(adresseLivraison?.ville||'').trim()) return res.status(400).json({ message: `La ville et les indications détaillées sont obligatoires pour ${restaurant.nom}.` });
            adresseFinale = { ...adresseLivraison, details: description2 };
          }

          const priseEnChargeEffective = livraisonPriseEnCharge({livraisonDemandee:modeService==='livraison',articles:articlesValides});
          const fraisClient = modeService==='livraison' ? calculerPartLivraisonClient({fraisLivraison,priseEnCharge:priseEnChargeEffective}) : 0;
          const chargeVendeurLivraison = livraisonDemandee ? Math.max(0,fraisLivraison-fraisClient) : 0;
          if (chargeVendeurLivraison > montantGroupe) return res.status(400).json({message:`La part des frais à la charge de ${boutique.nom} dépasse le sous-total.`});
          const montantVendeur = Math.max(0,montantGroupe-chargeVendeurLivraison);
          groupesValides.push({ type:'restaurant', restaurantId, vendeur:restaurant.proprietaire, articles:articlesValides, sousTotal:montantGroupe, fraisLivraison:Number(fraisLivraison)||0, devisLivraisonId:devisLivraison?._id||null, priseEnChargeLivraison:priseEnChargeEffective, partClientLivraison:fraisClient, montantVendeur, montantLivreur:Number(fraisLivraison)||0, montant:montantGroupe+fraisClient, modeService:modeService||'a_emporter', adresseLivraison:adresseFinale });
          montantTotalGeneral += montantGroupe + fraisClient;

        } else {
          return res.status(400).json({ message: 'Groupe de panier invalide.' });
        }
      }

      // ─── Réservation atomique de TOUS les articles produit, tous groupes
      // boutique confondus, avant de générer le lien de paiement — exactement
      // comme pour un panier mono-boutique. ───
      if (tousArticlesProduit.length > 0) {
        const reservation = await reserverArticles(tousArticlesProduit);
        if (!reservation.ok) {
          return res.status(409).json({ message: 'Stock insuffisant — une autre transaction vient de réserver un de ces produits.' });
        }
      }

      montant = montantTotalGeneral;
      description = `Loka — panier (${groupesValides.length} boutique(s)/restaurant(s))`;
      contextePaiement = { type: 'panier_multi', id: null };
      donnees = { client: payeur._id, groupes: groupesValides };

    } else {
      return res.status(400).json({ message: 'Type de contexte de paiement invalide.' });
    }

    let devisReserves = [];
    try { devisReserves = await reserverDevis({donnees,type:contextePaiement.type,clientId:payeur._id}); }
    catch (devisError) { await libererStockDuPanier({donnees,type:contextePaiement.type}); throw devisError; }
    if (contexte.modePaiementCommande !== undefined && !['loka','especes'].includes(contexte.modePaiementCommande)) {
      if (devisReserves.length) await DevisLivraison.updateMany({_id:{$in:devisReserves},statut:'reserve'},{$set:{statut:'actif'}});
      await libererStockDuPanier({donnees,type:contextePaiement.type});
      return res.status(400).json({message:'Mode de paiement de commande invalide.'});
    }
    const modePaiementCommande = contexte.modePaiementCommande === 'especes' ? 'especes' : 'loka';
    if (modePaiementCommande === 'especes') {
      const groupes = contextePaiement.type === 'panier_multi' ? (donnees.groupes||[]) : [donnees];
      if (!groupes.length || groupes.some(g => !(g.livraisonDemandee || g.modeService === 'livraison'))) {
        if (devisReserves.length) await DevisLivraison.updateMany({_id:{$in:devisReserves},statut:'reserve'},{$set:{statut:'actif'}});
        await libererStockDuPanier({donnees,type:contextePaiement.type});
        return res.status(400).json({message:'Le paiement en espèces est disponible uniquement pour une commande livrée.'});
      }
      const articles = groupes.flatMap(g=>g.articles||[]);
      if (!groupes.every(g=>paiementEspecesAutorise({livraisonDemandee:!!(g.livraisonDemandee||g.modeService==='livraison'),articles:g.articles||[]}))) {
        if (devisReserves.length) await DevisLivraison.updateMany({_id:{$in:devisReserves},statut:'reserve'},{$set:{statut:'actif'}});
        await libererStockDuPanier({donnees,type:contextePaiement.type});
        return res.status(400).json({message:'Au moins un article ne permet pas le paiement en espèces à la livraison. Choisissez le paiement sur Loka.'});
      }
      try {
        const io = req.app.get('io');
        const commandes = await creerCommandesEspeces({donnees,type:contextePaiement.type,io});
        return res.status(201).json({modePaiement:'especes',commandes,message:'Commande confirmée. Le livreur confirmera le paiement en espèces au moment de la remise.'});
      } catch (cashError) {
        if (devisReserves.length) await DevisLivraison.updateMany({_id:{$in:devisReserves},statut:{$in:['reserve','consomme']}},{$set:{statut:'actif'},$unset:{transactionPaiement:1}});
        await libererStockDuPanier({donnees,type:contextePaiement.type});
        throw cashError;
      }
    }
    let transaction;
    try {
      transaction = await TransactionPaiement.create({ initiateur: payeur._id, contexte: contextePaiement, donnees, montant, devise: 'XOF' });
      if (devisReserves.length) await DevisLivraison.updateMany({ _id: { $in: devisReserves }, statut: 'reserve' }, { $set: { transactionPaiement: transaction._id } });
    } catch (creationError) {
      if (devisReserves.length) await DevisLivraison.updateMany({ _id: { $in: devisReserves }, statut: 'reserve', transactionPaiement: null }, { $set: { statut: 'actif' } });
      await libererStockDuPanier({donnees,type:contextePaiement.type});
      throw creationError;
    }

    let checkout;
    try {
      checkout = await creerCheckoutFedaPay({ montant, description, client: clientFedaPay(payeur) });
    } catch (erreurFedaPay) {
      // ─── Échec à l'initiation : on libère immédiatement toute réservation
      // faite pour ce panier, on ne laisse jamais du stock bloqué "pour rien". ───
      await libererStockDuPanier({donnees,type:contextePaiement.type});
      transaction.statut = 'échoué';
      await transaction.save();
      if (devisReserves.length) await DevisLivraison.updateMany({ _id: { $in: devisReserves }, transactionPaiement: transaction._id, statut: 'reserve' }, { $set: { statut: 'echec' } });
      console.error(erreurFedaPay);
      return res.status(502).json({ message: "Impossible de contacter le service de paiement pour le moment. Réessayez dans un instant." });
    }

    transaction.referenceFedaPay = checkout.referenceFedaPay;
    transaction.lienPaiement = checkout.lienPaiement;
    transaction.expireA = new Date(Date.now() + 15 * 60 * 1000);
    await transaction.save();

    if (contexte.type === 'offre') {
      await Offre.findByIdAndUpdate(contexte.id, { transactionPaiement: transaction._id });
    }

    res.status(201).json({ lienPaiement: transaction.lienPaiement, transactionId: transaction._id });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Erreur serveur.' });
  }
};

// ─── État d'un paiement pour son initiateur uniquement. Le frontend peut
// interroger cet état pour refléter le webhook réel, mais cette route ne
// transforme jamais elle-même un paiement en commande : le webhook reste la
// source de vérité. ───
const getPaymentStatus = async (req, res) => {
  try {
    const transaction = await TransactionPaiement.findById(req.params.id);
    if (!transaction) return res.status(404).json({ message: 'Transaction introuvable.' });
    if (transaction.initiateur.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Accès refusé.' });
    }

    const [Commandes, CommandesRestaurant] = [require('../models/Commande'), require('../models/CommandeRestaurant')];
    const [boutiques, restaurants] = await Promise.all([
      Commandes.find({ client: req.user._id, transactionPaiement: transaction._id }).populate('boutique', 'nom'),
      CommandesRestaurant.find({ client: req.user._id, transactionPaiement: transaction._id }).populate('restaurant', 'nom')
    ]);

    res.json({
      transaction: {
        id: transaction._id,
        montant: transaction.montant,
        devise: transaction.devise,
        statut: transaction.statut,
        contexte: transaction.contexte,
        createdAt: transaction.createdAt
      },
      commandes: [
        ...boutiques.map((commande) => ({ id: commande._id, reference: commande.reference || String(commande._id), type: 'boutique', statut: commande.statut, nomEspace: commande.boutique?.nom || 'Boutique' })),
        ...restaurants.map((commande) => ({ id: commande._id, reference: commande.reference || String(commande._id), type: 'restaurant', statut: commande.statut, nomEspace: commande.restaurant?.nom || 'Restaurant' }))
      ]
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Impossible de charger l’état du paiement.' });
  }
};

// ─── Crédite le ledger pour le(s) bénéficiaire(s) d'une transaction
// approuvée. Pas de commission Loka sur les ventes (section 8.7) :
// montantNet = montantBrut pour l'instant (les frais FedaPay réels, non
// exposés par l'API de paiement simple, restent à 0 tant que le rapprochement
// comptable n'est pas branché — voir 11.2, à affiner avec les relevés FedaPay). ───
const crediterLedger = async (transaction, beneficiaireId, montant, commandeModele, commandeId) => {
  const deja = await Ledger.findOne({ transactionPaiement: transaction._id, beneficiaire: beneficiaireId, 'commande.id': commandeId, type:'vente', idempotencyKey:`vente_${commandeModele}_${commandeId}_${beneficiaireId}` });
  if (deja) return deja;
  return creerEntree({ transactionPaiement: transaction._id, commande: { modele: commandeModele, id: commandeId }, beneficiaire: beneficiaireId, montantBrut: montant, fraisPaiement: transaction.fraisPaiement || 0, montantNet: Math.max(0, montant - (transaction.fraisPaiement || 0)), type:'vente', idempotencyKey:`vente_${commandeModele}_${commandeId}_${beneficiaireId}` });
};

// ─── Traite un paiement approuvé : concrétise la vente selon le contexte
// (offre de chat ou panier classique), crédite le ledger, notifie. Séparé du
// handler HTTP pour être appelé de façon identique par le webhook réel et,
// en secours, par une vérification manuelle de statut. ───
const traiterPaiementApprouve = async (transaction, io) => {
  if (transaction.statut === 'approuvé' && transaction.traitementMetier === 'termine') return;
  const maintenant = new Date();
  const ancien = new Date(Date.now() - 10 * 60 * 1000);
  const verrou = await TransactionPaiement.findOneAndUpdate(
    { _id: transaction._id, $or: [
      { traitementMetier: 'en_attente' },
      { traitementMetier: 'echec' },
      { traitementMetier: 'en_cours', traitementPrisLe: { $lt: ancien } }
    ] },
    { $set: { traitementMetier: 'en_cours', traitementPrisLe: maintenant } },
    { new: true }
  );
  if (!verrou) return;
  // Ne marquer approuvé qu'après la concrétisation métier. Si le processus
  // échoue, le webhook suivant pourra reprendre le traitement.


  if (transaction.contexte.type === 'offre') {
    const offre = await Offre.findById(transaction.contexte.id);
    if (!offre || offre.statut === 'payée') return;
    if (offre.contexte.type === 'produit') {
      await confirmerVenteArticles(offre.articles.map((a) => ({ produitId: a.produit, quantite: a.quantite })));
    }
    const { commande, modele } = await finaliserOffrePayee(offre);
    await crediterLedger(transaction, commande.vendeur, transaction.montant, modele, commande._id);

    if (io) io.to(`conversation:${offre.conversation}`).emit('offre:maj', offre);
    await creerNotification(io, commande.vendeur, 'nouvelle_commande', 'Nouvelle commande payée', `Commande de ${transaction.montant.toLocaleString('fr-FR')} XOF confirmée et payée via le chat.`, offre.contexte.type === 'annonce' ? '/annonces/mes-annonces' : (offre.contexte.type === 'plat' ? '/restauration' : '/vente'));
    await creerNotification(io, offre.destinataire, 'paiement_confirme', 'Paiement confirmé', `Votre paiement de ${transaction.montant.toLocaleString('fr-FR')} XOF a été confirmé.`, `/messages/${offre.conversation}`);

  } else if (transaction.contexte.type === 'livraison') {
    const demande = await DemandeLivraison.findById(transaction.donnees?.demandeLivraisonId);
    const offreLivraison = await OffreLivraison.findById(transaction.donnees?.offreLivraisonId);
    if (!demande || !offreLivraison) throw new Error('Livraison ou proposition introuvable pour ce paiement.');
    if (demande.paiementTransaction && demande.paiementTransaction.toString() !== transaction._id.toString()) {
      throw new Error('Cette livraison est déjà liée à un autre paiement.');
    }
    demande.paiementTransaction = transaction._id;
    demande.paiementStatut = 'payé';
    await demande.save();
    await creerNotification(io, demande.livreur || demande.client, 'paiement_livraison', 'Paiement de livraison confirmé', 'Le paiement de la course est confirmé.', '/livraison');
    await creerNotification(io, demande.client, 'paiement_confirme', 'Paiement confirmé', `Votre livraison de ${transaction.montant.toLocaleString('fr-FR')} XOF est payée.`, '/profil');
  } else if (transaction.contexte.type === 'panier_boutique') {
    const Commande = require('../models/Commande');
    const d = transaction.donnees;
    await confirmerVenteArticles(d.articles.map((a) => ({ produitId: a.produitId, quantite: a.quantite })));
    const commande = await Commande.create({
      client: d.client,
      vendeur: d.vendeur,
      boutique: d.boutiqueId,
      articles: d.articles.map((a) => ({ produit: a.produitId, nom: a.nom, prixUnitaire: a.prixUnitaire, quantite: a.quantite, varianteChoisie: a.varianteChoisie })),
      montantTotal: transaction.montant,
      sousTotal:d.sousTotal ?? transaction.montant, fraisLivraison:d.fraisLivraison||0, priseEnChargeLivraison:d.priseEnChargeLivraison||'client', montantLivreur:d.montantLivreur||0,
      livraisonDemandee: d.livraisonDemandee,
      adresseLivraison: d.adresseLivraison,
      transactionPaiement: transaction._id, modePaiementCommande:'loka', paiementStatut:'payé', paiementConfirmeLe:new Date(),
      statut: 'confirmée'
    });
    await creerDemandeLivraisonAutomatique({sourceType:'vente',commande,fraisLivraison:d.fraisLivraison,priseEnCharge:d.priseEnChargeLivraison,montantClient:d.partClientLivraison,montantLivreur:d.montantLivreur,transactionPaiement:transaction._id,devisLivraisonId:d.devisLivraisonId,io});
    await crediterLedger(transaction, d.vendeur, d.montantVendeur ?? d.sousTotal ?? transaction.montant, 'Commande', commande._id);
    await creerNotification(io, d.vendeur, 'nouvelle_commande', 'Nouvelle commande', `Commande de ${transaction.montant.toLocaleString('fr-FR')} XOF payée sur votre boutique.`, '/vente');
    await creerNotification(io, d.client, 'paiement_confirme', 'Paiement confirmé', `Votre commande de ${transaction.montant.toLocaleString('fr-FR')} XOF est confirmée.`, '/profil');

  } else if (transaction.contexte.type === 'panier_restaurant') {
    const CommandeRestaurant = require('../models/CommandeRestaurant');
    const d = transaction.donnees;
    const commande = await CommandeRestaurant.create({
      client: d.client,
      vendeur: d.vendeur,
      restaurant: d.restaurantId,
      articles: d.articles,
      montantTotal: transaction.montant,
      sousTotal:d.sousTotal ?? transaction.montant, fraisLivraison:d.fraisLivraison||0, priseEnChargeLivraison:d.priseEnChargeLivraison||'client', montantLivreur:d.montantLivreur||0,
      modeService: d.modeService,
      adresseLivraison: d.adresseLivraison,
      transactionPaiement: transaction._id, modePaiementCommande:'loka', paiementStatut:'payé', paiementConfirmeLe:new Date(),
      statut: 'confirmée'
    });
    await creerDemandeLivraisonAutomatique({sourceType:'restauration',commande,fraisLivraison:d.fraisLivraison,priseEnCharge:d.priseEnChargeLivraison,montantClient:d.partClientLivraison,montantLivreur:d.montantLivreur,transactionPaiement:transaction._id,devisLivraisonId:d.devisLivraisonId,io});
    await crediterLedger(transaction, d.vendeur, d.montantVendeur ?? d.sousTotal ?? transaction.montant, 'CommandeRestaurant', commande._id);
    await creerNotification(io, d.vendeur, 'nouvelle_commande', 'Nouvelle commande', `Commande de ${transaction.montant.toLocaleString('fr-FR')} XOF payée sur votre restaurant.`, '/restauration');
    await creerNotification(io, d.client, 'paiement_confirme', 'Paiement confirmé', `Votre commande de ${transaction.montant.toLocaleString('fr-FR')} XOF est confirmée.`, '/profil');

  } else if (transaction.contexte.type === 'reservation_restaurant') {
    const ReservationRestaurant = require('../models/ReservationRestaurant');
    const TableRestaurant = require('../models/TableRestaurant');
    const reservation = await ReservationRestaurant.findById(transaction.contexte.id);
    if (!reservation) throw new Error('Réservation restaurant introuvable pour ce paiement.');
    if (reservation.transactionPaiement && reservation.transactionPaiement.toString() !== transaction._id.toString()) throw new Error('Réservation déjà liée à un autre paiement.');
    reservation.transactionPaiement = transaction._id;
    reservation.paiementStatut = 'approuve';
    reservation.statut = 'confirmee';
    reservation.expirePaiementA = null;
    reservation.ticketGenereLe = new Date();
    await reservation.save();
    if (reservation.table) await TableRestaurant.findByIdAndUpdate(reservation.table, { statut:'reservee' });
    const restaurant = await require('../models/Restaurant').findById(reservation.restaurant).select('proprietaire');
    if (!restaurant) throw new Error('Restaurant introuvable pour cette réservation.');
    await crediterLedger(transaction, restaurant.proprietaire, transaction.montant, 'ReservationRestaurant', reservation._id);
    await creerNotification(io, reservation.client, 'reservation_confirmee', 'Réservation restaurant confirmée', `Votre réservation ${reservation.reference} est confirmée.`, '/profil');
  } else if (transaction.contexte.type === 'reservation') {
    const Reservation = require('../models/Reservation');
    const reservation = await Reservation.findById(transaction.contexte.id);
    if (!reservation) throw new Error('Réservation introuvable pour ce paiement.');
    if (reservation.transactionPaiement && reservation.transactionPaiement.toString() !== transaction._id.toString()) throw new Error('Réservation déjà liée à un autre paiement.');
    if (reservation.statut !== 'en_attente_paiement') {
      // Idempotence : le webhook peut être reçu plusieurs fois. Une réservation
      // déjà confirmée ne doit pas recréditer le ledger ni refaire les notifications.
      if (reservation.paiementStatut === 'approuve' && ['confirmee', 'arrivee', 'en_sejour', 'terminee'].includes(reservation.statut)) {
        return;
      }
      throw new Error(`Réservation dans un état incompatible avec la confirmation du paiement : ${reservation.statut}.`);
    }

    reservation.transactionPaiement = transaction._id;
    reservation.paiementStatut = 'approuve';
    reservation.statut = 'confirmee';
    reservation.expirePaiementA = null;
    await reservation.save();
    await crediterLedger(transaction, reservation.hotelier, transaction.montant, 'Reservation', reservation._id);
    await creerNotification(io, reservation.hotelier, 'reservation_payee', 'Réservation payée', `Réservation de ${transaction.montant.toLocaleString('fr-FR')} XOF confirmée.`, '/hotel');
    await creerNotification(io, reservation.client, 'paiement_confirme', 'Réservation confirmée', 'Votre réservation est confirmée après paiement.', '/profil');
  } else if (transaction.contexte.type === 'panier_multi') {
    // ─── Panier multi-boutiques (section 6.3) : un seul paiement, découpé
    // ici en une sous-commande par bénéficiaire — exactement l'effet demandé
    // par le document ("le backend découpe ensuite en sous-commandes par
    // bénéficiaire"). Chaque sous-commande crédite son propre vendeur dans
    // le ledger, pour le montant de son seul groupe. ───
    const Commande = require('../models/Commande');
    const CommandeRestaurant = require('../models/CommandeRestaurant');
    const d = transaction.donnees;
    for (const groupe of d.groupes) {
      if (groupe.type === 'boutique') {
        await confirmerVenteArticles(groupe.articles.map((a) => ({ produitId: a.produitId, quantite: a.quantite })));
        const commande = await Commande.create({
          client: d.client,
          vendeur: groupe.vendeur,
          boutique: groupe.boutiqueId,
          articles: groupe.articles.map((a) => ({ produit: a.produitId, nom: a.nom, prixUnitaire: a.prixUnitaire, quantite: a.quantite, varianteChoisie: a.varianteChoisie })),
          montantTotal: groupe.montant, sousTotal:groupe.sousTotal ?? groupe.montant, fraisLivraison:groupe.fraisLivraison||0, priseEnChargeLivraison:groupe.priseEnChargeLivraison||'client', montantLivreur:groupe.montantLivreur||0,
          livraisonDemandee: groupe.livraisonDemandee,
          adresseLivraison: groupe.adresseLivraison,
          transactionPaiement: transaction._id, modePaiementCommande:'loka', paiementStatut:'payé', paiementConfirmeLe:new Date(),
          statut: 'confirmée'
        });
        await creerDemandeLivraisonAutomatique({sourceType:'vente',commande,fraisLivraison:groupe.fraisLivraison,priseEnCharge:groupe.priseEnChargeLivraison,montantClient:groupe.partClientLivraison,montantLivreur:groupe.montantLivreur,transactionPaiement:transaction._id,devisLivraisonId:groupe.devisLivraisonId,io});
        await crediterLedger(transaction, groupe.vendeur, groupe.montantVendeur ?? groupe.sousTotal ?? groupe.montant, 'Commande', commande._id);
        await creerNotification(io, groupe.vendeur, 'nouvelle_commande', 'Nouvelle commande', `Commande de ${groupe.montant.toLocaleString('fr-FR')} XOF payée sur votre boutique.`, '/vente');
      } else if (groupe.type === 'restaurant') {
        const commande = await CommandeRestaurant.create({
          client: d.client,
          vendeur: groupe.vendeur,
          restaurant: groupe.restaurantId,
          articles: groupe.articles,
          montantTotal: groupe.montant, sousTotal:groupe.sousTotal ?? groupe.montant, fraisLivraison:groupe.fraisLivraison||0, priseEnChargeLivraison:groupe.priseEnChargeLivraison||'client', montantLivreur:groupe.montantLivreur||0,
          modeService: groupe.modeService,
          adresseLivraison: groupe.adresseLivraison,
          transactionPaiement: transaction._id, modePaiementCommande:'loka', paiementStatut:'payé', paiementConfirmeLe:new Date(),
          statut: 'confirmée'
        });
        await creerDemandeLivraisonAutomatique({sourceType:'restauration',commande,fraisLivraison:groupe.fraisLivraison,priseEnCharge:groupe.priseEnChargeLivraison,montantClient:groupe.partClientLivraison,montantLivreur:groupe.montantLivreur,transactionPaiement:transaction._id,devisLivraisonId:groupe.devisLivraisonId,io});
        await crediterLedger(transaction, groupe.vendeur, groupe.montantVendeur ?? groupe.sousTotal ?? groupe.montant, 'CommandeRestaurant', commande._id);
        await creerNotification(io, groupe.vendeur, 'nouvelle_commande', 'Nouvelle commande', `Commande de ${groupe.montant.toLocaleString('fr-FR')} XOF payée sur votre restaurant.`, '/restauration');
      }
    }
    await creerNotification(io, d.client, 'paiement_confirme', 'Paiement confirmé', `Votre panier de ${transaction.montant.toLocaleString('fr-FR')} XOF est confirmé (${d.groupes.length} commande(s) créée(s)).`, '/profil');
  }
  transaction.statut = 'approuvé';
  transaction.traitementMetier = 'termine';
  transaction.traitementPrisLe = null;
  await transaction.save();
};

// ─── Traite un paiement échoué/annulé : libère toute réservation de stock
// et notifie le payeur — jamais de commande créée (section 9 : "Paiement
// échoué → notification client, commande annulée, stock libéré"). ───
const traiterPaiementEchoue = async (transaction, io) => {
  if (['échoué', 'expiré'].includes(transaction.statut)) return;
  transaction.statut = 'échoué';
  await transaction.save();
  const devisIds = idsDevisDansDonnees(transaction.donnees, transaction.contexte.type);
  if (devisIds.length) await DevisLivraison.updateMany({ _id:{ $in:devisIds }, transactionPaiement:transaction._id, statut:'reserve' }, { $set:{ statut:'echec' } });

  if (transaction.contexte.type === 'offre') {
    const offre = await Offre.findById(transaction.contexte.id);
    if (offre && offre.statut === 'proposée' && offre.contexte.type === 'produit') {
      await libererArticles(offre.articles.map((a) => ({ produitId: a.produit, quantite: a.quantite })));
    }
    if (offre) await creerNotification(io, offre.destinataire, 'paiement_echoue', 'Paiement échoué', "Votre paiement n'a pas abouti. Vous pouvez réessayer depuis la conversation.", `/messages/${offre.conversation}`);
  } else if (transaction.contexte.type === 'livraison') {
    const demande = await DemandeLivraison.findById(transaction.donnees?.demandeLivraisonId);
    const offreLivraison = await OffreLivraison.findById(transaction.donnees?.offreLivraisonId);
    if (demande) {
      demande.paiementStatut = 'échoué';
      demande.affectationAccepteeLe = null;
      await demande.save();
      if (demande.livreur) await require('../models/Livreur').updateOne({utilisateur:demande.livreur,missionActive:demande._id},{$set:{missionActive:null}});
      await creerNotification(io,demande.client,'paiement_livraison_echoue','Paiement de livraison échoué','Le paiement de la course n’a pas abouti. Le livreur doit confirmer à nouveau après une nouvelle tentative.','/livraison');
      if (demande.livreur) await creerNotification(io,demande.livreur,'paiement_livraison_echoue','Paiement de livraison échoué','La course est suspendue jusqu’à confirmation du paiement.','/pro/livraisons');
    }
    if (offreLivraison) await creerNotification(io,offreLivraison.expediteur,'paiement_livraison_echoue','Paiement de livraison échoué','Vous pouvez réessayer le paiement depuis la conversation.','/messages');
  } else if (transaction.contexte.type === 'panier_boutique' && transaction.donnees) {
    await libererArticles(transaction.donnees.articles.map((a) => ({ produitId: a.produitId, quantite: a.quantite })));
    await creerNotification(io, transaction.donnees.client, 'paiement_echoue', 'Paiement échoué', "Votre paiement n'a pas abouti. Le stock a été libéré.", '/annonces');
  } else if (transaction.contexte.type === 'panier_restaurant' && transaction.donnees) {
    await creerNotification(io, transaction.donnees.client, 'paiement_echoue', 'Paiement échoué', "Votre paiement n'a pas abouti.", '/restauration');
  } else if (transaction.contexte.type === 'reservation_restaurant') {
    const ReservationRestaurant = require('../models/ReservationRestaurant');
    const TableRestaurant = require('../models/TableRestaurant');
    const r = await ReservationRestaurant.findByIdAndUpdate(transaction.contexte.id, { $set:{ statut:'annulee', paiementStatut:'echoue' } }, {new:true});
    if (r?.table) await TableRestaurant.findByIdAndUpdate(r.table, { statut:'disponible' });
  } else if (transaction.contexte.type === 'reservation') {
    const Reservation = require('../models/Reservation');
    await Reservation.findByIdAndUpdate(transaction.contexte.id, { $set:{ statut:'annulée', paiementStatut:'échoué' } });

  } else if (transaction.contexte.type === 'panier_multi' && transaction.donnees) {
    const tousArticlesProduit = transaction.donnees.groupes
      .filter((g) => g.type === 'boutique')
      .flatMap((g) => g.articles.map((a) => ({ produitId: a.produitId, quantite: a.quantite })));
    if (tousArticlesProduit.length > 0) await libererArticles(tousArticlesProduit);
    await creerNotification(io, transaction.donnees.client, 'paiement_echoue', 'Paiement échoué', "Votre paiement n'a pas abouti. Le stock a été libéré.", '/panier');
  }
};

// ─── Webhook FedaPay — seule source de vérité sur l'issue d'un paiement
// (règle transversale n°2). Monté AVANT le middleware express.json() global
// (voir index.js) : req.body est ici un Buffer brut, nécessaire à la
// vérification de signature. Idempotence obligatoire (section 8.6) : un
// double envoi ne doit jamais déclencher deux fois la création de commande. ───
// POST /api/paiements-commande/webhook
const webhookFedaPay = async (req, res) => {
  let evenement;
  try {
    evenement = construireEvenementWebhook(req.body, req.headers['x-fedapay-signature']);
  } catch (erreur) {
    console.error('Signature webhook FedaPay invalide :', erreur.message);
    return res.status(400).json({ message: 'Signature invalide.' });
  }

  try {
    const donneesTransaction = evenement?.data?.object || evenement?.data || {};
    const referenceFedaPay = String(donneesTransaction.id || donneesTransaction.transaction_id || '');
    if (!referenceFedaPay) return res.status(400).json({ message: 'Référence de transaction manquante.' });

    const transaction = await TransactionPaiement.findOne({ referenceFedaPay });
    if (!transaction) {
      const paiement = await Paiement.findOne({ referenceFedaPay });
      if (!paiement) return res.status(200).json({ received: true });
      const idEvenement = String(evenement.id || `${evenement.name}:${referenceFedaPay}`);
      if (paiement.evenementsTraites.includes(idEvenement)) return res.status(200).json({received:true,dejaTraite:true});
      paiement.evenementsTraites.push(idEvenement);
      if (evenement.name === 'transaction.approved') {
        paiement.statut = 'confirmé';
        if (paiement.espaceType) await require('./paiementController').activerAbonnementPro?.(paiement);
      } else if (['transaction.canceled','transaction.declined'].includes(evenement.name)) {
        paiement.statut = 'échoué';
      }
      await paiement.save();
      if (paiement.statut === 'confirmé' && paiement.espaceType) {
        const pc = require('./paiementController');
        await pc.activerAbonnementPro(paiement);
      }
      return res.status(200).json({received:true});
    }

    // ─── Idempotence : un événement déjà traité (identifié par son id
    // unique FedaPay) est ignoré silencieusement — jamais retraité. ───
    const idEvenement = String(evenement.id || `${evenement.name}:${referenceFedaPay}`);
    if (transaction.evenementsTraites.includes(idEvenement)) {
      return res.status(200).json({ received: true, dejaTraite: true });
    }
    const io = req.app.get('io');
    if (evenement.name === 'transaction.approved') {
      await traiterPaiementApprouve(transaction, io);
    } else if (['transaction.canceled', 'transaction.declined'].includes(evenement.name)) {
      await traiterPaiementEchoue(transaction, io);
    } else if (['transaction.refunded','transaction.partially_refunded','transaction.transferred_partially_refunded','transaction.transferred_refunded'].includes(evenement.name)) {
      // Pour un remboursement partiel, on ne doit jamais interpréter le
      // montant total de la transaction comme le montant remboursé. Si
      // FedaPay ne fournit pas le montant remboursé dans l'événement, on
      // accuse réception et on attend la confirmation administrative.
      let montantRembourse = Number(donneesTransaction.refunded_amount || donneesTransaction.amount_refunded || 0);
      if (!montantRembourse && evenement.name === 'transaction.refunded') montantRembourse = Number(transaction.montant || 0);
      const Remboursement = require('../models/Remboursement');
      const remboursements = montantRembourse > 0 ? await Remboursement.find({transactionPaiement:transaction._id,statut:{$in:['demande','en_cours']}}).sort({createdAt:1}) : [];
      const Ledger = require('../models/Ledger');
      const { creerEntree } = require('../utils/ledger');
      const credits = await Ledger.find({transactionPaiement:transaction._id,sens:'credit'}).sort({createdAt:1});
      let reste = montantRembourse;
      for (const r of remboursements) {
        if (reste<=0) break;
        const montant = Math.min(Number(r.montant), reste);
        let debitReste = montant;
        for (const credit of credits) {
          if (debitReste<=0) break;
          const deja = await Ledger.exists({idempotencyKey:`refund_${r._id}_${credit._id}`});
          if (deja) continue;
          const part = Math.min(debitReste, Number(credit.montantNet));
          if (part>0) {
            await creerEntree({transactionPaiement:transaction._id,commande:{modele:credit.commande.modele,id:credit.commande.id},beneficiaire:credit.beneficiaire,montantBrut:part,montantNet:part,type:'remboursement',sens:'debit',note:`Remboursement ${r._id}`,idempotencyKey:`refund_${r._id}_${credit._id}`});
            debitReste -= part;
          }
        }
        if (debitReste<=0) { r.statut='réussi'; r.referenceFedaPay=referenceFedaPay; r.traiteLe=new Date(); await r.save(); reste-=montant; }
      }
      const cumulRemboursements = await Remboursement.aggregate([{ $match:{transactionPaiement:transaction._id,statut:'réussi'} },{ $group:{_id:null,total:{ $sum:'$montant' }} }]);
      if ((evenement.name === 'transaction.refunded' && montantRembourse >= Number(transaction.montant || 0)) || Number(cumulRemboursements[0]?.total||0) >= Number(transaction.montant||0)) transaction.statut='remboursé';
    }
    if (transaction.statut === 'remboursé') await require('./remboursementController').finaliserRemboursementMetier(transaction);
    transaction.evenementsTraites.push(idEvenement);
    await transaction.save();
    // Autres événements (transaction.created, transaction.transferred, ...) : accusés sans action ici.

    res.status(200).json({ received: true });
  } catch (error) {
    console.error(error);
    // Une erreur métier interne doit rester visible à FedaPay afin que
    // l'événement puisse être rejoué plutôt que considéré comme traité.
    res.status(500).json({ received: false, erreur: true });
  }
};

module.exports = { initierPaiement, getPaymentStatus, webhookFedaPay, traiterPaiementApprouve, traiterPaiementEchoue };
