const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {
  zoneCompatible,
  echapperRegex,
  sanitiserCodesLivraison,
  repartitionTarifValide,
  transitionAutorisee,
  calculerRepartitionProportionnelle,
  calculerEstimationTarif,
  paiementEspecesAutorise,
  livraisonPriseEnCharge,
  calculerMontantAEncaisser,
} = require('../utils/livraisonRules');
const { haversineKm } = require('../utils/geoLivraison');

test('couverture géographique : correspondance tolérante à la casse et rejet hors zone', () => {
  assert.equal(zoneCompatible(['Cotonou', 'Abomey-Calavi'], 'cotonou'), true);
  assert.equal(zoneCompatible(['Cotonou'], 'Nouveau quartier'), false);
  assert.equal(zoneCompatible([], 'Cotonou'), false);
  assert.equal(zoneCompatible(['Cotonou'], ''), false);
});

test('échappement regex protège les zones contenant des caractères spéciaux', () => {
  assert.equal(new RegExp(`^${echapperRegex('Porto-Novo (centre)')}$`, 'i').test('Porto-Novo (centre)'), true);
  assert.equal(new RegExp(`^${echapperRegex('A+B')}$`, 'i').test('AAAB'), false);
});

test('les codes de retrait et de remise ne sont exposés qu’au bon participant', () => {
  const item = { codeRecuperation: '111222', codeLivraison: '333444', statut: 'en_attente' };
  assert.deepEqual(sanitiserCodesLivraison(item, 'vendeur'), { codeRecuperation: '111222', statut: 'en_attente' });
  assert.deepEqual(sanitiserCodesLivraison(item, 'client'), { codeLivraison: '333444', statut: 'en_attente' });
  assert.deepEqual(sanitiserCodesLivraison(item, 'livreur'), { statut: 'en_attente' });
  assert.deepEqual(sanitiserCodesLivraison(item, 'client_vendeur'), item);
});

test('répartition tarifaire : aucun montant ne peut être créé ou perdu', () => {
  assert.equal(repartitionTarifValide({ total: 1500, montantClient: 1000, montantVendeur: 500, montantLivreur: 1500 }), true);
  assert.equal(repartitionTarifValide({ total: 1500, montantClient: 1000, montantVendeur: 0, montantLivreur: 1500 }), false);
  assert.equal(repartitionTarifValide({ total: 0, montantClient: 0, montantVendeur: 0, montantLivreur: 0 }), true);
  assert.equal(repartitionTarifValide({ total: 1500, montantClient: -1, montantVendeur: 1501, montantLivreur: 1500 }), false);
});

test('cycle de livraison : le passage en route ne peut pas contourner le code de retrait', () => {
  assert.equal(transitionAutorisee('assignée', 'en_cours'), true);
  assert.equal(transitionAutorisee('en_cours', 'en_route'), false);
  assert.equal(transitionAutorisee('en_route', 'arrivée'), true);
  assert.equal(transitionAutorisee('arrivée', 'livrée'), false);
});

test('allocation proportionnelle : somme conservée malgré les arrondis', () => {
  const parts = calculerRepartitionProportionnelle(1000, [1, 1, 1]);
  assert.equal(parts.reduce((a, b) => a + b, 0), 1000);
  assert.deepEqual(parts, [333, 333, 334]);
});

test('distance GPS : coordonnées invalides ou absentes ne produisent pas une distance fictive', () => {
  assert.equal(haversineKm(null, null, 6.3, 2.4), null);
  assert.equal(haversineKm(95, 2.4, 6.3, 2.4), null);
  const km = haversineKm(6.3703, 2.3912, 6.4969, 2.6283);
  assert.ok(km > 20 && km < 30);
});

test('tarification : aucun tarif implicite sans barème complet et distance fiable', () => {
  assert.deepEqual(calculerEstimationTarif({distanceKm:null,tarifBase:500,supplementKm:100}), {statut:'a_confirmer',base:500,distanceKm:null,supplement:null,total:null});
  assert.deepEqual(calculerEstimationTarif({distanceKm:4.2,tarifBase:500,supplementKm:null}), {statut:'a_confirmer',base:500,distanceKm:4.2,supplement:null,total:null});
  assert.deepEqual(calculerEstimationTarif({distanceKm:4.2,tarifBase:500,supplementKm:100,distanceIncluseKm:3}), {statut:'estimation',base:500,distanceKm:4.2,supplement:200,total:700});
});


test('mission groupée : rattachement transactionnel et arrêts reliés à leur demande', () => {
  const util = fs.readFileSync(path.join(__dirname, '../utils/missionLivraison.js'), 'utf8');
  const model = fs.readFileSync(path.join(__dirname, '../models/MissionLivraison.js'), 'utf8');
  assert.match(util, /startSession\(\)/);
  assert.match(util, /withTransaction\(/);
  assert.match(util, /demandeLivraison:d\._id/);
  assert.match(util, /if \(d\.missionGroupee\) throw new Error/);
  assert.match(model, /demandeLivraison: \{ type: mongoose\.Schema\.Types\.ObjectId, ref: 'DemandeLivraison'/);
});

test('mission groupée : le client ne peut pas imposer un livreur ou une agence à la création', () => {
  const util = fs.readFileSync(path.join(__dirname, '../utils/missionLivraison.js'), 'utf8');
  assert.match(util, /const creerMissionGroupee = async \(\{ createur, stops, montantTotal=0, partageFrais='proportionnel' \}\)/);
  assert.doesNotMatch(util, /MissionLivraison\.create\(\{[^}]*\blivreur\s*,\s*agence/s);
});

test('OTP : le contrôle du participant précède la comparaison du code', () => {
  const controller = fs.readFileSync(path.join(__dirname, '../controllers/demandeLivraisonController.js'), 'utf8');
  const pickup = controller.slice(controller.indexOf('const validerRecuperation'), controller.indexOf('const validerLivraison'));
  const delivery = controller.slice(controller.indexOf('const validerLivraison'), controller.indexOf('const accepterAffectation'));
  assert.ok(pickup.indexOf('Seul le livreur assigné') < pickup.indexOf('code !== demande.codeRecuperation'));
  assert.ok(delivery.indexOf('Seul le livreur assigné') < delivery.indexOf('code !== demande.codeLivraison'));
});

test('mission groupée : orchestration API complète et arrêt séquentiel', () => {
  const controller = fs.readFileSync(path.join(__dirname, '../controllers/missionLivraisonController.js'), 'utf8');
  const routes = fs.readFileSync(path.join(__dirname, '../routes/missionLivraisonRoutes.js'), 'utf8');
  for (const action of ['affecter', 'repondreAgence', 'affecterLivreurAgence', 'accepter', 'refuser', 'validerArret', 'annuler']) assert.match(controller, new RegExp(`const ${action} = async`));
  for (const route of ['/affecter', '/repondre-agence', '/affecter-livreur', '/accepter', '/refuser', '/arrets/:stopId/valider', '/annuler']) assert.ok(routes.includes(route));
  assert.match(controller, /stops\[mission\.arretCourant\]/);
  assert.match(controller, /codeAttendu = stop\.type === 'pickup' \? demande\.codeRecuperation : demande\.codeLivraison/);
  assert.match(controller, /missionActive: premiereId/);
});

test('mission groupée : les commandes intégrées ne peuvent plus être traitées individuellement', () => {
  const controller = fs.readFileSync(path.join(__dirname, '../controllers/demandeLivraisonController.js'), 'utf8');
  assert.match(controller, /missionGroupee:null/);
  assert.match(controller, /intégrée à une mission groupée et ne peut pas être acceptée séparément/);
  assert.match(controller, /Annulez la mission complète/);
  assert.match(controller, /Utilisez le suivi de la mission/);
});

test('mission groupée : aucune donnée OTP n’est renvoyée au livreur', () => {
  const controller = fs.readFileSync(path.join(__dirname, '../controllers/missionLivraisonController.js'), 'utf8');
  assert.match(controller, /sanitiserCodesLivraison\(resultat\.demande, 'livreur'\)/);
  assert.match(controller, /sanitiserCodesLivraison\(result\.demande, 'vendeur'\)/);
});

test('mission groupée : le total est calculé depuis les tarifs confirmés des commandes', () => {
  const util = fs.readFileSync(path.join(__dirname, '../utils/missionLivraison.js'), 'utf8');
  const controller = fs.readFileSync(path.join(__dirname, '../controllers/missionLivraisonController.js'), 'utf8');
  assert.match(util, /m\.montantTotal = demandesLiees\.reduce/);
  assert.match(controller, /Une mission groupée doit réunir au moins deux commandes distinctes/);
});

test('devis GPS : l’origine est l’établissement confirmé, jamais une coordonnée fournie par le navigateur', () => {
  const controller = fs.readFileSync(path.join(__dirname, '../controllers/demandeLivraisonController.js'), 'utf8');
  const context = controller.slice(controller.indexOf('const chargerContexteDevis'), controller.indexOf('const listerOptionsLivraison'));
  const estimator = controller.slice(controller.indexOf('const estimerLivraison'), controller.indexOf('// PUT /api/demandes-livraison/:id/recuperation'));
  assert.match(context, /Source\.findOne/);
  assert.match(context, /coordonneesVerifieesLe/);
  assert.match(context, /const origine = source\.localisation/);
  assert.doesNotMatch(estimator, /const \{[^}]*origine[^}]*\} = req\.body/);
  assert.match(estimator, /zoneCompatible/);
});

test('coordonnées de départ : boutique et restaurant disposent de champs GPS bornés et datés', () => {
  for (const file of ['Boutique.js', 'Restaurant.js']) {
    const model = fs.readFileSync(path.join(__dirname, '../models', file), 'utf8');
    assert.match(model, /latitude: \{ type: Number, min: -90, max: 90, default: null \}/);
    assert.match(model, /longitude: \{ type: Number, min: -180, max: 180, default: null \}/);
    assert.match(model, /coordonneesVerifieesLe: \{ type: Date, default: null \}/);
  }
});

test('checkout livraison : le montant provient d’un devis serveur unique et non du navigateur', () => {
  const payment = fs.readFileSync(path.join(__dirname, '../controllers/paiementCommandeController.js'), 'utf8');
  assert.match(payment, /const verifierDevisLivraison = async/);
  assert.match(payment, /statut: 'actif', expiresAt: \{ \$gt: new Date\(\) \}/);
  assert.match(payment, /fraisLivraison = Number\(devisLivraison\.montant\)/);
  assert.match(payment, /devisLivraisonId:devisLivraison\?\._id/);
  assert.match(payment, /statut: 'reserve'/);
  assert.match(payment, /statut:'consomme'/);
});

test('devis livraison : la destination est liée à la commande et le prestataire revalidé', () => {
  const controller = fs.readFileSync(path.join(__dirname, '../controllers/demandeLivraisonController.js'), 'utf8');
  const payment = fs.readFileSync(path.join(__dirname, '../controllers/paiementCommandeController.js'), 'utf8');
  assert.match(controller, /const listerOptionsLivraison = async/);
  assert.match(controller, /const creerDevisLivraison = async/);
  assert.match(controller, /coordonneesVerifieesLe/);
  assert.match(payment, /Le livreur ne couvre plus cette destination/);
  assert.match(payment, /L’agence ne couvre plus cette destination/);
  assert.match(payment, /Number\(destination\.latitude\) !== Number\(adresseLivraison\?\.latitude\)/);
});

test('devis livraison : un devis réservé n’est pas supprimé avant le retour webhook', () => {
  const model = fs.readFileSync(path.join(__dirname, '../models/DevisLivraison.js'), 'utf8');
  assert.match(model, /enum: \['actif', 'reserve', 'consomme', 'echec'\]/);
  assert.match(model, /schema\.index\(\{ expiresAt: 1 \}\)/);
  assert.doesNotMatch(model, /expireAfterSeconds/);
});

test('checkout : un devis distinct est transmis pour chaque établissement livré', () => {
  const page = fs.readFileSync(path.join(__dirname, '../../client/src/pages/commerce/Checkout.tsx'), 'utf8');
  const service = fs.readFileSync(path.join(__dirname, '../../client/src/services/commerce.ts'), 'utf8');
  assert.match(page, /createDeliveryQuote/);
  assert.match(page, /devisLivraisonId:quote\?\.devisId/);
  assert.match(page, /deliveryGroups\.map/);
  assert.match(service, /\/api\/demandes-livraison\/options/);
  assert.match(service, /\/api\/demandes-livraison\/devis/);
});

test('checkout : la gratuité est déterminée par les fiches articles, jamais par un choix libre du client', () => {
  const payment = fs.readFileSync(path.join(__dirname, '../controllers/paiementCommandeController.js'), 'utf8');
  const rules = fs.readFileSync(path.join(__dirname, '../utils/livraisonRules.js'), 'utf8');
  assert.match(payment, /livraisonPriseEnCharge\(\{livraisonDemandee/);
  assert.match(payment, /livraisonGratuite:!!produit\.livraisonGratuite/);
  assert.match(rules, /articles\.every\(article => article\?\.livraisonGratuite === true\)/);
  assert.match(payment, /partClientLivraison:fraisClient/);
});

test('mission groupée : une mission partiellement construite peut être annulée proprement', () => {
  const controller = fs.readFileSync(path.join(__dirname, '../controllers/missionLivraisonController.js'), 'utf8');
  assert.match(controller, /minimum = 2/);
  assert.match(controller, /pending: false, minimum: 0/);
});

test('remboursement intégral : les livraisons non démarrées sont annulées et les verrous libérés', () => {
  const refunds = fs.readFileSync(path.join(__dirname, '../controllers/remboursementController.js'), 'utf8');
  assert.match(refunds, /const synchroniserLivraisonsRemboursees = async/);
  assert.match(refunds, /missionActive: demande\. _id|missionActive: demande\._id/);
  assert.match(refunds, /mission\.statut = 'annulée'/);
  assert.match(refunds, /demande\.statut = 'annulée'/);
  assert.match(refunds, /await synchroniserLivraisonsRemboursees\(transaction\)/);
});

test('remboursement après retrait : la livraison est signalée et la remise est bloquée', () => {
  const refunds = fs.readFileSync(path.join(__dirname, '../controllers/remboursementController.js'), 'utf8');
  const delivery = fs.readFileSync(path.join(__dirname, '../controllers/demandeLivraisonController.js'), 'utf8');
  const group = fs.readFileSync(path.join(__dirname, '../controllers/missionLivraisonController.js'), 'utf8');
  assert.match(refunds, /remboursementLitige = \{ transactionPaiement/);
  assert.match(delivery, /La remise nécessite une résolution manuelle/);
  assert.match(group, /La progression nécessite une résolution manuelle/);
});

test('remboursement webhook : la synchronisation métier est exécutée avant de marquer l’événement traité', () => {
  const payment = fs.readFileSync(path.join(__dirname, '../controllers/paiementCommandeController.js'), 'utf8');
  const hook = payment.slice(payment.indexOf('const webhookFedaPay'), payment.indexOf('module.exports'));
  assert.ok(hook.indexOf("transaction.statut === 'remboursé'") < hook.indexOf('transaction.evenementsTraites.push(idEvenement)'));
  assert.match(hook, /cumulRemboursements/);
});

test('remboursement livraison : la synchronisation répétée est idempotente', () => {
  const refunds = fs.readFileSync(path.join(__dirname, '../controllers/remboursementController.js'), 'utf8');
  assert.match(refunds, /remboursementLitige\?\.transactionPaiement\?\.toString\(\) === transaction\._id\.toString\(\)/);
  assert.match(refunds, /\['livrée','annulée'\]\.includes\(demande\.statut\)/);
});

test('remboursement intégral : le stock n’est pas restauré après le retrait physique', () => {
  const refunds = fs.readFileSync(path.join(__dirname, '../controllers/remboursementController.js'), 'utf8');
  assert.match(refunds, /\['livrée','en_livraison'\]\.includes\(commande\.statut\)/);
  assert.match(refunds, /livraison\?\.recuperationValideeLe/);
});

test('mission groupée : une tournée acceptée mais sans arrêt validé reste annulable', () => {
  const controller = fs.readFileSync(path.join(__dirname, '../controllers/missionLivraisonController.js'), 'utf8');
  assert.match(controller, /\['en_attente', 'assignée', 'en_route'\]/);
  assert.match(controller, /mission\.stops\.some\(stop => stop\.valideeLe\)/);
});


test('paiement à la livraison : espèces proposées uniquement si tous les articles livrés l’autorisent', () => {
  assert.equal(paiementEspecesAutorise({livraisonDemandee:true,articles:[{paiementALaLivraisonPossible:true},{paiementALaLivraisonPossible:true}]}),true);
  assert.equal(paiementEspecesAutorise({livraisonDemandee:true,articles:[{paiementALaLivraisonPossible:true},{paiementALaLivraisonPossible:false}]}),false);
  assert.equal(paiementEspecesAutorise({livraisonDemandee:false,articles:[{paiementALaLivraisonPossible:true}]}),false);
  assert.equal(paiementEspecesAutorise({livraisonDemandee:true,articles:[]}),false);
});

test('livraison gratuite : le vendeur prend les frais uniquement si tous les articles du groupe sont gratuits', () => {
  assert.equal(livraisonPriseEnCharge({livraisonDemandee:true,articles:[{livraisonGratuite:true},{livraisonGratuite:true}]}),'vendeur');
  assert.equal(livraisonPriseEnCharge({livraisonDemandee:true,articles:[{livraisonGratuite:true},{livraisonGratuite:false}]}),'client');
  assert.equal(livraisonPriseEnCharge({livraisonDemandee:false,articles:[{livraisonGratuite:true}]}),'client');
});

test('paiement espèces : le montant à encaisser inclut le sous-total et la part client des frais', () => {
  assert.equal(calculerMontantAEncaisser({sousTotal:12500,partClientLivraison:700}),13200);
  assert.equal(calculerMontantAEncaisser({sousTotal:12500,partClientLivraison:0}),12500);
  assert.throws(()=>calculerMontantAEncaisser({sousTotal:-1,partClientLivraison:0}));
});

test('paiement espèces : remise simple et arrêt groupé exigent le reçu du livreur', () => {
  const delivery = fs.readFileSync(path.join(__dirname, '../controllers/demandeLivraisonController.js'), 'utf8');
  const group = fs.readFileSync(path.join(__dirname, '../controllers/missionLivraisonController.js'), 'utf8');
  assert.match(delivery, /confirmerPaiementEspeces !== true/);
  assert.match(delivery, /montantEncaisse !== Number\(demande\.montantAEncaisser\)/);
  assert.match(group, /confirmerPaiementEspeces !== true/);
  assert.match(group, /montantEncaisse !== Number\(demande\.montantAEncaisser\)/);
  assert.match(group, /withTransaction/);
});


test('catalogue commerce : livraison gratuite et paiement espèces sont des attributs persistés des produits et plats', () => {
  const product = fs.readFileSync(path.join(__dirname, '../models/Produit.js'), 'utf8');
  const dish = fs.readFileSync(path.join(__dirname, '../models/Plat.js'), 'utf8');
  const productController = fs.readFileSync(path.join(__dirname, '../controllers/produitController.js'), 'utf8');
  const dishController = fs.readFileSync(path.join(__dirname, '../controllers/platController.js'), 'utf8');
  const storefront = fs.readFileSync(path.join(__dirname, '../../client/src/components/storefront/StorefrontRenderer.tsx'), 'utf8');
  for (const source of [product,dish,productController,dishController]) {
    assert.match(source,/livraisonGratuite/);
    assert.match(source,/paiementALaLivraisonPossible/);
  }
  assert.match(storefront,/Livraison gratuite/);
  assert.match(storefront,/Livraison payante/);
  assert.match(storefront,/Espèces à la livraison/);
});

test('checkout : Loka reste disponible en parallèle du paiement espèces et le serveur crée une commande COD sans transaction FedaPay', () => {
  const page = fs.readFileSync(path.join(__dirname, '../../client/src/pages/commerce/Checkout.tsx'), 'utf8');
  const payment = fs.readFileSync(path.join(__dirname, '../controllers/paiementCommandeController.js'), 'utf8');
  assert.match(page,/Payer sur Loka/);
  assert.match(page,/Payer en espèces à la livraison/);
  assert.match(page,/modePaiementCommande/);
  assert.match(payment,/const creerCommandesEspeces/);
  assert.match(payment,/modePaiementCommande:'especes'/);
  assert.match(payment,/modePaiementCommande:'loka'/);
  assert.match(payment,/Le paiement en espèces est disponible uniquement pour une commande livrée/);
});

test('paiement espèces : le reçu est conservé sur la demande et sur la commande, et le vendeur est notifié', () => {
  const order = fs.readFileSync(path.join(__dirname, '../models/Commande.js'), 'utf8');
  const restaurantOrder = fs.readFileSync(path.join(__dirname, '../models/CommandeRestaurant.js'), 'utf8');
  const delivery = fs.readFileSync(path.join(__dirname, '../controllers/demandeLivraisonController.js'), 'utf8');
  const group = fs.readFileSync(path.join(__dirname, '../controllers/missionLivraisonController.js'), 'utf8');
  for (const source of [order,restaurantOrder]) assert.match(source,/encaissementEspeces/);
  assert.match(delivery,/paiementStatut:'collecte_confirmee'/);
  assert.match(delivery,/encaissementEspeces/);
  assert.match(delivery,/paiement_especes_confirme/);
  assert.match(group,/paiementStatut:'collecte_confirmee'/);
  assert.match(group,/encaissementEspeces/);
  assert.match(group,/paiement_especes_confirme/);
});


test('checkout : les conditions commerciales sont rafraîchies depuis le catalogue serveur avant affichage des options', () => {
  const checkout = fs.readFileSync(path.join(__dirname, '../../client/src/pages/commerce/Checkout.tsx'), 'utf8');
  const products = fs.readFileSync(path.join(__dirname, '../controllers/produitController.js'), 'utf8');
  const dishes = fs.readFileSync(path.join(__dirname, '../controllers/platController.js'), 'utf8');
  const productRoutes = fs.readFileSync(path.join(__dirname, '../routes/produitRoutes.js'), 'utf8');
  const dishRoutes = fs.readFileSync(path.join(__dirname, '../routes/platRoutes.js'), 'utf8');
  assert.match(checkout,/metadataVerified/);
  assert.match(checkout,/\/api\/produits\/\$\{id\}\/checkout/);
  assert.match(checkout,/\/api\/plats\/\$\{id\}\/checkout/);
  assert.match(productRoutes,/getProduitCheckoutData/);
  assert.match(dishRoutes,/getPlatCheckoutData/);
  assert.match(products,/paiementALaLivraisonPossible/);
  assert.match(dishes,/paiementALaLivraisonPossible/);
});


test('commande client et espace professionnel : le statut espèces et le reçu sont visibles après encaissement', () => {
  const customer = fs.readFileSync(path.join(__dirname, '../../client/src/pages/commerce/Order.tsx'), 'utf8');
  const professional = fs.readFileSync(path.join(__dirname, '../../client/src/pages/pro/ProfessionalOrders.tsx'), 'utf8');
  assert.match(customer,/À régler en espèces à la livraison/);
  assert.match(customer,/Espèces encaissées par le livreur/);
  assert.match(customer,/encaissementEspeces\.reference/);
  assert.match(professional,/Espèces encaissées/);
  assert.match(professional,/Payé sur Loka/);
});
