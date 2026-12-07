# Changelog V18
- Messagerie : recherche, états vides et erreurs plus sûres.
- Espaces : exclusion des espaces sans ID réel et navigation professionnelle adaptée.
- Catalogue : choix de l'espace, ajout de plats et de chambres, médias photos/vidéos.
- Vitrine : choix d'établissement et contrôles de couleurs étendus.
- Commandes : filtres métier et espace.
- Finances : configuration complète du moyen de versement et activation séparée.
- Abonnements : état sans espace et stabilisation du chargement du statut.
- Annonces : publication photo/vidéo, gestion, édition, suppression, vues et expiration.
- Découverte : rails par métier, promotions et annuaires publics, dont agences de livraison.
- Paramètres : routes documentaires explicites et déconnexion corrigée.
- Validation : syntaxe Node et transpilation syntaxique frontend vérifiées; build complet/E2E non exécutés.

## 6 décembre 2026 — Chantier 10, complément de sécurisation
- Rattachement des demandes aux missions groupées rendu transactionnel MongoDB.
- Arrêts de mission reliés explicitement à leur demande de livraison.
- Suppression de l'affectation livreur/agence fournie arbitrairement à la création d'une mission groupée.
- Validation et normalisation des arrêts initiaux (type, ordre, ville, détails, coordonnées, limites).
- Tests serveur : 28/28 réussis ; syntaxe JS serveur : 152 fichiers sans erreur.
- Chantier 10 maintenu ouvert : checkout/devis, orchestration groupée, cash, remboursement livraison et tests E2E restent bloquants.

## 2026-12-06 — Chantier 10 livraison : checkout devis GPS et missions groupées

- Ajout de coordonnées GPS confirmées pour les points de départ Boutique/Restaurant et capture depuis l'espace professionnel.
- Ajout des endpoints d'options prestataires et de devis serveur à usage unique, liés au client, à l'établissement, au prestataire et à la destination.
- Le checkout demande un devis par établissement livré ; le backend ignore tout montant de livraison fourni par le navigateur, réserve le devis pour la transaction et le consomme après webhook.
- Ajout de l'affectation prestataire choisie par le client après paiement, avec repli vers une demande à réaffecter si le prestataire devient indisponible.
- Orchestration de missions groupées : rattachement transactionnel, allocations de frais, affectation agence/livreur, acceptation/refus, progression séquentielle avec OTP, ledger idempotent et annulation avant démarrage.
- Protection anti-oracle OTP et blocage des traitements individuels sur demandes intégrées à une mission groupée.
- Synchronisation des remboursements intégraux avec les livraisons non démarrées ; les cas après retrait sont signalés et bloquent la progression jusqu'à résolution manuelle.
- Tests serveur : 47/47 ; syntaxe JS serveur : 153 fichiers ; transpilation TSX ciblée : 6 fichiers.
- Statut conservé : EN COURS / NON CLÔTURÉ ; distance routière/GPS live, encaissement espèces, allocation des remboursements livraison et validations MongoDB/FedaPay/navigateur restent ouverts.

## 2026-12-06 — Chantier 10 : règles de livraison gratuite et paiement à la livraison
- Ajout des paramètres `livraisonGratuite` et `paiementALaLivraisonPossible` aux produits et plats, avec contrôles de création/modification.
- Ajout de l'affichage du prix, de la livraison gratuite/payante et de la possibilité de paiement espèces sur les cartes produit/vitrine.
- Le checkout rafraîchit les conditions commerciales depuis des endpoints serveur dédiés avant de présenter les options.
- La gratuité des frais est calculée par le serveur : elle s'applique au groupe d'un établissement uniquement si tous ses articles sont éligibles.
- Ajout du choix global de paiement « Payer sur Loka » ou « Payer en espèces à la livraison » ; le choix espèces est validé côté serveur pour chaque article du panier livré.
- Ajout de la création de commandes espèces sans transaction FedaPay, du calcul serveur du montant à encaisser et de la réservation/consommation des devis.
- Confirmation espèces liée à la validation du code de remise, avec reçu référencé et synchronisation commande/demande dans une transaction MongoDB, y compris pour les missions groupées.
- Ajout de l'affichage du statut et du reçu sur le suivi de livraison, la commande client et l'espace professionnel ; notification du vendeur après encaissement.
- Référentiel maître et Core Commerce V1 complétés avec les règles métier validées.
- Tests serveur : 56/56 ; syntaxe JS serveur : 153 fichiers ; transpilation syntaxique TSX ciblée : 13 fichiers.
- Chantier 10 toujours EN COURS / NON CLÔTURÉ : build complet, MongoDB/FedaPay sandbox, E2E navigateur, rapprochement des espèces, remboursements partiels, GPS routier/live restent à valider ou spécifier.

## 2026-12-06 — Chantier 10 : alignement UX/UI et transaction de création espèces
- Les formulaires boutique et restaurant distinguent maintenant article livrable, livraison gratuite et espèces possibles à la livraison ; les options dépendantes sont désactivées si la livraison est impossible.
- Le gestionnaire catalogue oriente livreurs et agences vers leurs opérations propres au lieu de les traiter comme des hôtels.
- Le checkout précise les cas mixtes par établissement, propose un retour vers le panier si une fiche ne peut être vérifiée et conserve tous les liens de sous-commandes après confirmation multi-établissements.
- La création des commandes espèces, des demandes de livraison, la consommation des devis et le passage du stock réservé au stock vendu sont regroupés dans une transaction MongoDB ; les notifications sont hors transaction.
- Rapport d'alignement détaillé ajouté : `CHANTIER_10_FRONTEND_REFERENTIEL_AUDIT.md`.
- Vérifications locales : 56 tests serveur réussis ; 153 fichiers JS serveur sans erreur de syntaxe ; 90 fichiers frontend TS/TSX sans erreur de transpilation syntaxique.
- Build complet, tests MongoDB replica set, FedaPay sandbox et E2E navigateur non exécutés : chantier 10 maintenu EN COURS / NON CLÔTURÉ.

## Chantier 11 — Consolidation espaces, centre personnel et favoris

- Navigation publique, personnelle et professionnelle réorganisée, avec version mobile et suppression du CTA flottant omniprésent.
- Sélecteur d'espace professionnel actif ; contexte `espaceId`/`espaceType` conservé sur les parcours contextualisés ; navigation conditionnée par le métier.
- Centre personnel `/app` et alias `/activites`, alimenté par les commandes, réservations, livraisons client, conversations, annonces et notifications backend.
- Pages client `/mes-commandes`, `/mes-reservations` et `/mes-livraisons`.
- Historique de livraison client dédié et filtré côté serveur sur `req.user._id`.
- Favoris polymorphes persistants pour annonce, produit, boutique, restaurant, hôtel, livreur et agence ; compatibilité avec l'ancien champ `User.favoris`.
- Page `/favoris`, bouton réutilisable, vérification de statut et retrait idempotent.
- Page `/notifications` avec marquage individuel et global.
- Profils publics livreur/agence ; correction des destinations d'annuaire et des résultats de recherche (y compris agences, livreurs et plats).
- Distinction visuelle de l'espace agence dans Mes espaces.
- Tests ajoutés pour les contrats du chantier 11 ; validation d'intégration frontend/MongoDB/E2E à poursuivre.


## Complément chantier 11 — favoris invités et réglages métier

- Ajout des favoris visiteurs dans le stockage local, avec déduplication et plafond de 100 références.
- Ajout de la page favoris accessible sans connexion et d'une prévisualisation publique sans incrément de vues.
- Après connexion, proposition explicite de fusion additive ; aucune entrée existante du compte n'est écrasée.
- Ajout de l'API authentifiée `POST /api/favoris/fusion` avec validation des références et compatibilité du champ historique `User.favoris`.
- Refonte de `/pro/parametres` : séparation compte personnel / espace actif et formulaires différenciés boutique, restaurant, hôtel, livreur et agence.
- Ajout des contacts et horaires persistés pour boutique, des contacts persistés pour restaurant, et validations serveur partagées pour horaires et coordonnées.

## 2026-12-07 — Chantier 11 : corrections du build frontend
- Ajout des imports `Heart` manquants dans les templates boutique Float Form et Orbit Glass.
- Suppression des fonctions de fusion des favoris dupliquées par erreur dans `ForgotPasswordPage` ; elles restent dans `AuthPage`.
- Ajout des libellés de secours pour les types de notifications dans `NotificationsPage`.
- Build relancé mais bloqué avant le typecheck par l'absence des dépendances Vite (`vite/client`, `vite`, `@vitejs/plugin-react`) ; tentative d'installation npm expirée. Voir `docs/chantiers/CHANTIER_11_CORRECTIONS_BUILD_2026-12-07.md`.
