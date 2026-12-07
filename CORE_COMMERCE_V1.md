# Loka — Core Commerce V1

## Objectif
Brancher le parcours commerce réel sur le moteur paiement existant, sans créer de faux succès côté frontend et en distinguant le paiement produit, les frais de livraison et l'accomplissement de la livraison.

## Parcours pris en charge dans le code
- Panier alimenté par des identifiants métier réels (`produitId`, `boutiqueId`, `restaurantId`, `platId`).
- Vérification serveur des prix et des paramètres de livraison/paiement de chaque produit ou plat avant le checkout.
- Affichage séparé du prix produit, de la livraison gratuite/payante et de la possibilité de paiement espèces à la livraison.
- Devis de livraison serveur par établissement, lié au client, à l'établissement, au prestataire et à la destination.
- Frais de livraison gratuits pour le client uniquement si tous les articles du groupe établissement portent le paramètre `livraisonGratuite`; dans un groupe mixte, les frais restent à la charge du client.
- Paiement sur Loka via FedaPay, confirmé par webhook avant matérialisation de la commande.
- Paiement espèces à la livraison si et seulement si tous les articles livrés du panier l'autorisent. La commande est enregistrée sans transaction FedaPay et le montant à encaisser est calculé par le serveur. La matérialisation des commandes, demandes de livraison, consommation des devis et passage du stock réservé au stock vendu est atomique dans une transaction MongoDB.
- Confirmation du code de remise et de l'encaissement espèces dans la même transaction MongoDB, en livraison simple comme en arrêt de mission groupée.
- Reçu d'encaissement avec référence, montant, livreur et date, conservé sur la demande de livraison et sur la commande.
- Le statut du paiement reste distinct du statut de la commande et de la livraison.

## Règles de vérité
- Le navigateur ne fait autorité ni pour le prix, ni pour la gratuité de livraison, ni pour l'éligibilité au paiement espèces.
- Le paiement sur Loka reste proposé même lorsqu'un article autorise les espèces à la livraison.
- Le paiement espèces n'est pas représenté par une fausse transaction FedaPay.
- Une remise en espèces ne peut être finalisée sans le code du client, la confirmation explicite du livreur et le montant exact calculé côté serveur.

## Réserves non clôturées
- Le rapprochement et le reversement des espèces collectées par un livreur ou une agence au vendeur doivent être spécifiés avant toute écriture ledger.
- Les remboursements partiels de frais de livraison nécessitent une règle d'allocation métier.
- Les tests MongoDB, FedaPay sandbox, navigateur et E2E restent à exécuter dans un environnement équipé.
- Le build frontend complet n'a pas pu être exécuté faute des dépendances Vite dans l'environnement courant.
- La distance routière et le GPS live/ETA restent distincts du devis GPS direct actuellement implémenté.
