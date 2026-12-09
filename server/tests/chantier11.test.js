const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('chantier 11: les favoris couvrent les sept familles prévues et empêchent les doublons', () => {
  const model = read('server/models/Favori.js');
  assert.match(model, /annonce.*produit.*boutique.*restaurant.*hotel.*livreur.*agence/);
  assert.match(model, /unique:\s*true/);
});

test('chantier 11: les routes favoris sont authentifiées et montées sous /api/favoris', () => {
  const routes = read('server/routes/favoriRoutes.js');
  const app = read('server/index.js');
  assert.match(routes, /router\.get\('\/', auth, getFavoris\)/);
  assert.match(routes, /router\.get\('\/:type\/:cibleId', auth, getStatutFavori\)/);
  assert.match(routes, /router\.put\('\/:type\/:cibleId', auth, definirFavori\)/);
  assert.match(app, /app\.use\('\/api\/favoris', require\('\.\/routes\/favoriRoutes'\)\)/);
});

test('chantier 11: les favoris d’annonces historiques sont conservés et synchronisés', () => {
  const controller = read('server/controllers/favoriController.js');
  const user = read('server/controllers/userController.js');
  assert.match(controller, /user\.favoris/);
  assert.match(controller, /bulkWrite/);
  assert.match(controller, /\$addToSet/);
  assert.match(controller, /\$pull/);
  assert.match(user, /models\/Favori/);
});

test('chantier 11: l’historique de livraison client est filtré par le client connecté', () => {
  const controller = read('server/controllers/demandeLivraisonController.js');
  const routes = read('server/routes/demandeLivraisonRoutes.js');
  assert.match(controller, /getLivraisonsClient[\s\S]*?DemandeLivraison\.find\(\{ client: req\.user\._id \}\)/);
  assert.match(routes, /router\.get\('\/mes-livraisons-client', auth, getLivraisonsClient\)/);
});

test('chantier 11: les profils publics livreur et agence disposent de routes dédiées', () => {
  const courier = read('server/routes/livreurRoutes.js');
  const agency = read('server/routes/agenceLivraisonRoutes.js');
  const agencyController = read('server/controllers/agenceLivraisonController.js');
  const router = read('client/src/router.tsx');
  assert.match(courier, /router\.get\('\/:id', getLivreurPublic\)/);
  assert.match(agency, /router\.get\('\/:id',c\.profilPublic\)/);
  assert.match(agencyController, /const profilPublic/);
  assert.match(router, /PublicDeliveryProfile kind="livreur"/);
  assert.match(router, /PublicDeliveryProfile kind="agence"/);
});

test('chantier 11: le centre personnel expose commandes, réservations, livraisons, messages, annonces et alertes', () => {
  const center = read('client/src/pages/PersonalCenter.tsx');
  const activity = read('client/src/pages/PersonalActivity.tsx');
  const router = read('client/src/router.tsx');
  for (const route of ['/app','/mes-commandes','/mes-reservations','/mes-livraisons','/favoris','/notifications']) assert.ok(router.includes(route), `route absente: ${route}`);
  for (const endpoint of ['/api/commandes/mes-achats','/api/commandes-restaurant/mes-achats','/api/reservations/mes-reservations','/api/restaurants/reservations/miennes','/api/demandes-livraison/mes-livraisons-client','/api/conversations','/api/notifications','/api/notifications/non-lues']) assert.ok(center.includes(endpoint), `endpoint absent: ${endpoint}`);
  assert.match(activity, /Suivez vos achats/);
});

test('chantier 11: les actions favoris sont reliées aux fiches publiques et aux annuaires', () => {
  const button = read('client/src/components/FavoriteButton.tsx');
  const directory = read('client/src/pages/public/Directory.tsx');
  const announcement = read('client/src/pages/public/AnnonceDetail.tsx');
  const product = read('client/src/pages/public/PublicProduct.tsx');
  const storefront = read('client/src/pages/public/PublicStorefront.tsx') + read('client/src/components/storefront/StorefrontRenderer.tsx');
  assert.match(button, /setFavorite\(/);
  assert.match(directory, /FavoriteButton/);
  assert.match(directory, /'\/livreur\/'/);
  assert.match(directory, /'\/agence\/'/);
  assert.match(announcement, /FavoriteButton type="annonce"/);
  assert.match(product, /FavoriteButton type="produit"/);
  assert.match(storefront, /FavoriteButton type=\{type\}/);
});


test('chantier 11: la recherche relie livreurs, agences et plats à des destinations réelles', () => {
  const controller = read('server/controllers/rechercheController.js');
  const page = read('client/src/pages/Search.tsx');
  assert.match(controller, /AgenceLivraison/);
  assert.match(controller, /zoneCouverture/);
  assert.match(controller, /entityType: 'agence'/);
  assert.match(controller, /populate\('restaurant'/);
  assert.match(page, /`\/livreur\/\$\{x\._id\}`/);
  assert.match(page, /`\/agence\/\$\{x\._id\}`/);
  assert.match(page, /FavoriteButton/);
  assert.doesNotMatch(page, /href:[^,]*'#'/);
});


test('chantier 11: l’annuaire livreurs utilise le profil utilisateur réel pour nom, photo et localisation', () => {
  const discovery = read('server/controllers/discoveryController.js');
  const directory = read('client/src/pages/public/Directory.tsx');
  assert.match(discovery, /populate\('utilisateur','nom prenom photo localisation'\)/);
  assert.match(discovery, /x\.utilisateur\?\.prenom/);
  assert.match(directory, /x\.utilisateur\?\.photo/);
  assert.match(directory, /x\.disponibilite==='en_ligne'/);
});


test('chantier 11: l’accueil permet d’enregistrer les établissements, produits, annonces, livreurs et agences', () => {
  const home = read('client/src/pages/Home.tsx');
  assert.match(home, /FavoriteButton/);
  assert.match(home, /type="agence"/);
  assert.match(home, /type="produit"/);
  assert.match(home, /type="annonce"/);
  assert.match(home, /`\/agence\/\$\{x\._id\}`/);
  assert.match(home, /type==='livreur'/);
  assert.match(home, /entityType:'restaurant'/);
});

test('chantier 11 complément: les favoris invités sont conservés localement puis proposés à une fusion explicite', () => {
  const service = read('client/src/services/favorites.ts');
  const button = read('client/src/components/FavoriteButton.tsx');
  const auth = read('client/src/pages/Auth.tsx');
  const page = read('client/src/pages/Favorites.tsx');
  assert.match(service, /loka_guest_favorites_v1/);
  assert.match(service, /mergeGuestFavorites/);
  assert.match(service, /\/api\/favoris\/fusion/);
  assert.match(service, /method:'POST'/);
  assert.match(button, /setGuestFavorite/);
  assert.match(page, /resolveGuestFavorites/);
  assert.match(auth, /Fusionner mes favoris/);
  assert.match(auth, /Continuer sans fusionner/);
});

test('chantier 11 complément: la fusion invité valide les cibles, déduplique et ne remplace pas les favoris existants', () => {
  const controller = read('server/controllers/favoriController.js');
  const routes = read('server/routes/favoriRoutes.js');
  assert.match(controller, /const fusionFavorisInvites/);
  assert.match(controller, /new Map\(\)/);
  assert.match(controller, /chargerCible\(item\.type, item\.cibleId\)/);
  assert.match(controller, /estCiblePublique/);
  assert.match(controller, /\$setOnInsert/);
  assert.match(controller, /\$addToSet/);
  assert.match(routes, /router\.post\('\/fusion', auth, fusionFavorisInvites\)/);
  assert.match(routes, /router\.get\('\/public\/:type\/:cibleId', getFavoriPublic\)/);
});

test('chantier 11 complément: les réglages métier sont persistés dans les modèles boutique et restaurant', () => {
  const boutique = read('server/models/Boutique.js');
  const restaurant = read('server/models/Restaurant.js');
  const boutiqueController = read('server/controllers/boutiqueController.js');
  const restaurantController = read('server/controllers/restaurantController.js');
  for (const source of [boutique, restaurant]) assert.match(source, /contact:\s*\{/);
  assert.match(boutique, /horaires:\s*\[/);
  assert.match(restaurant, /horaires:\s*\[/);
  assert.match(boutiqueController, /'contact', 'horaires'/);
  assert.match(restaurantController, /'localisation', 'contact', 'horaires'/);
});

test('chantier 11 complément: les paramètres frontend sont différenciés pour les cinq métiers', () => {
  const page = read('client/src/pages/pro/ProfessionalSettings.tsx');
  const service = read('client/src/services/professional.ts');
  for (const type of ['vente','restauration','hotel','livraison','agence_livraison']) assert.ok(page.includes(`${type}:`), `formulaire absent: ${type}`);
  assert.match(page, /Conditions de séjour/);
  assert.match(page, /Modes de service/);
  assert.match(page, /Gestion de votre équipe/);
  assert.match(service, /updateProfessionalSpace/);
});


test('chantier 11 complément: les informations métier enregistrées alimentent les vitrines et profils publics', () => {
  const storefront = read('client/src/pages/public/PublicStorefront.tsx') + read('client/src/components/storefront/StorefrontRenderer.tsx');
  const courier = read('client/src/pages/public/PublicDeliveryProfile.tsx');
  const agency = read('server/controllers/agenceLivraisonController.js');
  assert.match(storefront, /Informations pratiques/);
  assert.match(storefront, /contact\.telephone/);
  assert.match(storefront, /horaires/);
  assert.match(courier, /Tarif de base/);
  assert.match(agency, /tarifBase supplementKm distanceIncluseKm/);
});

test('chantier 11 complément: les validations horaires acceptent les jours non configurés et refusent les plages incohérentes', () => {
  const { validateWeeklyHours, validateContact, validateHotelHours } = require('../utils/establishmentSettings');
  assert.equal(validateWeeklyHours([{ jour: 'lundi', ouverture: '', fermeture: '', ferme: false }]), null);
  assert.equal(validateWeeklyHours([{ jour: 'lundi', ouverture: '08:00', fermeture: '17:00', ferme: false }]), null);
  assert.match(validateWeeklyHours([{ jour: 'lundi', ouverture: '8h', fermeture: '17:00', ferme: false }]), /heures/);
  assert.match(validateWeeklyHours([{ jour: 'lundi' }, { jour: 'lundi' }]), /répété/);
  assert.match(validateContact({ email: 'adresse-invalide' }), /e-mail/);
  assert.match(validateHotelHours({ checkIn: '25:90' }), /arrivée/);
});

test('chantier 11 complément: les favoris locaux différés restent visibles et fusionnables depuis la page favoris connectée', () => {
  const page = read('client/src/pages/Favorites.tsx');
  assert.match(page, /getGuestFavorites/);
  assert.match(page, /mergePending/);
  assert.match(page, /Fusionner maintenant/);
  assert.match(page, /startsWith\('guest:'\)/);
});


test('chantier 11 complément: les favoris ne peuvent cibler que des contenus publics actifs et restent supprimables après retrait de la cible', () => {
  const controller = read('server/controllers/favoriController.js');
  assert.match(controller, /function estCiblePublique/);
  assert.match(controller, /type === 'annonce'.*statut === 'actif'/s);
  assert.match(controller, /type === 'produit'.*statut === 'disponible'/s);
  assert.match(controller, /if \(favori\) \{[\s\S]*?chargerCible\(type, cibleId\)/);
  assert.match(controller, /else await Favori\.deleteOne/);
});


test('chantier 11 complément: les vitrines formatent les horaires par métier sans tenter de rendre un objet React brut', () => {
  const renderer = read('client/src/components/storefront/StorefrontRenderer.tsx');
  const storefront = read('client/src/pages/public/PublicStorefront.tsx') + read('client/src/components/storefront/StorefrontRenderer.tsx');
  assert.match(renderer, /function formatStoreHours/);
  assert.match(renderer, /Array\.isArray\(value\)/);
  assert.match(renderer, /Arrivée \$\{value\.checkIn/);
  assert.match(renderer, /formatStoreHours\(source\.horaires/);
  assert.match(storefront, /Conditions de séjour/);
  assert.match(storefront, /serviceSurPlace/);
});
