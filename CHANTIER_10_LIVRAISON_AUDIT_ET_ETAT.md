# Loka V18 — Chantier 10 : Livraison, checkout et paiement à la livraison

**État : EN COURS — NON CLÔTURÉ.**  
**Base :** archive cumulative `Loka_V18_Chantier_10_Livraison_Avancement_Controle.zip`, reprise et modifiée dans cette livraison.  
**Date de cette mise à jour :** 6 décembre 2026.

## 1. Décision métier intégrée

Le paiement « à la livraison » n'impose pas le paiement en espèces. Pour tout produit ou plat qui autorise le paiement à la livraison, le client doit pouvoir choisir au checkout :

1. **Payer sur Loka** : règlement immédiat par la plateforme avant livraison ; la commande n'est matérialisée qu'après confirmation serveur/webhook FedaPay.
2. **Payer en espèces à la livraison** : la commande est enregistrée sans transaction FedaPay ; le livreur confirme le montant reçu au même moment que la validation de la remise.

Le paiement sur Loka reste une option même si les espèces sont autorisées. Le client n'est jamais forcé d'utiliser les espèces.

La gratuité de livraison est une information séparée du moyen de paiement. La carte produit affiche le prix de l'article et l'un des états : livraison gratuite, livraison payante ou sans livraison.

## 2. Paramètres catalogue ajoutés

Les modèles `Produit` et `Plat` disposent maintenant de trois informations commerciales utilisées par le checkout :

- `livraisonPossible` : indique si l'article peut être livré ;
- `livraisonGratuite` : indique si l'établissement prend en charge les frais de livraison pour cet article ;
- `paiementALaLivraisonPossible` : indique si le client peut régler en espèces à la livraison.

Les formulaires professionnels de création de produit et de plat permettent de configurer la livraison possible, la gratuité et le paiement espèces. Les options dépendantes sont désactivées côté interface si la livraison est impossible ; le serveur normalise également la gratuité à `false` dans ce cas. Les espaces livreur et agence sont dirigés vers leurs opérations propres et ne sont pas rendus comme des espaces hôteliers.

Les cartes de vitrine affichent le prix et les mentions de livraison/paiement. La fiche produit publique affiche les mêmes informations.

### Règle de panier mixte

Pour un groupe d'articles provenant d'un même établissement, les frais de livraison sont intégralement pris en charge par l'établissement seulement si **tous** les articles de ce groupe sont marqués `livraisonGratuite`. Si le groupe contient des articles gratuits et payants, le client paie les frais du groupe. Le checkout l'explique avant validation.

Pour un panier multi-établissements, chaque établissement conserve son propre devis et sa propre sous-commande.

## 3. Vérification catalogue au checkout

Le checkout ne se contente plus des informations conservées localement dans le panier. Il rafraîchit depuis le serveur les données commerciales de chaque produit/plat via :

- `GET /api/produits/:id/checkout`
- `GET /api/plats/:id/checkout`

Ces endpoints retournent le prix courant et les trois paramètres commerciaux sans incrémenter le compteur de vues produit. Si un article ne peut pas être vérifié, le checkout bloque la commande jusqu'à actualisation/retrait de l'article. Si un article ne peut pas être livré, le mode livraison est désactivé, mais le retrait et le paiement sur Loka restent possibles.

Le backend relit de toute façon les fiches catalogue au moment de l'initialisation : les valeurs du navigateur ne font jamais autorité.

## 4. Paiement sur Loka

Le parcours plateforme reste le parcours FedaPay existant :

1. Le checkout construit le contexte de commande.
2. Le backend vérifie les articles, les stocks, les devis et les montants.
3. Le backend crée la transaction et le lien FedaPay.
4. Le webhook confirme ou refuse le paiement.
5. La commande est matérialisée côté serveur après confirmation.
6. Le statut commande est enregistré `modePaiementCommande: loka`, `paiementStatut: payé`.
7. La livraison suit son propre cycle, avec OTP de retrait et de remise.

Les commandes boutique, restaurant et panier multi issues du webhook portent maintenant explicitement leur mode et leur statut de paiement.

## 5. Paiement espèces à la livraison

### 5.1 Éligibilité

Le choix espèces n'est proposé que si :

- le client a choisi une livraison effective ;
- tous les articles livrés du panier portent `paiementALaLivraisonPossible: true` dans la base de données ;
- tous les devis de livraison requis sont valides.

Le choix est global au panier. Si un seul article du panier livré n'autorise pas les espèces, le panier complet doit être payé sur Loka.

Le backend refuse toute demande espèces qui ne respecte pas ces conditions, même si le navigateur a affiché l'option.

### 5.2 Montant à encaisser

Le montant est calculé côté serveur :

`montant à encaisser = sous-total des articles + part des frais de livraison à la charge du client`

Ainsi :
- livraison gratuite : le livreur encaisse le sous-total produit ;
- livraison payante : le livreur encaisse le sous-total et la part de livraison due par le client ;
- livraison prise en charge par l'établissement : le client ne paie pas ces frais au livreur.

Aucun montant transmis par le navigateur n'est utilisé comme montant de référence.

### 5.3 Création de commande

Le mode espèces crée la commande et la demande de livraison sans créer de transaction FedaPay fictive. La création des sous-commandes, des demandes de livraison, la conversion du stock réservé en stock vendu et la consommation des devis sont maintenant regroupées dans une transaction MongoDB. En cas d'échec, la transaction est annulée ; le contrôleur libère ensuite les réservations de stock et remet les devis réservés à disposition. Les notifications sont émises après commit et ne peuvent pas annuler une commande déjà enregistrée. Les commandes portent `modePaiementCommande: especes` et `paiementStatut: a_la_livraison`.

Le stock est réservé selon le même mécanisme serveur que le checkout, puis confirmé à la matérialisation de la commande.

### 5.4 Confirmation par le livreur — livraison simple

Au point de remise, le livreur doit :

1. saisir le code de remise communiqué par le client ;
2. saisir le montant effectivement reçu ;
3. cocher la confirmation explicite de réception des espèces ;
4. valider une seule action qui confirme la remise et le paiement.

Le serveur compare le montant saisi au `montantAEncaisser` calculé. Un montant différent, une absence de confirmation ou un code invalide bloque la validation.

La demande de livraison et la commande sont mises à jour dans une même transaction MongoDB. Le reçu porte une référence unique, le montant, l'identité du livreur et la date. Le statut devient `collecte_confirmee`. La matérialisation initiale des commandes espèces utilise également une transaction qui englobe commandes, demandes, stock vendu et consommation des devis.

### 5.5 Confirmation par le livreur — mission groupée

La même règle est appliquée à chaque arrêt de remise d'une mission groupée : le code de remise, le montant exact et la confirmation explicite des espèces sont exigés. La demande et la commande correspondantes sont synchronisées dans la transaction MongoDB de validation de l'arrêt.

### 5.6 Visibilité

Le reçu et le statut de paiement sont enregistrés sur la demande de livraison et sur la commande. Le client voit le reçu dans le suivi et dans la page de commande. Le vendeur reçoit une notification d'encaissement et voit le statut et la référence du reçu dans ses commandes. Les livreurs voient le montant à encaisser avant la remise.

## 6. Séparation paiement / livraison

Les statuts restent distincts :

- Loka : paiement confirmé avant la livraison ; le livreur n'encaisse rien.
- Espèces : paiement en attente jusqu'à la remise ; la livraison et le paiement sont confirmés ensemble par le livreur.

Le fait qu'une commande soit livrée ne suffit donc pas à déclarer un paiement espèces confirmé. Le code de remise seul ne suffit pas non plus.

## 7. Tests exécutés

### 7.1 Tests serveur

Commande :

```bash
node --test server/tests/*.test.js
```

Résultat : **56 tests réussis, 0 échec**.

Les tests ajoutés couvrent notamment :
- éligibilité espèces seulement si tous les articles livrés l'autorisent ;
- gratuité seulement si tous les articles du groupe sont gratuits ;
- calcul du montant exact à encaisser ;
- confirmation obligatoire des espèces en livraison simple et en mission groupée ;
- reçu persisté sur demande et commande ;
- choix de paiement sur Loka toujours disponible ;
- vérification catalogue au checkout ;
- affichage des statuts et reçus côté client et professionnel.

### 7.2 Syntaxe serveur

- 153 fichiers JavaScript serveur contrôlés avec `node --check`.
- 0 erreur de syntaxe.

### 7.3 Transpilation syntaxique frontend

- 90 fichiers TS/TSX de `client/src` contrôlés avec le compilateur TypeScript global via `transpileModule`.
- 0 erreur de syntaxe/transpilation.
- Ce contrôle n'est pas un contrôle complet des types ni un build Vite.
- Le rapport d'alignement écran par écran est disponible dans `CHANTIER_10_FRONTEND_REFERENTIEL_AUDIT.md`.

### 7.4 Build complet

Le build `tsc -b` a été tenté. Il est bloqué par l'absence de dépendances frontend :

- `vite/client` introuvable ;
- module `vite` introuvable ;
- module `@vitejs/plugin-react` introuvable.

Deux tentatives d'installation npm n'ont pas abouti dans l'environnement courant (expiration). Aucun build complet n'est donc déclaré réussi.

## 8. Audit d'alignement du front-end

Le front-end a été repris selon les fiches de parcours du référentiel maître : catalogue boutique/restaurant, affichage public, checkout, confirmation multi-établissements, détail commande, suivi livraison, missions groupées et commandes professionnelles. Les règles d'état, le copywriting et les liens entre écrans sont détaillés dans `CHANTIER_10_FRONTEND_REFERENTIEL_AUDIT.md`. Les classes de mouvement existantes restent courtes et respectent `prefers-reduced-motion`.

## 9. Réserves qui empêchent encore la clôture réelle

1. **Build frontend :** les dépendances Vite ne sont pas installées ; le build TypeScript/Vite complet n'a pas pu être produit.
2. **MongoDB :** aucun serveur `mongod` ni base de test n'est disponible ici. Les transactions MongoDB ajoutées pour la remise espèces simple et groupée n'ont pas pu être exercées sur un replica set réel.
3. **FedaPay :** aucun paiement sandbox réel ni webhook de test n'a pu être exécuté dans cet environnement.
4. **Navigateur/E2E :** Chromium est présent, mais le frontend ne peut pas être construit et les dépendances backend ne sont pas installées ; aucun parcours applicatif complet ne peut donc être lancé dans ce contexte.
5. **Rapprochement des espèces :** le reçu et l'état payé sont enregistrés et visibles. La règle de reversement des espèces collectées par le livreur ou l'agence au vendeur (délais, bénéficiaire, preuve de remise, écarts, litiges) doit être spécifiée avant toute écriture ledger ou clôture financière.
6. **Remboursements partiels :** les règles d'allocation des remboursements partiels aux frais de livraison et aux sous-commandes d'un panier multi doivent être définies.
7. **GPS :** le devis utilise encore une distance GPS directe, pas une distance routière. Le GPS livreur en temps réel et l'ETA ne sont pas implémentés.
8. **Données historiques :** les anciens tarifs de livraison déjà stockés n'ont pas été migrés automatiquement ; aucune conversion arbitraire n'a été appliquée.

## 10. Décision de chantier

**CHANTIER 10 : EN COURS — NON CLÔTURÉ.**

Le comportement demandé pour l'affichage livraison gratuite/payante, le choix Loka/espèces et la confirmation du paiement espèces par le livreur est maintenant implémenté dans le code et couvert par les tests serveur disponibles. Il serait toutefois incorrect de déclarer le chantier globalement clôturé sans build complet, tests MongoDB/FedaPay/navigateur et règle de rapprochement des espèces.

Le chantier suivant ne doit pas commencer avant la levée des réserves de clôture.
