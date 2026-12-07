# Chantier 10 — Audit d'alignement du front-end sur le référentiel maître

**Date :** 6 décembre 2026  
**Périmètre :** catalogue boutique/restaurant, fiches publiques, panier/checkout, confirmation de commande, suivi de livraison, commandes professionnelles et opérations livreur/agence.  
**Références :** `LOKA_REFERENTIEL_MAITRE_UX_FONCTIONNEL_V1.md`, sections 0.2, 4.5, 4.6, 7.1 à 7.4, 8.3, 8.4, 8.6, 13 à 15 et 21.

## 1. Contrat UX appliqué

Le front-end parle en intentions métier et non en endpoints ou modèles. Les états affichés restent ceux confirmés par le serveur. Le prix de l'article, les frais de livraison, le mode de paiement, le statut de paiement et le statut de livraison sont des informations distinctes. Une commande multi-établissements doit conserver le lien entre chaque établissement, sa sous-commande et son devis. Les écrans restent utilisables sur mobile et les animations respectent `prefers-reduced-motion`.

## 2. Écrans et parcours contrôlés

### 2.1 Catalogue boutique — `/pro/catalogue`

**Intention :** permettre à la boutique de présenter un produit avec des conditions commerciales compréhensibles.  
**Résultat attendu :** une fiche enregistrée avec son prix et ses capacités de livraison/paiement clairement définies.

Le formulaire distingue désormais :
- « Ce produit peut être livré » ;
- « Livraison gratuite (vous prenez les frais en charge) » ;
- « Paiement en espèces possible à la livraison ».

Les deux dernières options sont désactivées si la livraison est désactivée et leurs valeurs sont remises à `false` lorsque le vendeur retire la possibilité de livraison. Le backend garde la validation d'autorité.

**Lien :** la fiche alimente les cartes de vitrine, le détail public, le panier et le checkout.  
**Copywriting :** vocabulaire produit/boutique, sans exposer les noms de champs techniques.

### 2.2 Carte restaurant — `/pro/catalogue`

**Intention :** permettre au restaurant de présenter sa carte et les conditions de remise des plats.  
**Résultat attendu :** un plat qui indique s'il est livrable, si la livraison est prise en charge et si les espèces peuvent être reçues à la livraison.

Les mêmes trois choix métier sont présents dans le formulaire de création de plat. Ils sont conditionnés par la possibilité de livraison. L'hôtel conserve son formulaire d'hébergement et ne reçoit pas les options de livraison d'un plat.

### 2.3 Espaces livreur et agence dans le gestionnaire de catalogue

Le gestionnaire de catalogue ne traite plus les espaces `livraison` et `agence_livraison` comme s'il s'agissait d'hôtels. Ces profils sont orientés vers `/pro/livraisons`, qui correspond à leurs opérations. Les types d'espaces restent distincts.

### 2.4 Fiches publiques — produit et vitrine

**Intention :** permettre au client de comprendre l'offre avant l'ajout au panier.  
**Résultat attendu :** prix de l'article et informations de livraison/paiement présentés séparément.

Les cartes de vitrine, la vue rapide et la page publique produit reprennent les informations de livraison. La vue rapide indique explicitement « Paiement sur Loka uniquement » lorsque les espèces ne sont pas autorisées, afin de ne pas suggérer un paiement cash indisponible.

### 2.5 Panier et checkout — `/panier` puis `/checkout`

**Intention :** vérifier les articles, choisir comment les recevoir et confirmer le moyen de paiement.  
**Résultat attendu :** montant dû connu, devis valides par établissement, et choix de paiement conforme aux règles métier.

Le checkout :
- relit prix et paramètres commerciaux auprès du serveur pour chaque article ;
- bloque la validation si un article ne peut pas être vérifié ;
- propose la livraison seulement si tous les articles du panier la permettent ;
- demande une destination exploitable et un devis distinct par établissement ;
- ne présente pas un devis expiré comme valide ;
- affiche les frais de livraison à la charge du client séparément du sous-total ;
- applique la gratuité au groupe d'un établissement seulement si tous ses articles sont gratuits ;
- explique le cas mixte au sein d'un même établissement ;
- propose les espèces seulement pour une livraison et si tous les articles livrés l'autorisent ;
- conserve « Payer sur Loka » comme choix disponible ;
- affiche une confirmation serveur/webhook pour le paiement Loka et une confirmation de commande avec paiement à la livraison pour les espèces.

En cas d'échec de vérification catalogue, le client reçoit un lien explicite vers le panier pour retirer ou remplacer les articles non vérifiables. Aucun bouton générique de rafraîchissement n'est proposé comme solution métier.

### 2.6 Confirmation après paiement

Le retour de confirmation conserve maintenant la liste complète des commandes produites. Pour un panier multi-établissements, chaque sous-commande possède son propre lien de suivi. Le front-end ne redirige plus uniquement vers la première sous-commande, ce qui masquait les autres établissements au client.

### 2.7 Détail commande — `/commande/:id`

**Intention :** comprendre l'avancement de la commande et l'état de son règlement.  
**Résultat attendu :** progression commerciale distincte du paiement.

L'écran distingue « Payé sur Loka », « À régler en espèces à la livraison » et « Espèces encaissées par le livreur ». Lorsque le reçu est confirmé, sa référence, son montant et sa date sont affichés. Le lien vers le suivi de livraison reste séparé de l'état de paiement.

### 2.8 Suivi livraison — `/livraison/:id`

**Intention :** comprendre où en est la remise et quelles actions restent nécessaires.  
**Résultat attendu :** état de mission, adresses, codes de remise/retrait selon les droits, identité du livreur, montant à encaisser et reçu éventuel.

Pour le livreur, la remise espèces exige le code du destinataire, la saisie du montant reçu et une confirmation explicite. Le client et le vendeur voient le mode de paiement et le statut associé. Le reçu est affiché après confirmation serveur.

### 2.9 Mission groupée — `/pro/livraisons`

**Intention :** traiter chaque retrait et chaque remise dans l'ordre de la tournée.  
**Résultat attendu :** chaque arrêt garde son lien avec la commande correspondante et son éventuel montant à encaisser.

Pour un arrêt de remise en espèces, le livreur saisit le montant, confirme la réception et valide le code de remise dans la même action. Le serveur contrôle le montant exact pour chaque commande.

### 2.10 Commandes professionnelles — `/pro/commandes`

**Intention :** permettre au vendeur de traiter les commandes et de distinguer paiement et préparation.  
**Résultat attendu :** le professionnel voit si le paiement est en attente, réglé sur Loka, ou encaissé en espèces avec reçu.

Les statuts de paiement ne remplacent pas le statut de préparation/remise. Les actions de progression restent soumises aux transitions autorisées par le backend.

## 3. Langage de mouvement et états

Les classes de mouvement déjà utilisées (`motion-enter`, `motion-success`, `motion-status`) assurent une entrée courte, un retour de succès et une transition de statut. Les règles globales `prefers-reduced-motion` désactivent ces animations lorsque la personne le demande. Le mouvement ne remplace jamais le libellé de statut ni la confirmation serveur.

Les états à préserver dans ces écrans sont : chargement, panier vide, article non vérifiable, prestataire indisponible, devis à calculer/expiré, commande en attente, paiement confirmé, espèces à encaisser, espèces confirmées, livraison en cours, remise terminée et erreur avec possibilité de reprise.

## 4. Corrections effectuées dans cette passe

- Ajout du choix « article livrable » dans les formulaires boutique et restaurant.
- Désactivation cohérente des options gratuité/espèces lorsque la livraison est impossible.
- Séparation du rendu catalogue des espaces boutique, restaurant, hôtel, livreur et agence.
- Correction du libellé de paiement dans la vue rapide produit.
- Explication du panier mixte uniquement lorsqu'un même établissement contient des articles gratuits et payants.
- Conservation et affichage de toutes les sous-commandes après confirmation, en paiement Loka comme en espèces.
- Retour explicite vers le panier lorsque les métadonnées d'un article ne peuvent pas être vérifiées.
- Ajout d'une présentation responsive des sous-commandes confirmées.
- Passage de la matérialisation d'une commande espèces dans une transaction MongoDB englobant commandes, demandes de livraison, conversion du stock réservé en stock vendu et consommation des devis. Les notifications sont envoyées après commit et restent non bloquantes.
- Nettoyage des réservations de stock et de devis côté appelant en cas d'échec de la transaction.

## 5. Limites et validations restantes

- Le parcours ne dispose pas encore d'un vrai test navigateur/E2E dans cet environnement.
- Le build complet Vite/TypeScript n'a pas pu être exécuté : les dépendances frontend ne sont pas installées et l'installation a expiré.
- La transaction MongoDB ajoutée pour la création espèces doit être exercée sur un replica set réel.
- La règle de rapprochement/reversement des espèces du livreur ou de l'agence vers le vendeur reste ouverte au niveau financier (référentiel, section 21.6).
- Le calcul de distance est encore une distance GPS directe et non une distance routière ; le GPS livreur temps réel et l'ETA restent hors périmètre réalisé.

## 6. Décision

L'alignement du front-end sur le référentiel pour le périmètre du chantier 10 a été renforcé et documenté. Cela ne vaut pas clôture globale du chantier : les contrôles d'intégration MongoDB, FedaPay, build et navigateur restent nécessaires avant de déclarer la clôture réelle et d'ouvrir le chantier 11.
