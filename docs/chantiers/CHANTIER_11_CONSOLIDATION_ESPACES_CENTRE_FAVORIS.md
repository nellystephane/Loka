# LOKA V18 — Chantier 11
## Consolidation des espaces, navigation, centre personnel et favoris

**État :** implémentation intégrée à la source — validation d'intégration non terminée  
**Base de travail :** archive cumulative issue du chantier 10 `Loka_V18_Chantier_10_Referentiel_Frontend_Transactions.zip`  
**Référentiel :** `LOKA_REFERENTIEL_MAITRE_UX_FONCTIONNEL_V1.md`

---

## 1. Objectif et périmètre

Le chantier 11 applique les exigences du référentiel maître relatives aux trois contextes d'expérience :

1. **Espace public Loka** : découverte, recherche, annuaires, fiches et vitrines.
2. **Espace personnel** : activité, commandes, réservations, livraisons, messages, favoris, notifications et annonces publiées.
3. **Espaces professionnels** : boutique, restaurant, hôtel, livreur indépendant et agence de livraison.

Le travail ne consiste pas à ajouter un menu isolé. Il consolide les destinations, les chemins de retour, le contexte multi-espace et la continuité des opérations.

### Inclus

- Réorganisation de la navigation publique, personnelle et professionnelle.
- Sélecteur d'espace professionnel actif et conservation du contexte dans les URL.
- Centre personnel `/app` et alias `/activites`.
- Pages client dédiées aux commandes, réservations et livraisons.
- Historique des livraisons côté client, distinct de l'historique du livreur.
- Page de favoris et API polymorphe pour les sept familles du référentiel.
- Boutons favoris reliés aux fiches et annuaires.
- Page de notifications avec lecture individuelle et globale.
- Fiches publiques dédiées livreur et agence, avec destinations d'annuaire corrigées.
- Distinction visuelle de la carte d'agence dans l'espace Mes espaces.
- Mise à jour du référentiel maître et du changelog.

### Hors périmètre de ce chantier

- Favoris invités : ajout local sur l'appareil, puis fusion explicite et additive proposée après connexion.
- Édition ou annulation de réservation depuis l'espace client : aucune action n'est exposée sans règle/API client confirmée.
- Les réglages métier essentiels des cinq espaces sont maintenant traités dans `/pro/parametres`; les règles opérationnelles avancées restent dans leurs écrans métier dédiés.
- Refonte visuelle globale du design system, animations et audit responsive exhaustif : à traiter dans un lot dédié.
- Finalisation des documents juridiques, FedaPay, GPS routier et autres points déjà ouverts dans les audits précédents.

---

## 2. Navigation publique

### Changements

- L'en-tête public expose les portes d'entrée principales : Explorer, Annonces, Boutiques, Restaurants et Hôtels.
- Favoris et Messages sont proposés lorsque le visiteur est connecté.
- Le CTA public conduit vers l'activité personnelle ou la connexion ; l'action de dépôt d'annonce reste disponible sans bulle flottante omniprésente.
- Une navigation mobile dédiée présente Accueil, Explorer, Favoris, Messages et Profil.
- Les liens d'annuaire livreur et agence ouvrent maintenant une fiche individuelle : `/livreur/:id` et `/agence/:id`.
- L'annuaire `/annonces` dispose d'une configuration dédiée et n'est plus laissé sans rail de données.
- La recherche inclut maintenant les agences et recherche les livreurs par identité, zones et moyen de transport ; les résultats livreur/agence ouvrent leur profil, et les plats ouvrent le restaurant qui les propose. Aucun résultat ne renvoie vers `#`.

### Intention UX

Permettre la découverte sans imposer la connexion, tout en donnant un accès cohérent aux fonctions personnelles dès qu'un compte est disponible. Le CTA de publication ne doit pas masquer la découverte ni devenir un contrôle flottant systématique.

---

## 3. Navigation personnelle

### Routes

| Route | Fonction |
|---|---|
| `/app` | Centre personnel / Mon activité |
| `/activites` | Alias de compatibilité vers le centre personnel |
| `/mes-commandes` | Historique des achats boutique et restaurant |
| `/mes-reservations` | Réservations hôtel et restaurant |
| `/mes-livraisons` | Livraisons liées aux achats du client |
| `/favoris` | Sélection personnelle persistante |
| `/notifications` | Historique des événements et actions à suivre |
| `/messages` | Messagerie universelle existante |
| `/mes-annonces` | Annonces publiées par le compte |
| `/profil` | Informations personnelles et sécurité |
| `/mon-espace` | Sélecteur et création des espaces professionnels |

### Centre personnel `/app`

Le centre rassemble des données issues du backend, sans métriques fabriquées :

- commandes boutique et restaurant ;
- réservations hôtel et restaurant ;
- livraisons du client ;
- conversations récentes ;
- annonces publiées ;
- notifications récentes et compteur exact des non lues.

Les chargements sont indépendants. Une API indisponible ne masque pas les autres rubriques : le centre affiche un avertissement partiel et conserve les accès aux données disponibles.

Le bloc « À suivre » expose une réservation à venir, une livraison en cours, les échanges et les annonces publiées. Les commandes récentes donnent accès à `/commande/:id`.

### Historique des commandes

Les achats boutique et restaurant sont lus via leurs endpoints respectifs. Les cartes affichent la référence, l'établissement, la date et le statut métier. Le détail existant `/commande/:id` continue de distinguer statut de commande et statut de paiement.

### Historique des réservations

Les réservations hôtel et restaurant sont réunies dans une même page, en conservant les champs et statuts propres à chaque métier. Cette page est consultative : aucune action d'annulation ou de modification n'est inventée.

### Historique des livraisons client

Un endpoint protégé distinct a été ajouté : `GET /api/demandes-livraison/mes-livraisons-client`. Il filtre strictement sur `client: req.user._id`, charge le vendeur, le livreur et l'agence utiles à la consultation, puis applique la sérialisation des codes selon le rôle client. Il ne réutilise pas l'historique `mes-livraisons` du livreur.

### Notifications

La page utilise les endpoints existants :

- `GET /api/notifications?limite=50` ;
- `GET /api/notifications/non-lues` pour le compteur exact non lu ;
- `PUT /api/notifications/:id/lue` ;
- `PUT /api/notifications/lues`.

L'ouverture d'une notification la marque comme lue et conduit vers son lien interne exact. En l'absence de lien interne exploitable, le centre personnel sert de destination de repli.

---

## 4. Favoris — modèle et comportement

### Familles prises en charge

Le référentiel maître prévoit sept familles et elles sont couvertes :

1. annonce ;
2. produit ;
3. boutique ;
4. restaurant ;
5. hôtel ;
6. livreur ;
7. agence.

### Persistance

Un nouveau modèle `Favori` stocke : utilisateur, type, identifiant cible et dates. Un index composé unique empêche l'enregistrement en double du même favori par le même utilisateur.

API ajoutée :

- `GET /api/favoris` : liste des favoris ;
- `GET /api/favoris/:type/:cibleId` : vérification d'état ;
- `PUT /api/favoris/:type/:cibleId` avec `{ favori: true|false }` : ajout ou retrait idempotent.

Toutes les routes sont protégées par le middleware d'authentification. Les types sont limités à une liste blanche de modèles.

### Compatibilité historique

Les favoris d'annonces préexistants dans `User.favoris` ne sont pas abandonnés : ils sont repris dans le nouveau registre lors de la lecture. Les ajouts/retraits d'annonces synchronisent également l'ancien champ pour conserver la compatibilité avec les consommateurs historiques. La suppression du compte nettoie les nouvelles entrées ; la suppression d'une annonce retire aussi ses favoris polymorphes.

### Interface

- Le bouton `FavoriteButton` vérifie l'état auprès du serveur. Les cartes partagent un chargement groupé en mémoire du registre favoris afin d'éviter une requête de statut par carte sur l'accueil et les annuaires.
- Un utilisateur non connecté est redirigé vers la connexion avec retour vers la page d'origine.
- L'accueil, les fiches annonce et produit, les vitrines d'établissement, les annuaires, les résultats de recherche et les profils livreur/agence exposent l'action.
- La page `/favoris` propose un filtre par famille, un état vide et le retrait individuel.
- Un favori dont la cible n'existe plus ou est suspendue reste identifiable comme indisponible plutôt que de pointer vers une page inventée.

### Favoris invités — comportement livré

Les favoris invités sont stockés dans `localStorage` (100 éléments maximum, dédupliqués). `/favoris` est consultable sans connexion. Après authentification, une étape demande explicitement si la sélection locale doit être fusionnée au compte. La fusion est additive, validée par le serveur et idempotente ; les doublons ne remplacent pas les favoris existants. L'utilisateur peut différer la fusion, auquel cas les favoris restent sur l'appareil. Une route publique dédiée charge les aperçus sans incrémenter les compteurs de vues.

---

## 5. Profils publics livreur et agence

### Livreur

La route backend publique existait (`GET /api/livreurs/:id`) mais le routeur frontend ne présentait pas la fiche. La route `/livreur/:id` utilise maintenant un écran dédié, avec présentation, zones, transport, disponibilité, indicateurs réels et contact téléphonique lorsqu'il est renseigné.

### Agence

L'annuaire existait mais ses cartes ne menaient pas à une agence précise. L'API publique `GET /api/agences-livraison/:id` et la page `/agence/:id` ont été ajoutées. Le profil expose uniquement les informations publiques sélectionnées : nom, description, zones, téléphone et statut. Il ne divulgue pas l'identifiant du propriétaire ni les informations privées des livreurs rattachés.

### Différenciation

Les agences restent présentées comme des organisations avec zones et équipe, et non comme un livreur individuel. La page d'annuaire agence conserve sa carte dédiée et ajoute le lien vers le profil individuel.

---

## 6. Espaces professionnels et contexte multi-espace

### Sélecteur de contexte

Le shell professionnel charge les espaces réellement disponibles avec `getSpaces`. Le mécanisme d'invitation et de rattachement d'un livreur à une agence était déjà présent dans la source de départ ; il est conservé, sans recréer un deuxième flux. Le sélecteur « Espace actif » :

- permet de choisir un espace existant ;
- conserve le choix dans `localStorage` ;
- ajoute `espaceId` et `espaceType` à la navigation des écrans contextualisés ;
- respecte un identifiant de contexte fourni dans l'URL ;
- n'invente pas d'espace si aucun n'existe.

Si le compte n'a aucun espace, la navigation professionnelle se limite à la vue d'ensemble, la création d'espace et la messagerie. Si un espace est sélectionné, les outils affichés sont conditionnés par son métier.

### Conservation du contexte

- Catalogue : utilise déjà `espaceId`.
- Builder vitrine : utilise `espaceId` et `espaceType`.
- Commandes professionnelles : initialisent le filtre d'établissement depuis `espaceId`.
- Gestionnaire de livraison : choisit par défaut l'onglet activité professionnelle pour un contexte boutique/restaurant et l'onglet livreur pour un profil livreur.
- Hôtel : conserve son tableau de bord hôtel dédié.
- Agence : conserve son écran opérationnel agence dédié.

Les pages globales de messagerie, finances, abonnement et paramètres du compte ne reçoivent pas un filtre d'établissement artificiel.

### Réglages propres à chaque établissement

`/pro/parametres` sépare désormais les données du compte personnel de celles de l'espace sélectionné. Le formulaire suit `espaceId` et les cinq métiers : boutique (identité, contact, localisation, horaires), restaurant (idem + services sur place/à emporter), hôtel (coordonnées, localisation, accueil, politiques, services/équipements), livreur (zones, transport, tarifs, disponibilité), agence (identité, téléphone, zones, tarifs). Les invitations, membres et affectations d'agence restent dans le gestionnaire opérationnel. Les champs boutique `contact` et `horaires` et restaurant `contact` sont persistés dans les modèles et exposés par les API existantes. Des validations serveur contrôlent horaires et coordonnées.

### Navigation conditionnelle

- Boutique : catalogue, commandes, livraisons, vitrine.
- Restaurant : catalogue/menu, commandes, réservations, livraisons, vitrine.
- Hôtel : hébergements, tableau de bord hôtel, vitrine.
- Livreur indépendant : missions et gestion de son profil via l'espace livraison.
- Agence : écran de gestion d'agence dédié.

Les espaces ne sont pas fusionnés. Le sélecteur change le contexte ; il ne transforme pas un restaurant en boutique ou un hôtel en catalogue générique.

### Cartes Mes espaces

La carte d'agence reçoit une distinction visuelle et un accès direct à `/pro/livraisons/agence`. Les liens transmettent l'identifiant et le type de l'espace sélectionné.

---

## 7. Fichiers et points d'entrée modifiés

### Backend

- `server/models/Favori.js` — registre polymorphe et index unique.
- `server/controllers/favoriController.js` — liste, statut, ajout/retrait, migration de compatibilité.
- `server/routes/favoriRoutes.js` — routes authentifiées.
- `server/index.js` — montage `/api/favoris`.
- `server/controllers/demandeLivraisonController.js` — historique client filtré par propriétaire.
- `server/routes/demandeLivraisonRoutes.js` — endpoint `mes-livraisons-client`.
- `server/controllers/agenceLivraisonController.js` — profil public agence.
- `server/controllers/rechercheController.js` — recherche corrigée des livreurs et agences, destinations de plats et enrichissement des entités liées.
- `server/controllers/discoveryController.js` — rattachement du restaurant aux plats et de la boutique aux produits des rails.
- `server/routes/agenceLivraisonRoutes.js` — route publique par identifiant.
- `server/controllers/annonceController.js` — nettoyage des favoris à la suppression d'annonce.
- `server/controllers/userController.js` — nettoyage des favoris lors de la suppression du compte.

### Frontend

- `client/src/layouts/AppShell.tsx` — shells public/personnel/pro, navigation responsive, contexte professionnel.
- `client/src/router.tsx` — routes centre, activités, favoris, notifications et profils publics.
- `client/src/pages/PersonalCenter.tsx` — centre personnel.
- `client/src/pages/PersonalActivity.tsx` — listes client commandes/réservations/livraisons.
- `client/src/pages/Favorites.tsx` — gestion des favoris.
- `client/src/pages/Notifications.tsx` — notifications.
- `client/src/pages/public/PublicDeliveryProfile.tsx` — profils livreur/agence.
- `client/src/components/FavoriteButton.tsx` — action réutilisable.
- `client/src/services/favorites.ts` — service frontend favoris.
- `client/src/pages/public/Directory.tsx`, `Search.tsx` et `DeliveryAgencies.tsx` — destinations précises et actions favoris.
- `client/src/pages/public/AnnonceDetail.tsx`, `PublicProduct.tsx`, `PublicStorefront.tsx` — favoris sur les fiches.
- `client/src/pages/Profile.tsx`, `MySpace.tsx`, `ProfessionalOverview.tsx`, `ProfessionalOrders.tsx`, `ProfessionalDeliveryManager.tsx` — continuité et contexte.
- `client/src/styles/globals.css` — navigation desktop/mobile et nouveaux écrans.

---

## 8. Vérifications réalisées

| Vérification | Résultat |
|---|---|
| Tests serveur Node | **75 réussis, 0 échec** (après complément) |
| Syntaxe JavaScript serveur (`node --check`) | **158 fichiers contrôlés sans erreur** |
| Transpilation syntaxique TypeScript/TSX | **9 fichiers modifiés contrôlés sans erreur de syntaxe** |
| Intégrité de l'archive ZIP | **Vérifiée : `unzip -t` sans erreur** |
| Build complet Vite/TypeScript | **Bloqué** : dépendances frontend absentes (`vite/client`, `vite`, `@vitejs/plugin-react`) |
| Installation npm frontend | Tentative interrompue par timeout ; aucun `node_modules` partiel conservé |
| Tests API avec MongoDB | Non exécutés : aucune base/replica set de test disponible |
| Parcours navigateur E2E | Non exécutés : frontend non buildable dans cet environnement |

Les tests spécifiques au chantier 11 couvrent les contrats source/routes, les règles de fusion et les validations pures. Ils ne remplacent pas les tests d’intégration MongoDB ni les parcours navigateur.

---

## 9. Points restant à valider avant clôture complète

1. Exécuter la création d'index et les tests de concurrence sur MongoDB réel ou replica set.
2. Vérifier les favoris ajoutés/retirés sur chacun des sept types en API et dans le navigateur.
3. Tester les cas de suppression/suspension d'une cible favorite.
4. Tester le centre personnel avec commandes boutique, restaurant, réservations des deux métiers, livraisons simples et groupées, messages et notifications.
5. Tester le sélecteur multi-espace sur un compte possédant plusieurs activités.
6. Exécuter `tsc -b && vite build`, puis les tests E2E desktop et mobile lorsque les dépendances sont disponibles.
7. Confirmer si les actions de modification/annulation des réservations client doivent être proposées, puis définir les règles métier et endpoints correspondants.

---

## 10. Décision de chantier

**Implémentation chantier 11 : intégrée à la source.**  
**Clôture complète : non prononcée à ce stade.**

Les fonctionnalités du périmètre ont été ajoutées et les tests serveur disponibles passent. La clôture exige encore le build frontend complet, les tests d'intégration MongoDB et les parcours E2E. Le chantier suivant ne doit pas être déclaré comme engagé avant cette validation.


## 11. Complément de mise en œuvre — décisions utilisateur

Le propriétaire du projet a confirmé :
- l'activation des favoris invités avec proposition de fusion après connexion ;
- l'approfondissement des paramètres propres à chaque établissement.

Le complément est intégré dans la source : stockage invité local, écran de confirmation de fusion, possibilité de différer puis de fusionner depuis `/favoris`, endpoint public de prévisualisation sans effet de bord, endpoint de fusion authentifié, formulaires de paramètres pour les cinq métiers, affichage public des informations pratiques et validations serveur associées.

La limitation assumée des favoris invités est le stockage local navigateur : avant fusion, ils ne sont ni synchronisés entre appareils ni récupérables après effacement des données du navigateur. Les heures d’ouverture restent vides tant qu’elles ne sont pas renseignées par l’établissement.


### Fichiers supplémentaires du complément

- `server/controllers/favoriController.js`, `server/routes/favoriRoutes.js` — aperçu public sans effet de bord et fusion authentifiée des favoris invités.
- `server/utils/establishmentSettings.js` — validations partagées horaires/contacts.
- `server/models/Boutique.js`, `server/models/Restaurant.js` et leurs contrôleurs — persistance contact/horaires.
- `server/controllers/hotelController.js`, `server/controllers/agenceLivraisonController.js` — validations et lecture des paramètres existants.
- `client/src/services/favorites.ts`, `client/src/components/FavoriteButton.tsx`, `client/src/pages/Favorites.tsx`, `client/src/pages/Auth.tsx` — favoris invités et fusion explicite.
- `client/src/pages/pro/ProfessionalSettings.tsx`, `client/src/services/professional.ts` — formulaires par métier.
- `client/src/pages/public/PublicStorefront.tsx`, `PublicDeliveryProfile.tsx` — affichage public des informations pratiques et tarifs existants.
- `client/src/styles/globals.css` — styles responsive des paramètres et favoris.
