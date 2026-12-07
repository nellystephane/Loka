# Loka V18 — Complément du chantier 11
## Favoris invités et réglages métier par établissement

**État :** intégré à la source cumulative. Validation d'intégration complète encore requise.

## 1. Décisions prises

- Les visiteurs non connectés peuvent enregistrer des favoris localement.
- Après authentification, la fusion avec le compte est proposée explicitement.
- La fusion est additive : elle ne remplace aucune entrée existante et déduplique les références. L'utilisateur peut différer la fusion.
- Les paramètres du compte personnel sont séparés des paramètres de l'établissement sélectionné.
- Les formulaires métier couvrent boutique, restaurant, hôtel, livreur indépendant et agence.

## 2. Favoris invités — fonctionnement

1. Le bouton favori fonctionne sans session et stocke `{type, cibleId, savedAt}` dans `localStorage` sous `loka_guest_favorites_v1`.
2. Le stockage est dédupliqué et plafonné à 100 références.
3. `/favoris` est accessible sans connexion et charge les aperçus via `GET /api/favoris/public/:type/:cibleId`. Cette route lit les modèles sans incrémenter les compteurs de vues.
4. Après login classique ou Google, l'écran de connexion propose « Fusionner mes favoris » ou « Continuer sans fusionner pour le moment ».
5. En cas de report, les favoris locaux restent visibles sur `/favoris`, même connecté, et l'action « Fusionner maintenant » est disponible.
6. `POST /api/favoris/fusion` est protégé par authentification. Le serveur vérifie les types/identifiants, ignore les contenus absents/suspendus, déduplique et utilise `$setOnInsert`. Les annonces fusionnées sont aussi synchronisées dans `User.favoris` pour compatibilité.

**Limite assumée :** avant fusion, les favoris ne sont pas synchronisés entre appareils. Ils peuvent être perdus si les données locales du navigateur sont effacées. Aucun compte invité serveur n'est créé.

## 3. Réglages par métier

| Espace | Réglages disponibles | Écrans opérationnels conservés séparément |
|---|---|---|
| Boutique | Identité, description, contacts, pays/ville/quartier/adresse, horaires hebdomadaires | Catalogue, livraison/paiement au niveau de chaque produit, commandes, vitrine |
| Restaurant | Identité, description, contacts, localisation, horaires, service sur place, commandes à emporter | Menu/plats, options de livraison/paiement au niveau des plats, commandes, réservations |
| Hôtel | Identité, slogan, description/histoire, contact, localisation détaillée, check-in/check-out, accueil 24 h/24, politiques de séjour, services, équipements | Hébergements, unités, disponibilités, tarifs, réservations |
| Livreur indépendant | Zones, transport, tarif de base, supplément/km, distance incluse, disponibilité | Missions, retrait, remise, historique |
| Agence | Nom, description, téléphone, zones, tarif de base, supplément/km, distance incluse | Membres, invitations, rattachements, affectations et missions |

`/pro/parametres` permet de sélectionner l'espace actif. L'identifiant `espaceId` et le type sont conservés dans l'URL et le stockage local. L'enregistrement utilise uniquement l'endpoint `/moi` correspondant au métier.

Les nouveaux champs boutique `contact` et `horaires` et restaurant `contact` sont persistés dans les modèles. Les validations partagées contrôlent les e-mails, téléphones, heures et jours uniques. Les jours non configurés restent vides ; aucune plage horaire fictive n'est préremplie. Les informations pratiques et tarifs configurés sont exposés dans les vitrines et profils publics.

## 4. Vérifications du complément

- Tests serveur : **75 réussis, 0 échec**.
- Syntaxe JavaScript serveur : **158 fichiers** contrôlés sans erreur.
- Transpilation syntaxique : **9 fichiers TS/TSX modifiés** sans erreur de syntaxe.
- Build complet TypeScript/Vite : bloqué par l'absence de `vite/client`, `vite` et `@vitejs/plugin-react`.
- MongoDB/replica set et E2E navigateur : non disponibles dans cet environnement, donc non exécutés.

Le complément est intégré, mais ces contrôles d'intégration restent obligatoires avant une clôture technique définitive du chantier 11.
