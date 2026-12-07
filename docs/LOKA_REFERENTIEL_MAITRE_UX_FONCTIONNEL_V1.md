# LOKA --- Référentiel maître de construction fonctionnelle UX/UI

## Parcours, pages, intentions, résultats, navigation et copywriting

**Version de travail : 1.0 --- 18 novembre 2026**\
**Base étudiée :** `loka-consolidation-fonctionnelle-v18.zip` et
document maître UX/UI/Architecture fonctionnelle fourni séparément.\
**Statut :** référentiel de conception fonctionnelle à valider avant la
refonte graphique et motion design.

------------------------------------------------------------------------

# 0. Objet, portée et règle de lecture

Ce document fixe ce que chaque page de Loka doit permettre à une
personne de comprendre et d'accomplir. Il décrit les utilisateurs, leurs
intentions, les entrées et sorties de chaque page, les informations
utiles, les actions, les liens de navigation, les textes à employer et
les comportements attendus.

Ce document **n'est pas encore une charte graphique finale**. Il définit
la fonction et l'expérience à construire avant de décider précisément du
logo, des palettes finales, des animations détaillées, des états de
chargement illustrés et des finitions visuelles.

L'ordre de conception est volontaire :

1.  acteurs et intentions ;
2.  parcours de bout en bout ;
3.  architecture de pages ;
4.  contrat fonctionnel de chaque page ;
5.  liens et transitions entre pages ;
6.  copywriting ;
7.  seulement ensuite : direction artistique, composants détaillés,
    motion design et états visuels.

## 0.1 Sources et niveau de certitude

### Éléments directement constatés dans l'archive Loka V18

Le README de l'archive identifie un snapshot frontend/backend Loka.
L'audit V18 précise que cette livraison consolide des fonctions métier
mais ne constitue pas une certification de production. Il indique
notamment : - messagerie avec recherche et états vides ; - espaces
professionnels réellement détectés et navigation filtrée selon les
activités ; - gestion multi-activité du catalogue (produits boutique,
plats restaurant, types de chambres hôtel) ; - constructeur de vitrine
pour boutique, restaurant et hôtel ; - publication et gestion
d'annonces, expiration, médias et vidéo sous conditions ; - rails de
découverte distincts et annuaires ; - panier conservant articles et
quantités ; - absence volontaire de tarif de livraison fictif au
checkout ; - points restant à valider dans un environnement complet,
dont le calcul des frais de livraison, les textes juridiques définitifs,
les parcours réels de paiement et les uploads.

Le routeur frontend réellement présent déclare notamment : accueil,
recherche, annuaires, annonces, détails annonce/produit, vitrines
boutique/restaurant/hôtel, authentification et récupération de compte,
profil, mon espace, mes annonces, messagerie, panier, checkout,
commande, livraison, réservations restaurant/hôtel et plusieurs espaces
professionnels.

### Éléments issus du document maître fourni

Le document maître est intitulé **« ProxiConnect --- Document maître
UX/UI & Architecture fonctionnelle »**. Il formule une architecture
produit complète : modèle mental Découvrir → Consulter →
Contacter/Acheter/Réserver → Payer → Suivre → Terminer →
Évaluer/Partager ; profils visiteur, client, vendeur occasionnel,
boutique, restaurant, hôtel, livreur indépendant, agence et
administrateur ; chat universel ; livraison groupée ; finances
centralisées ; partage ; Storefront Builder ; design system ; motion ;
états universels ; mobile-first ; brouillons et continuité.

Le document porte le nom ProxiConnect, alors que le dépôt étudié est
Loka. Le présent référentiel reprend ses exigences fonctionnelles
lorsqu'elles correspondent au produit Loka, mais **ne prétend pas que le
changement de nom ou l'équivalence de marque a été formellement
validé**. La marque affichée dans ce document reste Loka, conformément
au dépôt.

### Décisions de conception proposées

Lorsqu'une page, un parcours ou un comportement n'existe pas encore dans
l'archive, il est décrit comme une **cible à construire**, et non comme
une fonctionnalité déjà opérationnelle. Les décisions proposées sont
identifiées par « Cible » ou « À confirmer ».

## 0.2 Principes non négociables

-   L'utilisateur pense en intentions, jamais en endpoints, modèles ou
    modules backend.
-   Une personne peut cumuler plusieurs rôles sous un même compte.
-   Être connecté ne signifie pas être professionnel.
-   La vitrine est une destination publique, pas un passage obligatoire.
-   Une boutique, un restaurant et un hôtel ont des besoins et des
    langages propres.
-   Un livreur indépendant et une agence sont deux acteurs différents.
-   Une action conserve son contexte : produit, annonce, établissement,
    réservation, commande, mission ou conversation.
-   Le paiement et l'accomplissement métier sont deux réalités
    distinctes.
-   Les états visibles doivent refléter les états réels du système ; le
    frontend ne les invente pas.
-   Une erreur ne doit pas faire perdre un brouillon ou une saisie.
-   Le mobile est une expérience de première classe.
-   Une page ne doit pas exposer au public les termes internes du
    backend.
-   Aucun bouton sans action explicite et utile.
-   Pas de bouton « Actualiser » comme solution générique aux problèmes
    de données.
-   Pas de faux tarif, de fausse disponibilité, de faux avis ou de
    fausse confirmation.
-   Les fonctions indispensables au parcours MVP ne sont pas sacrifiées
    au nom d'une livraison rapide.

------------------------------------------------------------------------

# 1. Vision produit et modèle mental

## 1.1 Promesse fonctionnelle

Loka relie la découverte d'activités locales à des actions concrètes :
consulter, contacter, acheter, réserver, organiser une livraison, suivre
une opération, évaluer et partager.

Loka doit être perçu comme une plateforme continue. L'utilisateur ne
doit pas avoir le sentiment de quitter un produit pour entrer dans une
application différente lorsqu'il passe de la découverte à la messagerie,
au paiement ou au suivi.

## 1.2 Modèle mental universel

**DÉCOUVRIR → CONSULTER → CONTACTER / ACHETER / RÉSERVER → PAYER SI
NÉCESSAIRE → SUIVRE → TERMINER → ÉVALUER / PARTAGER**

Toutes les pages doivent se rattacher à cette chaîne. Une page sans
intention claire, sans résultat attendu ou sans prochaine étape
identifiable doit être supprimée, fusionnée ou redéfinie.

## 1.3 Les profils et leurs intentions

  -----------------------------------------------------------------------
  Profil                  Intention dominante     Résultat attendu
  ----------------------- ----------------------- -----------------------
  Visiteur                Explorer sans           Trouver une activité ou
                          contrainte              une offre pertinente

  Personne intéressée par Comprendre et contacter Obtenir des réponses et
  une annonce                                     conclure directement

  Acheteur                Choisir et acheter      Recevoir une commande
                                                  confirmée puis suivie

  Client régulier         Retrouver ses           Continuer une relation
                          opérations              sans recommencer

  Annonceur occasionnel   Publier simplement      Rendre une offre
                                                  visible et recevoir des
                                                  contacts

  Boutique                Présenter et vendre     Catalogue, commandes et
                                                  livraisons gérés

  Restaurant              Faire découvrir sa      Commandes et
                          carte et servir         réservations gérées
                                                  séparément

  Hôtel                   Présenter un séjour et  Disponibilités et
                          héberger                réservations gérées

  Livreur indépendant     Recevoir et réaliser    Missions acceptées,
                          des missions            livrées et rémunérées

  Agence                  Organiser une équipe de Affectations, suivi et
                          livraison               pilotage des livreurs

  Administrateur Loka     Superviser la           Modération, sécurité,
                          plateforme              support et contrôle
                                                  opérationnel
  -----------------------------------------------------------------------

Une personne peut être visiteur le matin, acheteur ensuite et
gestionnaire d'une boutique le soir. Le rôle ne doit pas enfermer la
navigation : l'intention courante doit guider l'écran.

------------------------------------------------------------------------

# 2. Architecture générale des espaces

## 2.1 Les trois contextes d'expérience

### A. Espace public Loka

Pour découvrir et consulter sans compte : accueil, recherche, annuaires,
annonces, produits, fiches et vitrines publiques.

### B. Espace personnel

Pour retrouver les activités de la personne : profil, commandes,
réservations, livraisons, messages, favoris, notifications et annonces
publiées.

La version actuelle dispose de pages de profil et de gestion des
annonces, mais pas encore d'un centre client unifié exposant toutes ces
activités. Ce centre est une cible à construire.

### C. Espaces professionnels

Pour gérer les activités effectivement créées : boutique, restaurant,
hôtel, livreur ou agence. Le compte peut posséder plusieurs espaces ; la
navigation et les données doivent toujours indiquer quel établissement
ou quelle activité est sélectionné.

## 2.2 Navigation publique cible

Navigation desktop recommandée : - Logo Loka (retour accueil) -
Découvrir - Explorer / catégories - Annonces - Recherche accessible en
permanence - Favoris (si connecté ou avec mécanisme de sauvegarde invité
à confirmer) - Messages (si connecté) - Profil / connexion - Action «
Déposer une annonce » ou « Développer mon activité » selon le contexte,
sans transformer l'en-tête en panneau de contrôle.

Navigation mobile cible : - Accueil - Explorer - Favoris - Messages -
Profil

Le bouton de création d'annonce est accessible depuis Explorer/Profil et
les points contextuels, mais ne doit pas occuper systématiquement
l'écran comme une bulle flottante sans rapport avec la page.

## 2.3 Navigation personnelle cible

-   Mon activité
-   Mes commandes
-   Mes réservations
-   Mes livraisons
-   Mes annonces
-   Mes messages
-   Mes favoris
-   Notifications
-   Mon profil et préférences

## 2.4 Navigation professionnelle cible

-   Vue d'ensemble
-   Mes espaces (sélecteur multi-activité)
-   Catalogue / Menu / Hébergements selon le métier
-   Commandes
-   Réservations selon le métier
-   Livraisons
-   Messages
-   Finances
-   Abonnement
-   Vitrine
-   Paramètres

Les liens sont conditionnels à l'activité réelle. Un restaurant ne doit
pas voir une gestion de chambres ; un hôtel ne doit pas voir un
catalogue de produits boutique ; un livreur ne doit pas voir des
commandes commerciales qu'il ne gère pas.

------------------------------------------------------------------------

# 3. Parcours de bout en bout par profil

## 3.1 Visiteur simple

**Entrée :** lien partagé, moteur de recherche, accueil, lien direct
vers une vitrine ou une annonce.\
**Intention :** comprendre ce que Loka propose et trouver rapidement une
activité.\
**Parcours :** Accueil → Recherche ou Annuaire → Carte de résultat →
Fiche / Vitrine → Contact, partage ou action transactionnelle.\
**Sortie réussie :** la personne a trouvé une information fiable et sait
quoi faire ensuite.\
**Compte :** non exigé pour consulter les contenus publics. Demandé au
moment d'une action nécessitant une identité ou un suivi personnel.

À préserver : accès direct par URL, retour à la liste sans perdre la
recherche, partage d'une fiche, consultation sans inscription forcée.

## 3.2 Personne intéressée par une annonce

**Entrée :** rail d'annonces, annuaire, recherche ou lien partagé.\
**Parcours :** Annonces → Détail annonce → Contacter → Conversation
contextualisée → Échange / négociation → Conclusion hors plateforme ou
flux pris en charge par Loka selon la nature de l'annonce.\
**Résultat :** obtenir les informations nécessaires et entrer en
relation avec l'annonceur.

L'annonce n'est pas automatiquement un produit de panier. Ne pas forcer
un checkout sur une annonce qui relève d'une prise de contact.

## 3.3 Acheteur d'un produit

**Parcours standard :** Découverte → Fiche produit → Vitrine boutique si
besoin → Choix des variantes/quantité → Panier → Livraison/retrait →
Checkout → Paiement → Confirmation → Suivi commande → Livraison/remise →
Évaluation/partage.

**Parcours par négociation :** Fiche produit → Contacter → Conversation
→ Proposition de commande structurée → Acceptation → Paiement → Commande
→ Suivi.

Le contexte produit et vendeur doit être présent dans la conversation et
le panier. Le panier multi-vendeurs, s'il est supporté, doit expliciter
les sous-commandes, les vendeurs et la ventilation des frais.

## 3.4 Client régulier

**Parcours :** Connexion → Mon activité → reprendre une commande, une
réservation, une livraison ou une conversation → détail correspondant →
action suivante.

Il ne doit pas rechercher à nouveau un établissement pour suivre une
réservation déjà créée.

## 3.5 Annonceur occasionnel

**Parcours :** Déposer une annonce → authentification si nécessaire →
formulaire guidé → médias → localisation → aperçu → publication →
confirmation → partager → Mes annonces → contacts et gestion →
expiration.

Le document maître indique une expiration à 14 jours. Le frontend doit
présenter la durée réellement appliquée par le backend ; ne pas afficher
14 jours si la configuration réelle diffère.

## 3.6 Boutique

**Onboarding :** Compte → créer espace boutique → informations
essentielles → présence publique → catalogue → vitrine → aperçu client →
publication → partage.\
**Exploitation :** Vue d'ensemble → produits → commandes → préparation →
livraison/retrait → messages → finances → paramètres.

La boutique vend des produits. Les unités, variantes, stocks,
catégories, collections, promotions et conditions doivent être présentés
selon les capacités réellement disponibles.

## 3.7 Restaurant

**Onboarding :** Compte → créer restaurant → informations essentielles →
carte/plats → services (sur place, à emporter, livraison selon
configuration) → réservations si disponibles → vitrine → aperçu →
publication.\
**Exploitation :** Vue d'ensemble → menu → disponibilité des plats →
commandes → préparation → livraison → réservations → messages →
finances.

Une commande de repas et une réservation de table sont deux objets et
deux parcours distincts.

## 3.8 Hôtel

**Onboarding :** Compte → créer hôtel → identité et localisation →
hébergements/chambres/unités → services → disponibilités → tarifs →
vitrine → aperçu → publication.\
**Exploitation :** Vue d'ensemble → hébergements → calendrier →
réservations → arrivées/départs → messages → finances.

Une chambre, un type de chambre et une unité physique ne doivent pas
être confondus dans le vocabulaire de l'interface. La page doit refléter
le modèle réel utilisé par le métier.

## 3.9 Livreur indépendant

**Onboarding cible :** Compte → profil livreur → identité
professionnelle → moyen de transport → zones → tarif de base →
disponibilité → vérifications nécessaires → publication du profil.\
**Exploitation cible :** Disponibilité → propositions de missions →
détail mission → accepter/refuser → instructions de retrait → retrait
validé → trajet → remise avec preuve → mission terminée → historique et
rémunération.

Le profil public doit montrer, lorsque les données existent :
disponibilité, zones, mode de transport, tarif de base, note moyenne
spécifique, nombre de livraisons et moyen de contact. Ne jamais inventer
ces données.

## 3.10 Agence de livraison

**Onboarding cible :** Compte → créer agence → informations et zones →
équipe/livreurs → règles d'affectation → opérations.\
**Exploitation :** Vue d'ensemble → missions à affecter → livreurs
disponibles → affectation → suivi → preuve de remise → clôture →
historique et finances.

Une agence est une organisation, pas un livreur avec un logo. Les cartes
publiques et les pages de gestion doivent visuellement et
fonctionnellement les distinguer.

## 3.11 Administrateur

Espace séparé, non mélangé à la navigation publique ou professionnelle.
Il doit couvrir les fonctions réellement autorisées : modération,
support, gestion des comptes, supervision des transactions, litiges,
sécurité et contrôle de la plateforme. La présente archive possède des
routes et contrôleurs backend admin, mais pas de pages admin clairement
déclarées dans le routeur frontend étudié. Les écrans d'administration
sont donc à concevoir et à sécuriser séparément.

------------------------------------------------------------------------

# 4. Fiches fonctionnelles détaillées --- pages publiques

Chaque fiche suit le même contrat : - **Intention** : pourquoi la
personne ouvre cette page. - **Résultat** : ce qu'elle doit avoir obtenu
en la quittant. - **Entrées** : d'où elle arrive. - **Contenu** : ce qui
doit être visible. - **Actions** : ce qu'elle peut faire. - **Sorties**
: où elle peut aller ensuite. - **Copywriting** : formulations
proposées. - **Comportement** : règles fonctionnelles et continuité.

## 4.1 Accueil --- `/`

**Intention :** découvrir Loka et être orienté sans devoir connaître les
catégories internes.\
**Résultat :** trouver une piste pertinente en quelques secondes et
comprendre les possibilités de la plateforme.

### Contenu fonctionnel

1.  En-tête Loka avec recherche accessible.
2.  Zone d'accueil éditoriale et recherche.
3.  Grand rail vedette alimenté par des activités réelles. Le document
    maître privilégie les Business éligibles puis les autres contenus
    pertinents ; la priorité commerciale ne doit jamais remplacer la
    pertinence.
4.  Rails complémentaires adaptés au contexte : À découvrir, Les plus
    recherchés, Près de vous, Boutiques, Restaurants, Hôtels, Livraison,
    Annonces récentes, produits/plats et sélections.
5.  Chaque rail possède un lien « Voir tout » menant à l'annuaire ou à
    une recherche filtrée correspondante.
6.  Aucun rail vide ne doit être affiché comme une section artificielle
    ; l'espace peut être réaffecté ou la section masquée.
7.  Accès discret à Déposer une annonce et Développer mon activité.

### Actions

-   Rechercher.
-   Ouvrir une carte.
-   Ouvrir un annuaire.
-   Favoriser un contenu si l'utilisateur est authentifié ou si la
    sauvegarde invité est décidée.
-   Partager un contenu depuis sa fiche.
-   Déposer une annonce.
-   Créer un espace professionnel.

### Liens

-   Recherche → `/recherche?q=...`
-   Annonces → `/annonces`
-   Catégorie → `/annuaire/:type`
-   Produit → `/produit/:id`
-   Boutique → `/boutique/:id`
-   Restaurant → `/restaurant/:id`
-   Hôtel → `/hotel/:id`
-   Livreur → `/livreur/:id` (cible à créer ; route non présente dans le
    routeur actuel)
-   Agence → profil public agence (cible à créer ; route dédiée non
    présente)
-   Créer annonce → `/publier-annonce`
-   Développer activité → `/mon-espace`

### Copywriting

-   Titre : **« La vie locale a tant à vous faire découvrir. »**
-   Sous-titre : « Trouvez de bonnes adresses, découvrez des produits et
    explorez les services qui vous simplifient la vie. »
-   Recherche : « Qu'aimeriez-vous découvrir aujourd'hui ? »
-   Rails : « À découvrir », « Près de vous », « Des boutiques à
    explorer », « De quoi vous régaler », « Des lieux où séjourner », «
    Des services pour vous simplifier la vie », « Les annonces récentes
    ».
-   CTA annonce : « Vous avez quelque chose à proposer ? Déposez une
    annonce. »
-   CTA professionnel : « Vous avez une activité ? Faites-la découvrir
    sur Loka. »

### À ne pas faire

-   Ne pas transformer l'accueil en tableau de bord.
-   Ne pas afficher des métriques internes.
-   Ne pas faire de publicité Business permanente au détriment de la
    pertinence.
-   Ne pas promettre « près de vous » si aucune localisation exploitable
    n'est disponible.

## 4.2 Recherche --- `/recherche`

**Intention :** retrouver une offre, un établissement, une personne ou
un service à partir de mots-clés.\
**Résultat :** une liste de résultats pertinents, compréhensibles et
filtrables.

### Contenu

-   Champ conservant la requête.
-   Suggestions/catégories (cible).
-   Filtres adaptés au type de résultats : catégorie, localisation,
    prix, disponibilité, note si fiable, type d'établissement.
-   Résultats clairement typés : annonce, produit, boutique, restaurant,
    hôtel, livreur, agence.
-   Tri pertinent (pertinence par défaut ; distance seulement si
    géolocalisation fiable et autorisée).
-   Résumé du nombre de résultats uniquement si le total est réellement
    connu.

### Actions

-   Modifier la recherche.
-   Appliquer/retirer un filtre.
-   Ouvrir une fiche.
-   Favoriser/partager.
-   Revenir à l'accueil ou explorer une catégorie.

### Liens

Chaque carte mène à sa vraie destination métier. Aucun résultat ne doit
pointer vers `#` ou vers un annuaire générique lorsque le type possède
une fiche dédiée.

### Copywriting

-   Titre : « Trouvez ce que vous cherchez. »
-   Champ : « Boutique, restaurant, hôtel, produit, annonce, service...
    »
-   Résultats : « Voici ce que nous avons trouvé pour « {requête} ». »
-   Aucun résultat : « Nous n'avons rien trouvé pour cette recherche.
    Essayez d'autres mots ou explorez les catégories. »
-   Filtre : « Affiner les résultats »
-   Effacer : « Tout réinitialiser »

### Comportement

-   La requête et les filtres doivent rester dans l'URL afin de
    permettre le partage et le retour arrière.
-   Revenir d'une fiche doit restaurer la recherche, les filtres et
    idéalement la position de défilement.
-   Les résultats mixtes doivent garder une hiérarchie et des badges de
    type discrets.
-   La page actuelle effectue une recherche sur `q` mais ne présente pas
    encore un système de filtres complet : ce dernier est une cible.

## 4.3 Annuaires --- `/annuaire/:type`, `/annonces`, `/agences-livraison`

**Intention :** explorer une famille précise sans devoir formuler une
recherche.\
**Résultat :** comparer les offres d'une catégorie et ouvrir une fiche
adaptée.

### Types identifiés dans le frontend

-   boutiques ;
-   restaurants ;
-   hôtels ;
-   livreurs ;
-   agences ;
-   produits ;
-   plats ;
-   promotions/sélections ;
-   annonces.

### Contenu commun

-   Titre et introduction propres à la catégorie.
-   Recherche dans la catégorie.
-   Filtres pertinents.
-   Tri.
-   Grille de cartes adaptées au métier.
-   État vide utile.
-   Pagination ou chargement progressif si le volume le nécessite.

### Spécificités

-   Boutiques : univers, spécialité, localisation, produits mis en
    avant.
-   Restaurants : cuisine, services, disponibilité, localisation.
-   Hôtels : type d'hébergement, localisation, services, disponibilité
    si connue.
-   Livreurs : zones, mode de transport, disponibilité, tarif si
    disponible.
-   Agences : zones couvertes, capacité/présentation d'équipe si données
    disponibles, contact ; carte distincte du livreur.
-   Produits/plats : photo, prix, vendeur/restaurant, disponibilité.
-   Annonces : catégorie, prix, localisation, date, état de publication
    public.
-   Promotions : uniquement les offres réellement actives et
    vérifiables.

### Copywriting par annuaire

-   Boutiques : « Des boutiques à découvrir, des univers à explorer. »
-   Restaurants : « Vos prochaines bonnes adresses commencent ici. »
-   Hôtels : « Trouvez le lieu qui vous correspond pour votre prochain
    séjour. »
-   Livreurs : « Trouvez un livreur pour vos besoins de livraison. »
-   Agences : « Découvrez les équipes qui organisent vos livraisons. »
-   Produits : « De belles trouvailles à découvrir. »
-   Plats : « Qu'avez-vous envie de déguster ? »
-   Annonces : « Découvrez les offres et opportunités publiées sur Loka.
    »
-   Promotions : « Les offres à ne pas manquer. »

### Liens

Chaque carte mène à une fiche de son type. Les agences ne doivent pas
toutes renvoyer vers `/agences-livraison` : une fiche publique d'agence
dédiée est à créer. Les livreurs ne doivent pas renvoyer vers une
recherche générique.

## 4.4 Détail d'annonce --- `/annonce/:id`

**Intention :** évaluer une annonce et contacter son auteur.\
**Résultat :** comprendre l'offre, son prix/conditions et pouvoir poser
une question.

### Contenu

-   Titre.
-   Galerie photos/vidéo si autorisée.
-   Prix ou mention gratuite si applicable.
-   Description structurée.
-   Catégorie.
-   Localisation présentée au niveau réellement autorisé.
-   Date de publication et validité si utile.
-   Identité publique de l'annonceur selon les règles de
    confidentialité.
-   Annonces similaires pertinentes (cible).

### Actions

-   Contacter l'annonceur.
-   Partager.
-   Ajouter aux favoris.
-   Signaler une annonce (cible, selon mécanisme de modération).
-   Revenir à la liste.

### Copywriting

-   Titre de section : « À propos de cette annonce »
-   CTA principal : « Contacter l'annonceur »
-   CTA secondaire : « Partager l'annonce »
-   Favori : « Ajouter aux favoris »
-   Aide : « Une question ? Échangez directement avec la personne qui a
    publié cette annonce. »

### Règles

-   La conversation doit inclure la référence de l'annonce.
-   Ne pas afficher de bouton Acheter/Panier si le type d'annonce ne
    suit pas un parcours transactionnel.
-   Une annonce expirée ou retirée doit afficher un état explicite et
    proposer de revenir aux annonces similaires.
-   Les compteurs de vues ne sont visibles que s'ils servent réellement
    l'annonceur ; pas de détails internes au visiteur.

## 4.5 Détail produit --- `/produit/:id`

**Intention :** comprendre un article, ses options et son vendeur, puis
acheter ou contacter.\
**Résultat :** prendre une décision informée.

### Contenu

-   Galerie photo/vidéo.
-   Nom et prix.
-   Variantes/options, quantité et disponibilité si prises en charge.
-   Description et informations utiles.
-   Vendeur et lien vers sa vitrine.
-   Conditions de livraison/retrait disponibles.
-   Avis réels si le système les fournit.
-   Produits associés (cible).

### Actions

-   Choisir une variante.
-   Choisir une quantité.
-   Ajouter au panier.
-   Contacter le vendeur.
-   Voir la boutique.
-   Partager/favoriser.

### Copywriting

-   « Découvrez tous les détails de cet article. »
-   « Choisissez les options qui vous conviennent. »
-   CTA : « Ajouter au panier »
-   Secondaire : « Une question ? Contacter le vendeur »
-   Vendeur : « Découvrir la boutique »
-   Disponibilité inconnue : « Contactez le vendeur pour confirmer la
    disponibilité. » (uniquement si c'est le vrai cas)

### Liens

Produit → Boutique ; produit → conversation contextualisée ; produit →
panier ; panier → checkout.

## 4.6 Fiche publique d'établissement et vitrine --- `/boutique/:id`, `/restaurant/:id`, `/hotel/:id`, `/vitrine/:slug`

**Intention :** découvrir l'identité et l'offre d'un établissement.\
**Résultat :** consulter son offre puis acheter, réserver, contacter ou
partager.

### Règle de séparation

La fiche d'établissement et la vitrine sont deux niveaux de profondeur
possibles, mais elles ne doivent pas se répéter inutilement. Si la
vitrine est la destination publique complète, elle doit intégrer les
informations essentielles de la fiche. Un lien direct doit ouvrir une
page autonome et compréhensible.

### Boutique --- contenu

-   Identité, logo, couverture et description.
-   Catégories/collections.
-   Produits mis en avant.
-   Informations pratiques.
-   Livraison/retrait selon options réelles.
-   Contact, partage, avis si disponibles.

Copywriting : « Bienvenue dans notre boutique. » / « Découvrez nos
collections. » / « Voir tous les produits » / « Une question ?
Écrivez-nous. »

### Restaurant --- contenu

-   Identité, ambiance et photos.
-   Présentation et horaires si connus.
-   Menu/carte avec prix et disponibilité.
-   Modes de service configurés.
-   Réservation de table clairement distincte de la commande.
-   Contact et localisation.

Copywriting : « Prenez place, nous avons quelque chose à vous faire
découvrir. » / « Découvrir la carte » / « Commander » / « Réserver une
table » / « Nous trouver ».

### Hôtel --- contenu

-   Identité et galerie immersive.
-   Présentation, services et équipements.
-   Types d'hébergement/chambres.
-   Tarifs et conditions selon données réelles.
-   Disponibilités.
-   Contact et localisation.

Copywriting : « Votre prochain séjour commence ici. » / « Découvrir les
hébergements » / « Vérifier les disponibilités » / « Réserver mon séjour
».

### Comportement commun

-   Le lien partagé doit fonctionner sans passer par l'accueil.
-   Les données commerciales proviennent de l'établissement ; le
    template ne crée pas de données.
-   La vitrine publiée et son aperçu professionnel doivent utiliser le
    même renderer.
-   La personnalisation du professionnel ne remplace pas les repères de
    confiance et de transaction Loka.
-   Si la vitrine n'est pas publiée, le public ne doit pas accéder à une
    prévisualisation privée.
-   L'expiration d'un abonnement ne doit pas supprimer la vitrine ni les
    données de l'établissement ; appliquer les règles d'accès réelles
    sans perte de données.

## 4.7 Profil public livreur --- cible `/livreur/:id`

**Intention :** choisir un prestataire de livraison et vérifier qu'il
correspond au besoin.\
**Résultat :** contacter ou solliciter le livreur.

### Contenu

-   Nom/photo professionnelle.
-   Disponibilité réelle.
-   Zones desservies.
-   Moyen de transport.
-   Tarif de base si configuré.
-   Note moyenne spécifique et nombre de livraisons si disponibles.
-   Présentation.
-   Contact / demande de mission.

### Copywriting

-   « Un livreur pour votre prochaine livraison. »
-   « Zones desservies »
-   « Moyen de transport »
-   « Disponibilité »
-   CTA : « Contacter ce livreur »
-   CTA si flux de mission disponible : « Proposer une livraison »

Ne jamais afficher une note ou un nombre de livraisons fictifs. Les
profils livreurs ne doivent pas être confondus avec les agences.

## 4.8 Profil public agence --- cible `/agence/:id`

**Intention :** identifier une organisation de livraison et comprendre
sa couverture.\
**Résultat :** contacter l'agence ou lui adresser un besoin.

### Contenu

-   Identité et présentation de l'agence.
-   Zones desservies.
-   Contacts publics.
-   Informations de service.
-   Équipe ou capacité seulement si données vérifiées.
-   Bouton de contact/demande.

### Copywriting

-   « Une équipe pour organiser vos livraisons. »
-   « Nos zones d'intervention »
-   CTA : « Contacter l'agence »

------------------------------------------------------------------------

# 5. Fiches fonctionnelles --- compte et espace personnel

## 5.1 Inscription --- `/inscription`

**Intention :** créer un compte pour une action nécessitant une identité
ou un suivi.\
**Résultat :** compte créé et prochaine étape de vérification clairement
expliquée.

Copywriting : - Titre : « Rejoignez Loka. » - Texte : « Créez votre
compte pour retrouver vos échanges, vos commandes et vos activités. » -
CTA : « Créer mon compte » - Connexion alternative : « Vous avez déjà un
compte ? Se connecter »

Ne pas demander le métier à ce stade si le besoin n'est pas nécessaire à
la création du compte.

## 5.2 Connexion --- `/connexion`

**Intention :** retrouver son compte.\
**Résultat :** accès à l'action initialement demandée, sans perdre son
contexte.

Copywriting : - « Ravi de vous retrouver. » - « Connectez-vous pour
continuer. » - CTA : « Se connecter » - Lien : « Mot de passe oublié ?
» - Lien : « Créer un compte »

Le paramètre de retour (`returnTo`) doit être conservé et validé pour
éviter les redirections incohérentes.

## 5.3 Vérification, renvoi et réinitialisation --- routes existantes

Pages : `/verification-email`, `/renvoyer-confirmation`,
`/mot-de-passe-oublie`, `/reset-password`.

Intention : sécuriser l'accès au compte sans jargon.\
Résultat : l'utilisateur comprend si son compte est vérifié et quelle
action effectuer.

Copywriting : - « Vérifiez votre adresse e-mail. » - « Vous n'avez pas
reçu le message ? Nous pouvons vous le renvoyer. » - « Réinitialisez
votre mot de passe. » - Confirmation : « Si cette adresse correspond à
un compte, vous recevrez les instructions nécessaires. »

Ne pas révéler l'existence d'un compte dans les cas où cela créerait un
risque de confidentialité.

## 5.4 Profil --- `/profil`

**Intention :** gérer les informations personnelles et préférences.\
**Résultat :** compte à jour et sécurisé.

Contenu : - Identité publique/privée selon champs. - Coordonnées. -
Photo si prise en charge. - Préférences. - Sécurité et changement de mot
de passe. - Déconnexion.

Copywriting : - « Votre compte, vos informations. » - « Gardez vos
coordonnées à jour pour faciliter vos échanges sur Loka. » - CTA : «
Enregistrer mes modifications »

Ne pas mélanger ce profil personnel avec les informations publiques
d'une boutique ou d'un restaurant.

## 5.5 Mon activité --- cible `/app` ou `/activites`

**Intention :** retrouver ce qui se passe sur Loka.\
**Résultat :** reprendre une opération sans rechercher l'objet initial.

Contenu : - Commandes récentes. - Réservations à venir. - Livraisons en
cours. - Conversations récentes. - Annonces publiées. - Alertes
nécessitant une action.

Copywriting : - « Retrouvez votre activité sur Loka. » - « Voici ce qui
se passe en ce moment. » - États vides : « Vos prochaines activités
apparaîtront ici. »

Cette page est à créer : le routeur V18 ne déclare pas de centre client
global.

## 5.6 Mes commandes --- cible

**Intention :** retrouver et suivre les achats.\
**Résultat :** connaître l'état de chaque commande et l'action suivante.

Liste : - Référence lisible. - Vendeur/établissement. - Date. - Résumé
des articles. - Montant. - État de commande distinct de l'état de
paiement. - État de livraison.

Copywriting : - « Vos commandes » - « Suivre ma commande » - « Voir le
détail » - Vide : « Vous n'avez pas encore passé de commande. Découvrez
les boutiques et les restaurants sur Loka. »

## 5.7 Détail commande --- `/commande/:id`

**Intention :** comprendre l'avancement d'une commande.\
**Résultat :** savoir ce qui est confirmé, payé, préparé, remis ou
livré.

États à distinguer selon le document maître : - commande : créée →
confirmée → préparation → remise → en livraison → livrée → terminée ; -
paiement : initié → en attente → confirmé → fonds disponibles → versé.

Copywriting : - « Votre commande, étape après étape. » - « Paiement
confirmé » ne doit pas être présenté comme « Commande livrée ». - « Une
question sur cette commande ? Écrire au vendeur. » - « Voir le suivi de
livraison » si une mission existe.

Le backend reste la source des états ; le frontend traduit ces états en
langage humain.

## 5.8 Mes réservations --- cible

**Intention :** retrouver ses réservations restaurant et hôtel.\
**Résultat :** consulter, modifier ou annuler si les règles le
permettent.

Séparer clairement : - réservation de table ; - réservation de
séjour/hébergement.

Copywriting : - « Vos réservations » - « Préparer ma visite » - « Voir
les détails » - Vide : « Vos prochaines réservations apparaîtront ici. »

## 5.9 Mes livraisons --- cible

**Intention :** retrouver les livraisons liées aux achats ou demandes
personnelles.\
**Résultat :** suivre l'opération et accéder aux informations utiles.

Copywriting : - « Vos livraisons » - « Où en est ma livraison ? » - «
Voir le suivi » - Vide : « Aucune livraison en cours pour le moment. »

## 5.10 Favoris --- cible

**Intention :** conserver des offres, établissements ou profils pour
plus tard.\
**Résultat :** retrouver une sélection personnelle.

Favoris possibles : produit, annonce, boutique, restaurant, hôtel,
livreur, agence.\
Copywriting : « Vos belles découvertes, à retrouver quand vous voulez.
»\
État vide : « Gardez ici les lieux et les offres qui vous intéressent. »

**Comportement invité retenu (complément chantier 11) :** un visiteur non
connecté peut enregistrer jusqu'à 100 favoris dans le stockage local de
son navigateur. Ces favoris restent propres à cet appareil et ne sont
pas présentés comme synchronisés. Après connexion ou création de compte
confirmée, Loka propose explicitement de les fusionner avec les favoris
du compte. La fusion est additive : elle n'efface ni ne remplace les
favoris existants, et les doublons sont ignorés. Le visiteur peut
également continuer sans fusion ; ses favoris locaux restent alors sur
l'appareil. Les références sont revalidées par le serveur au moment de
la fusion et les contenus supprimés/suspendus sont ignorés.

Le stockage local peut être perdu si l'utilisateur efface les données
de son navigateur ou change d'appareil avant la fusion. Aucun compte
invité serveur n'est créé.

## 5.11 Notifications --- cible

**Intention :** être informé d'un événement nécessitant attention ou
suivi.\
**Résultat :** comprendre ce qui s'est passé et ouvrir directement
l'objet concerné.

Catégories possibles selon événements disponibles : - message ; -
commande ; - paiement ; - réservation ; - livraison ; - annonce ; -
sécurité/compte.

Chaque notification doit mener à sa destination exacte. Pas de
notification générique sans lien utile. Les notifications push ne
remplacent pas l'historique dans l'application.

## 5.12 Messagerie universelle --- `/messages`, `/messages/:conversationId`

**Intention :** échanger dans le contexte d'une offre ou d'une
opération.\
**Résultat :** obtenir une réponse, négocier ou faire avancer une
transaction.

Contenu : - liste de conversations ; - recherche ; - identité de
l'interlocuteur ; - contexte de l'objet ; - fil de messages ; - pièces
jointes ; - statut de lecture/en ligne si réellement disponible ; -
propositions structurées de commande/livraison ; - état de paiement et
référence commande/mission lorsqu'ils existent.

Copywriting : - Liste : « Vos échanges » - Vide : « Vos conversations
apparaîtront ici dès votre premier échange. » - Fil vide : « Commencez
la conversation. » - Champ : « Écrire un message... » - Erreur : « Votre
message n'a pas pu être envoyé. Il est conservé ; vous pouvez réessayer.
»

### Règle essentielle

Tout objet pertinent peut ouvrir une conversation : annonce, produit,
boutique, restaurant, hôtel, livreur ou agence. Le contexte initial doit
rester visible et accessible.

Une proposition structurée n'est pas un simple message : elle possède un
contenu, un état, une acceptation/refus et des conséquences métier. Le
texte doit refléter ces actions.

------------------------------------------------------------------------

# 6. Fiches fonctionnelles --- annonceur et publication

## 6.1 Déposer une annonce --- `/publier-annonce`

**Intention :** publier une offre sans devenir professionnel.\
**Résultat :** annonce claire, complète et prête à être consultée.

### Étapes

1.  Nature/catégorie de l'annonce.
2.  Titre et description.
3.  Prix ou gratuité selon cas.
4.  Photos et vidéo si le compte/offre l'autorise.
5.  Localisation et informations de contact permises.
6.  Prévisualisation.
7.  Publication.

Le formulaire doit demander les informations au moment où elles sont
nécessaires. Il sauvegarde un brouillon et ne perd pas le travail si
l'utilisateur quitte.

Copywriting : - Titre : « Faites découvrir ce que vous proposez. » -
Introduction : « Une annonce claire aide les bonnes personnes à vous
trouver. » - Titre du champ : « Que proposez-vous ? » - Description : «
Décrivez votre offre avec vos propres mots. » - Médias : « Ajoutez des
photos pour mieux présenter votre annonce. » - Localisation : « Où se
trouve votre offre ? » - CTA : « Prévisualiser mon annonce », puis «
Publier mon annonce ».

## 6.2 Prévisualisation --- cible

**Intention :** vérifier l'annonce comme un visiteur avant publication.\
**Résultat :** corriger les erreurs et publier en confiance.

La prévisualisation doit reprendre la vraie fiche publique, pas une
carte approximative. Actions : « Modifier » et « Publier ». Ne pas
montrer de données fictives.

## 6.3 Mes annonces --- `/mes-annonces`

**Intention :** piloter ses publications.\
**Résultat :** connaître les annonces actives, expirées, vues et celles
qui nécessitent une action.

Contenu constaté en V18 : liste, quota actif, statut, expiration, vues,
consultation, modification titre/description et suppression. La refonte
doit conserver ces capacités et les rendre plus claires.

Copywriting : - « Vos annonces » - « Retrouvez et gérez toutes vos
publications. » - « Voir mon annonce » - « Modifier » - « Partager » - «
Retirer l'annonce » - Vide : « Vous n'avez pas encore publié d'annonce.
»

Suppression/expiration : confirmation explicite et explication de la
conséquence. Pas de `window.confirm()` ou `prompt()` comme interface
finale.

------------------------------------------------------------------------

# 7. Fiches fonctionnelles --- commerce et réservations

## 7.1 Panier --- `/panier`

**Intention :** vérifier les articles sélectionnés avant de commander.\
**Résultat :** panier cohérent, quantités ajustées et prochaine étape
claire.

Contenu : - articles regroupés par vendeur/établissement ; - photo, nom,
option, quantité, prix unitaire ; - sous-total par vendeur ; -
sous-commandes si panier multi-vendeurs ; - frais connus séparés ; -
total provisoire si frais non encore calculés ; - retrait/livraison si
choix disponible.

Copywriting : - « Votre sélection » - « Vérifiez vos articles avant de
continuer. » - « Continuer vers la livraison » - « Continuer mes
découvertes » - Vide : « Votre panier est encore vide. Une belle
découverte vous attend peut-être. »

Règles : - ne pas présenter un total définitif si la livraison n'est pas
calculée ; - ne pas inventer de tarif ; - préserver le panier en cas de
retour/connexion ; - expliquer les incompatibilités de vendeurs ou modes
de livraison sans jargon.

## 7.2 Livraison / choix du mode --- `/livraison` ou étape de checkout

**Intention :** choisir comment recevoir la commande.\
**Résultat :** méthode et coût confirmés avant paiement.

Choix possibles selon configuration : livraison Loka/interne, livreur
indépendant, agence, livreur proposé par le professionnel, retrait. La
disponibilité dépend des capacités et données réelles.

Le document maître exige coordonnées de départ/destination exploitables
et un calcul réel. L'audit V18 signale que les coordonnées GPS de départ
des boutiques/restaurants manquent et que le checkout refuse de
confirmer un tarif non calculé. Ce point doit être résolu côté
produit/données avant de présenter un prix.

Copywriting : - « Comment souhaitez-vous recevoir votre commande ? » - «
Livraison à votre adresse » - « Retrait sur place » - « Les frais seront
confirmés avant le paiement. » uniquement si le calcul n'est pas encore
disponible et si cette étape peut légalement/techniquement être
poursuivie sans paiement.

## 7.3 Checkout --- `/checkout`

**Intention :** confirmer les informations et payer.\
**Résultat :** demande de paiement créée et état explicite, puis
confirmation serveur.

Contenu : - récapitulatif ; - coordonnées ; - adresse/instructions
locales ; - méthode de réception ; - frais et total final ; - moyen de
paiement ; - acceptation des conditions utiles.

Copywriting : - « Dernière vérification avant de confirmer. » - «
Confirmer et payer » - « Votre paiement est en cours de vérification.
» - « Nous vous confirmerons la commande dès que le paiement aura été
validé. »

Règles : - paiement confirmé par backend/webhook, pas par simple retour
navigateur ; - idempotence ; - paiement en attente ≠ commande terminée
; - ne pas afficher un succès final avant confirmation réelle ; - échec
: préserver les données et proposer une reprise sûre.

## 7.4 Confirmation de commande

Peut être un état de `/commande/:id` ou une vue dédiée selon
l'architecture finale.\
**Intention :** savoir que la demande est enregistrée et comprendre la
suite.\
**Résultat :** référence, état, vendeur, délai si fiable et prochaine
action.

Copywriting : - « Votre commande a bien été enregistrée. » - « Retrouvez
son évolution dans votre espace. » - CTA : « Suivre ma commande », «
Retourner à mes découvertes ».

## 7.5 Réservation restaurant --- `/restaurant/:id/reserver`

**Intention :** réserver une table à une date/heure et pour un nombre de
personnes.\
**Résultat :** demande ou réservation confirmée selon le statut réel.

Contenu : - établissement ; - date ; - créneau ; - nombre de personnes
; - préférences/informations utiles ; - récapitulatif ; - état de
confirmation.

Copywriting : - « Réservez votre table. » - « Choisissez le moment qui
vous convient. » - CTA : « Envoyer ma demande » ou « Confirmer ma
réservation » selon le mécanisme réel. - Confirmation : « Votre
réservation est confirmée. » seulement si elle l'est réellement.

## 7.6 Réservation hôtel --- `/hotel/:id/reserver`

**Intention :** réserver un séjour.\
**Résultat :** disponibilité, tarif, conditions et réservation compris.

Contenu : - dates arrivée/départ ; - voyageurs ; - hébergement/unité ; -
disponibilité ; - prix et conditions ; - informations client ; -
confirmation.

Copywriting : - « Préparez votre séjour. » - « Choisissez vos dates et
découvrez les hébergements disponibles. » - CTA : « Vérifier les
disponibilités », puis « Confirmer ma réservation ».

Ne jamais confondre demande de réservation, réservation acceptée et
paiement confirmé.

## 7.7 Suivi livraison --- `/livraison/:id`

**Intention :** savoir où en est une livraison et ce qui est attendu.\
**Résultat :** statut compréhensible, prochaines étapes et contact
pertinent.

Étapes possibles du document maître : commande/paiement confirmé →
méthode → assignation → acceptation → code/QR retrait → retrait validé →
en route → arrivée → preuve → terminée.

La page doit : - montrer une chronologie lisible ; - indiquer le
livreur/agence si assigné ; - présenter adresse et instructions locales
utiles ; - distinguer retrait, trajet, arrivée et remise ; - afficher
preuve de remise lorsque le flux la fournit ; - ne pas inventer une
position GPS ou un ETA.

Copywriting : - « Votre livraison, étape après étape. » - « Le livreur a
accepté la mission. » - « La commande a été récupérée. » - « Votre
livraison est en route. » - « La remise a été confirmée. »

------------------------------------------------------------------------

# 8. Fiches fonctionnelles --- espaces professionnels

## 8.1 Sélecteur / Mes espaces --- `/mon-espace`

**Intention :** créer une activité ou accéder à celles déjà créées.\
**Résultat :** choisir le bon espace professionnel sans confusion.

Capacité constatée en V18 : choix boutique, restaurant, hôtel, profil
livreur, agence ; création et liste des espaces réels. Le frontend
filtre les espaces fantômes et adapte les outils selon les activités
détectées.

Copywriting : - « Votre activité, à votre rythme. » - « Retrouvez vos
espaces ou lancez une nouvelle activité. » - « Créer un espace » - «
Ouvrir cet espace »

Ne pas demander un abonnement ou une vitrine complète avant que
l'utilisateur ait compris les premières étapes. Les conditions
commerciales doivent être expliquées au bon moment.

## 8.2 Vue d'ensemble professionnelle --- `/pro`

**Intention :** savoir ce qui mérite une action dans l'activité
sélectionnée.\
**Résultat :** accéder directement aux tâches prioritaires.

La page actuelle liste les espaces réellement détectés et donne accès à
leurs outils ; elle ne doit pas prétendre afficher des métriques que le
backend ne fournit pas.

Cible : - sélecteur d'espace ; - commandes à traiter ; - réservations à
venir selon métier ; - missions à affecter selon métier ; - alertes
utiles ; - accès aux tâches fréquentes ; - état de publication de la
vitrine, sans confondre statut d'espace, statut d'abonnement et statut
de vitrine.

Copywriting : - « Votre activité en un coup d'œil. » - « Voici les
prochaines actions à traiter. » - « Ouvrir mon espace » - « Voir ma
vitrine »

## 8.3 Gestion du catalogue --- `/pro/catalogue`

**Intention :** gérer l'offre proposée au public.\
**Résultat :** catalogue à jour, compréhensible et publié.

La page V18 adapte le gestionnaire selon l'espace : - boutique :
produits ; - restaurant : plats ; - hôtel : types de
chambres/hébergements.

La refonte doit éviter d'appeler tout cela « produits ». Le titre, les
champs et les actions changent selon le métier.

### Boutique

-   « Vos produits »
-   « Ajoutez et organisez les articles de votre boutique. »
-   « Ajouter un produit »
-   « Modifier l'article »
-   « Masquer temporairement »

### Restaurant

-   « Votre carte »
-   « Présentez les plats que vos clients peuvent découvrir. »
-   « Ajouter un plat »
-   « Indiquer comme indisponible »

### Hôtel

-   « Vos hébergements »
-   « Présentez les chambres et formules proposées. »
-   « Ajouter un hébergement »
-   « Gérer les disponibilités »

Les données réelles restent communes au moteur de vitrine ; le template
change le rendu, pas le catalogue.

## 8.4 Commandes professionnelles --- `/pro/commandes`

**Intention :** traiter les commandes entrantes.\
**Résultat :** chaque commande avance vers la remise/livraison avec des
statuts explicites.

Contenu : - filtres par type et espace lorsque plusieurs activités
existent ; - commande ; - client ; - articles ; - paiement distinct ; -
mode de réception ; - statut de préparation ; - action suivante.

Copywriting : - « Les commandes à traiter » - « Accepter la commande » -
« Commencer la préparation » - « Prête à être remise » - « Contacter le
client »

Les actions ne doivent être disponibles que si la transition est
autorisée par le métier et le backend.

## 8.5 Réservations professionnelles --- `/pro/reservations`

**Intention :** gérer les réservations du restaurant ou de l'hôtel
concerné.\
**Résultat :** confirmer, préparer ou suivre les arrivées.

L'écran doit adapter son vocabulaire : - restaurant : tables, couverts,
créneau, statut de réservation ; - hôtel : séjour, arrivée, départ,
hébergement, voyageurs.

Le routeur V18 relie `/pro/reservations` au gestionnaire de réservations
restaurant. Le parcours hôtel doit être vérifié et séparé si le
dashboard hôtel ne couvre pas déjà cette gestion.

Copywriting : - Restaurant : « Les réservations de votre établissement
» - Hôtel : « Les prochains séjours » - « Confirmer », « Refuser », «
Voir les détails » selon droits et états.

## 8.6 Livraisons professionnelles --- `/pro/livraisons`

**Intention :** organiser les livraisons liées à l'activité.\
**Résultat :** connaître les missions et leur responsable.

La page doit différencier : - livraison interne ; - livreur indépendant
; - agence ; - livreur proposé par le professionnel ; - livreur trouvé
par le client ; - livraison groupée.

Copywriting : - « Organisez vos livraisons. » - « Choisir un livreur » -
« Proposer cette mission » - « Suivre la livraison » - « Affecter à un
livreur »

La livraison groupée doit montrer les retraits, commandes et frais
alloués de façon transparente. Ne pas masquer le lien entre une mission
et les commandes qu'elle dessert.

## 8.7 Finances professionnelles --- `/pro/finances`

**Intention :** comprendre les ventes, les fonds et les versements.\
**Résultat :** savoir ce qui est en attente, disponible, réservé,
remboursé ou versé.

Le document maître impose un journal financier central, des
confirmations serveur/webhook idempotentes, une distinction fonds en
attente/disponibles/réservés/payés, remboursements/litiges et versements
cumulés.

Copywriting : - « Vos finances » - « Comprendre vos mouvements et vos
versements. » - « Fonds en attente » - « Fonds disponibles » - «
Versements » - « Configurer mes versements »

Ne pas présenter un solde comme une valeur modifiable manuellement. Ne
pas confondre ventes, abonnement, frais prestataire et payout.

## 8.8 Abonnement --- `/pro/abonnement`

**Intention :** comprendre les offres, avantages et échéances.\
**Résultat :** choisir ou gérer une offre en connaissance de cause.

Copywriting : - « Les outils qui accompagnent votre activité. » - «
Comparer les offres » - « Choisir cette offre » - « Gérer mon abonnement
»

Règles : - abonnement ≠ statut professionnel ; - expiration d'abonnement
≠ suppression de vitrine ; - indisponibilité FedaPay ≠ disparition des
données ; - avantages vidéo/templates/visibilité doivent être expliqués
sans promettre un classement garanti.

## 8.9 Paramètres professionnels --- `/pro/parametres`

**Intention :** configurer l'établissement et ses préférences.\
**Résultat :** informations fiables et cohérentes dans la vitrine et les
opérations.

Contenu adapté au métier : - identité ; - description ; - contacts ; -
localisation et coordonnées nécessaires ; - zones desservies ; -
horaires/disponibilités ; - méthodes de service ; - sécurité/accès ; -
membres si agence.

Détail par métier à respecter dans l'interface :
- **Boutique :** nom public, description, téléphone/e-mail/site web, pays,
ville, quartier, adresse/indications et horaires hebdomadaires. Les
conditions de livraison et de paiement restent configurées au niveau
des produits, selon le modèle commerce.
- **Restaurant :** identité, description, contacts, localisation,
horaires hebdomadaires, service sur place et commandes à emporter. Les
options de livraison/paiement restent liées aux plats et commandes ;
une réservation de table reste distincte d'une commande.
- **Hôtel :** identité, slogan, description/histoire, contacts,
localisation détaillée, heures d'arrivée/départ, accueil 24 h/24,
conditions d'annulation, enfants, animaux, tabac, notes, services et
équipements. La disponibilité et les tarifs des hébergements restent
gérés dans leurs écrans métier dédiés.
- **Livreur indépendant :** zones couvertes, moyen de transport, tarif
de base, supplément kilométrique, distance incluse et disponibilité.
La disponibilité et les zones restent soumises aux blocages métier
pendant une mission active.
- **Agence :** identité, description, téléphone, zones, tarif de base,
supplément kilométrique, distance incluse. Les membres, invitations et
affectations restent gérés dans l'écran opérationnel de l'agence.

Les réglages du compte personnel restent séparés de ceux de chaque
espace. Le sélecteur doit indiquer explicitement l'établissement modifié
et l'enregistrement ne doit viser que cet espace.

Copywriting : - « Les informations de votre activité » - « Gardez votre
établissement à jour. » - « Enregistrer les modifications »

## 8.10 Tableau de bord hôtel --- `/pro/hotel`

**Intention :** piloter l'activité hôtelière.\
**Résultat :** suivre hébergements, disponibilités et réservations.

Il doit être cohérent avec le modèle des chambres/unités réellement
disponible. Ne pas le transformer en dashboard boutique générique.

Copywriting : - « Votre établissement, au rythme de ses séjours. » - «
Voir les disponibilités » - « Gérer les hébergements » - « Consulter les
réservations »

## 8.11 Gestion d'agence --- `/pro/livraisons/agence`

**Intention :** affecter et suivre les missions de l'agence.\
**Résultat :** chaque mission est prise en charge par un livreur
identifié.

Contenu : - missions disponibles/à affecter/en cours/terminées ; -
livreurs rattachés ; - disponibilité des livreurs ; - zones ; - détails
de mission ; - historique et preuve.

Copywriting : - « Votre équipe, vos livraisons. » - « Affecter un
livreur » - « Voir les missions » - « Inviter / rattacher un livreur »
(cible si le mécanisme n'est pas encore présent)

## 8.12 Gestion livreur indépendant --- cible dédiée

Le routeur actuel possède un espace de gestion des livraisons mais pas
un onboarding/centre livreur complet clairement séparé. La cible doit
inclure : - profil public ; - disponibilité ; - zones ; - mode de
transport ; - tarif ; - propositions ; - missions acceptées ; - retrait
; - remise ; - historique ; - rémunération.

Copywriting : - « Vos missions, votre parcours. » - « Activer ma
disponibilité » - « Voir les missions proposées » - « Confirmer le
retrait » - « Confirmer la remise »

------------------------------------------------------------------------

# 9. Storefront Builder --- construction et publication des vitrines

## 9.1 Objectif

Permettre à un professionnel de créer une présence publique forte sans
reconstruire ses données à chaque changement de template.

## 9.2 Parcours cible

1.  Choisir l'espace (boutique, restaurant ou hôtel).
2.  Voir les templates compatibles avec cet espace.
3.  Comparer les aperçus visuels.
4.  Appliquer un template à ses propres données.
5.  Personnaliser les éléments autorisés.
6.  Prévisualiser sur mobile et desktop.
7.  Activer « Voir l'expérience client ».
8.  Tester les actions réelles (produit, panier/contact, livraison,
    paiement/confirmation ou réservation selon métier).
9.  Vérifier une checklist avant publication.
10. Publier.
11. Accéder à « Voir ma vitrine » et « Partager ma vitrine ».

## 9.3 Exigences fonctionnelles

-   Le template change la composition, la hiérarchie, les composants et
    le comportement de présentation.
-   Le template ne duplique jamais le catalogue.
-   Les données restent normalisées.
-   Le même renderer sert l'aperçu et la vitrine publique.
-   Les données de l'établissement sont utilisées dans chaque aperçu ;
    aucun faux produit ou prix de démonstration ne doit être présenté
    comme réel.
-   Les brouillons sont sauvegardés.
-   Le changement de template ne détruit pas les contenus.
-   La checklist distingue les éléments obligatoires et recommandés.
-   La publication est explicite.
-   Le partage produit une URL publique valide.

## 9.4 Templates présents dans l'archive

Le catalogue contient des familles boutique, restaurant et hôtel. Les
identifiants repérés incluent notamment : - Boutique :
`boutique_minimal`, `boutique_catalogue`, `boutique_editorial`,
`boutique_neo_flux`, `boutique_orbit_glass`, `boutique_float_form`,
`boutique_pop_object`, `boutique_spectrum_index`,
`boutique_prism_vault`, `boutique_kinetic_atelier`, `boutique_brand`,
`boutique_magazine`, `boutique_immersive`, `boutique_compact`. -
Restaurant : `restaurant_tempo`, `restaurant_editorial_dining`,
`restaurant_bistro`, `restaurant_menu`, `restaurant_gastronomie`,
`restaurant_experience`, `restaurant_premium`, `restaurant_story`,
`restaurant_night` (les identifiants effectivement déclarés doivent être
vérifiés dans le catalogue source au moment de l'implémentation ; ne pas
se fier à un nombre marketing de templates). - Hôtel : `hotel_minimal`,
`hotel_business`, `hotel_boutique`, `hotel_luxury`, `hotel_resort`,
`hotel_gallery`, `hotel_escape`, `hotel_heritage`.

Le README V26 précise que Kinetic Atelier concerne uniquement la vitrine
publique boutique et ne remplace pas le design system global Loka.

## 9.5 Copywriting Builder

-   Titre : « Donnez vie à votre vitrine. »
-   Introduction : « Choisissez une présentation qui met votre activité
    en valeur. Vos produits, vos plats ou vos hébergements restent les
    mêmes : seule leur mise en scène change. »
-   Galerie : « Choisissez votre univers »
-   Aperçu : « Voir avec mes contenus »
-   Mode client : « Voir l'expérience client »
-   Checklist : « Quelques vérifications avant de publier »
-   Publication : « Publier ma vitrine »
-   Succès : « Votre vitrine est en ligne. Faites-la découvrir. »
-   CTA : « Voir ma vitrine », « Partager ma vitrine »

------------------------------------------------------------------------

# 10. Partage, avis, événements et personnalisation

## 10.1 Partage

Le partage est une action de premier plan, pas une simple icône
décorative. Il doit être disponible sur vitrine, produit, annonce et
profil pertinent.

Options prévues dans le document maître : - WhatsApp ; - Facebook ; -
Instagram ; - TikTok ; - QR code ; - copier le lien ; - partage natif
mobile.

Le comportement doit partir du bouton de partage et s'étendre
naturellement vers les options, en conservant le contexte de l'objet.

Copywriting : - « Faites découvrir cette adresse » - « Partager le
produit » - « Envoyer l'annonce » - « Copier le lien » - confirmation :
« Le lien a été copié. »

## 10.2 Avis et évaluations

L'évaluation doit être proposée après une interaction terminée et
éligible, jamais comme une interruption avant l'accomplissement. Les
avis de livreur sont distincts des avis d'établissement. La page de
gestion des avis est à construire si elle n'est pas déjà présente dans
les pages de l'archive.

Copywriting : - « Comment s'est passée votre expérience ? » - « Votre
avis aide les autres à faire leur choix. » - « Envoyer mon avis »

## 10.3 Événements d'intérêt

Le document maître prévoit de suivre progressivement : recherche, vue,
consultation répétée, favori, partage, contact, ajout panier, achat,
réservation, demande de livraison, livraison terminée et ignorance
répétée d'une catégorie.

Règles : - les actions explicites pèsent plus qu'une impression isolée
; - une seule consultation ne suffit pas à déduire une préférence ; - la
personnalisation doit préserver la découverte ; - le classement ne doit
pas favoriser uniquement le payant ; - l'utilisateur ne doit pas avoir
le sentiment d'être enfermé dans son historique.

------------------------------------------------------------------------

# 11. Matrice des liens entre pages

Cette matrice constitue le contrat de navigation. Toute nouvelle carte,
action ou bouton doit être rattaché à une destination explicite.

  -----------------------------------------------------------------------------------
  Page source       Action            Destination          Contexte à conserver
  ----------------- ----------------- -------------------- --------------------------
  Accueil           Recherche         Recherche            Requête

  Accueil           Voir tout un rail Annuaire             Catégorie/tri

  Carte boutique    Voir              Vitrine boutique     Boutique

  Carte restaurant  Voir              Vitrine restaurant   Restaurant

  Carte hôtel       Voir              Vitrine hôtel        Hôtel

  Carte produit     Voir              Produit              Produit + vendeur

  Carte plat        Voir              Détail plat/produit  Plat + restaurant

  Carte annonce     Consulter         Annonce              Annonce

  Carte livreur     Voir              Profil livreur       Livreur

  Carte agence      Voir              Profil agence        Agence

  Recherche         Ouvrir résultat   Fiche typée          Requête/filtres

  Produit           Voir vendeur      Vitrine boutique     Vendeur

  Produit           Contacter         Messagerie           Produit + vendeur

  Produit           Ajouter           Panier               Produit/options/quantité

  Annonce           Contacter         Messagerie           Annonce + annonceur

  Vitrine boutique  Sélectionner      Produit              Boutique
                    produit                                

  Vitrine boutique  Acheter           Panier               Boutique/produit

  Vitrine           Voir carte        Menu                 Restaurant
  restaurant                                               

  Restaurant        Commander         Panier/checkout      Restaurant/plats

  Restaurant        Réserver          Réservation          Restaurant
                                      restaurant           

  Hôtel             Réserver          Réservation hôtel    Hôtel/hébergement

  Livreur           Contacter         Messagerie           Livreur

  Agence            Contacter         Messagerie           Agence

  Panier            Continuer         Livraison/checkout   Articles et vendeurs

  Checkout          Paiement          Prestataire puis     Commande/paiement
                                      confirmation serveur 

  Confirmation      Suivre            Commande             Référence

  Commande          Suivre livraison  Livraison            Mission

  Conversation      Ouvrir            Détail proposition   Conversation/objet
                    proposition                            

  Conversation      Accepter          Flux                 Proposition
                    proposition       commande/livraison   

  Mon activité      Ouvrir commande   Détail commande      Commande

  Mon activité      Ouvrir            Réservation          Réservation
                    réservation                            

  Mon activité      Ouvrir livraison  Suivi                Mission

  Espace pro        Voir ma vitrine   Vitrine publique     Espace/template

  Builder           Aperçu client     Renderer public      Données réelles

  Builder           Publier           Vitrine publique     Slug/espace

  Mes annonces      Voir              Annonce publique     Annonce

  Mes annonces      Modifier          Éditeur annonce      Brouillon/annonce

  Profil            Déconnexion       Accueil              Nettoyage de session

  Espace pro        Mes espaces       Sélecteur            Compte/espaces
  -----------------------------------------------------------------------------------

**Règle de retour :** une page détail doit permettre de revenir à la
liste d'origine en restaurant recherche, filtres et position si
possible. Le bouton retour ne doit pas renvoyer systématiquement à
l'accueil.

------------------------------------------------------------------------

# 12. Copywriting global : ton et règles éditoriales

## 12.1 Ton Loka

-   humain ;
-   chaleureux ;
-   direct ;
-   utile ;
-   local sans folklore artificiel ;
-   rassurant sans promesses excessives ;
-   commercial sans agressivité ;
-   précis sur les engagements.

## 12.2 Écriture des CTA

Préférer un verbe et un objet : - « Voir la boutique » - « Découvrir la
carte » - « Réserver une table » - « Ajouter au panier » - « Contacter
le vendeur » - « Publier mon annonce » - « Affecter un livreur » - «
Confirmer la remise »

Éviter les libellés abstraits : - « Gérer » - « Valider » - « Soumettre
» - « Actualiser » - « Continuer » sans préciser vers quoi lorsque le
contexte ne le rend pas évident.

## 12.3 Messages d'erreur

Ne jamais exposer : - codes HTTP ; - noms d'endpoints ; - payload ; -
stack trace ; - identifiants de modèle ; - message brut de base de
données.

Structure : 1. ce qui n'a pas fonctionné ; 2. ce qui a été préservé ; 3.
la prochaine action possible.

Exemple : « Nous n'avons pas pu enregistrer votre modification. Vos
informations précédentes sont conservées. Vous pouvez réessayer. »

## 12.4 États vides

Un état vide explique pourquoi la page est vide et propose une prochaine
action. Il ne doit pas être une illustration décorative seule.

## 12.5 Microcopy des permissions

Demander la localisation, les notifications ou l'accès média au moment
où la valeur devient claire. Expliquer pourquoi avant la demande
système.

------------------------------------------------------------------------

# 13. Animations et comportements de transition --- intention fonctionnelle, pas spécification graphique finale

La présente section définit le sens du mouvement. Les durées, courbes,
effets et valeurs précises seront décidés après validation des parcours.

  -----------------------------------------------------------------------
  Situation               Intention de mouvement  Règle UX
  ----------------------- ----------------------- -----------------------
  Carte → détail          Expansion depuis la     Maintenir le contexte
                          carte source            et la continuité

  Navigation entre pages  Transition courte et    Ne jamais retarder une
                          directionnelle          tâche

  Apparition de contenu   Entrée douce et         Éviter les animations
                          hiérarchisée            simultanées excessives

  Ajout au panier         Feedback local et       Confirmer l'action sans
                          confirmation du panier  interrompre

  Favori                  Micro-feedback immédiat Réversible et
                                                  accessible

  Partage                 Expansion depuis le     Conserver l'objet
                          bouton                  partagé en contexte

  Changement de statut    Transformation visuelle Le statut reste lisible
                                                  sans mouvement

  Paiement                Progression vers        Ne jamais annoncer le
                          confirmation            succès avant
                                                  confirmation serveur

  Template Builder        Transformation de la    Préserver les repères
                          mise en page            et les données

  Galerie média           Swipe et transition     Contrôles tactiles et
                          vers plein écran        clavier

  Suppression             Disparition cohérente   Annuler si possible,
                          après confirmation      sinon expliquer

  Chat                    Apparition des nouveaux Ne pas déplacer le
                          messages                scroll si l'utilisateur
                                                  lit l'historique
  -----------------------------------------------------------------------

Toutes les animations doivent respecter `prefers-reduced-motion`. Les
animations ne doivent pas masquer un changement d'état, retarder le CTA
ou consommer inutilement les ressources mobiles.

------------------------------------------------------------------------

# 14. États universels à prévoir sur chaque page

Chaque page doit spécifier ses états, même si les composants visuels
finaux seront dessinés plus tard.

## 14.1 Chargement

Skeleton correspondant à la structure réelle : carte, liste, galerie,
timeline, formulaire ou tableau. Pas de spinner générique au centre de
toutes les pages.

## 14.2 Vide

Expliquer ce qui manque et proposer l'action pertinente. Exemple : aucun
produit → « Ajoutez votre premier produit pour commencer à présenter
votre boutique. »

## 14.3 Erreur

Message humain, conservation du contexte et possibilité de reprise. Ne
pas demander un rechargement manuel par défaut.

## 14.4 Succès

Confirmation de l'action et prochaine étape. Exemple : annonce publiée →
voir/partager/consulter mes annonces.

## 14.5 En attente

Montrer ce qui est en attente et ce qui doit se produire ensuite.
Particulièrement important pour paiement, vérification, réservation et
affectation de livraison.

## 14.6 Hors ligne / connexion faible

Conserver les brouillons, éviter les doubles soumissions et informer
lorsque l'action sera reprise. Les données non sauvegardées doivent être
identifiées.

## 14.7 Permission refusée

Expliquer l'alternative : saisie manuelle d'adresse si géolocalisation
refusée, par exemple. Ne jamais bloquer toute l'expérience si une
solution alternative existe.

------------------------------------------------------------------------

# 15. Continuité, sauvegarde et sécurité d'expérience

-   Les brouillons d'annonce, de produit, de vitrine et les formulaires
    professionnels doivent être sauvegardés selon les possibilités du
    système.
-   Quitter une page ne doit pas effacer un travail non publié.
-   Les retours depuis authentification doivent reprendre l'action
    initiale.
-   Les transitions conversation → proposition → commande doivent garder
    les références et le fil d'origine.
-   Les commandes, paiements, réservations et missions doivent garder
    des états indépendants.
-   Une expiration d'abonnement ne supprime pas les données
    professionnelles.
-   Un payout échoué n'annule pas une commande.
-   Une commande annulée ne supprime pas l'historique financier.
-   Un paiement pending n'est pas un paiement confirmé.
-   Une réservation demandée n'est pas nécessairement confirmée.
-   La session et les permissions doivent être gérées de façon cohérente
    sur tous les shells.

------------------------------------------------------------------------

# 16. Inventaire réel de l'archive V18 et décision de traitement

## 16.1 Pages frontend constatées dans le routeur

  ------------------------------------------------------------------------------------------------
  Route/famille déclarée                Composant                      Décision
  ------------------------------------- ------------------------------ ---------------------------
  `/`                                   Home                           Refonte fonctionnelle de la
                                                                       découverte

  `/recherche`                          SearchPage                     Ajouter filtres, tri et
                                                                       continuité

  `/annonces`                           Directory                      Conserver et spécialiser

  `/annuaire/:type`                     Directory                      Spécialiser chaque
                                                                       catégorie

  `/agences-livraison`                  DeliveryAgencies               Conserver l'annuaire, créer
                                                                       profil dédié

  `/annonce/:id`                        AnnonceDetail                  Refaire fiche et contact
                                                                       contextuel

  `/produit/:id`                        PublicProduct                  Refaire fiche commerciale

  `/vitrine/:slug`                      PublicStorefront               Conserver renderer public

  `/boutique/:id`                       PublicStorefront               Conserver et améliorer

  `/restaurant/:id`                     PublicStorefront               Expérience restaurant
                                                                       spécifique

  `/hotel/:id`                          PublicStorefront               Expérience hôtelière
                                                                       spécifique

  `/connexion`, `/inscription`          AuthPage                       Simplifier et clarifier

  récupération/vérification             Auth/AccountFlows              Conserver, améliorer le
                                                                       langage

  `/profil`                             ProfilePage                    Profil personnel, pas
                                                                       professionnel

  `/mon-espace`                         MySpacePage                    Conserver comme
                                                                       création/sélection
                                                                       d'espaces

  `/publier-annonce`                    PublishAnnouncementPage        Parcours guidé +
                                                                       brouillon + preview

  `/mes-annonces`                       MyAnnouncementsPage            Conserver, remplacer
                                                                       interactions natives

  `/messages`                           Messages                       Étendre chat universel

  `/panier`                             Cart                           Clarifier vendeurs et frais

  `/checkout`                           Checkout                       Finaliser
                                                                       livraison/prix/paiement

  `/commande/:id`                       Order                          Suivi des états distincts

  `/livraison`                          DeliveryOptions                Choix de mode

  `/livraison/:id`                      Delivery                       Suivi livraison

  `/restaurant/:id/reserver`            RestaurantReservation          Conserver, séparer commande

  `/hotel/:id/reserver`                 HotelBooking                   Conserver, compléter
                                                                       disponibilité

  `/pro`                                ProfessionalOverview           Dashboard par espace réel

  `/pro/catalogue`                      BoutiqueCatalogManager         Adapter
                                                                       boutique/restaurant/hôtel

  `/pro/commandes`                      ProfessionalOrders             Conserver et clarifier
                                                                       étapes

  `/pro/reservations`                   RestaurantReservationManager   Vérifier séparation hôtel

  `/pro/livraisons`                     ProfessionalDeliveryManager    Unifier sans effacer les
                                                                       types de livraison

  `/pro/livraisons/agence`              DeliveryAgency                 Conserver et développer

  `/pro/livraisons/boutique`            BoutiqueDeliveryManager        Conserver

  `/pro/livraisons/restaurant`          RestaurantDeliveryManager      Conserver

  `/pro/hotel`                          HotelDashboard                 Compléter l'exploitation
                                                                       hôtelière

  `/pro/finances`                       ProfessionalFinance            Conserver, rendre lisible

  `/pro/abonnement`                     ProfessionalSubscription       Clarifier
                                                                       offres/avantages/états

  `/pro/parametres`                     ProfessionalSettings           Organiser par métier

  `/pro/vitrine`                        StorefrontBuilder              Refonte majeure du parcours
                                                                       builder

  conditions/mentions/confidentialité   LegalDocuments                 Conserver, textes finaux à
                                                                       valider
  ------------------------------------------------------------------------------------------------

## 16.2 Éléments identifiés mais non reliés ou manquants

-   `PublicDetail` est importé dans le routeur mais aucune branche de
    route ne l'affiche : décider s'il a une fonction réelle ou le
    retirer.
-   Le routeur ne déclare pas `/livreur/:id` alors que des cartes de
    livreurs peuvent être construites : créer le profil public et relier
    les cartes.
-   L'annuaire des agences existe, mais la destination actuelle ne
    fournit pas un profil individuel d'agence : créer cette fiche.
-   Pas de centre client global `/app` ou `/activites`.
-   Pas de pages client dédiées pour commandes, réservations,
    livraisons.
-   Pas de favoris et notifications dans le routeur étudié.
-   Pas de parcours frontend admin déclaré malgré les fonctions backend
    d'administration.
-   Pas de page dédiée claire pour les missions du livreur indépendant
    et son onboarding complet.
-   Pas de prévisualisation d'annonce dédiée déclarée.
-   La page `/pro/reservations` est reliée au gestionnaire restaurant ;
    l'expérience hôtelière doit être vérifiée et distinguée.
-   Les liens d'annuaire agence doivent ouvrir une agence précise et non
    simplement renvoyer vers la liste.
-   Les résultats de recherche doivent tous mener à une vraie
    destination, jamais à `#`.

## 16.3 Points fonctionnels explicitement ouverts dans l'audit V18

1.  Calcul réel des frais de livraison au checkout : coordonnées GPS de
    départ et destination à fiabiliser ; aucun montant fictif.
2.  Textes juridiques finaux : informations légales de l'éditeur et
    textes validés manquants.
3.  Validation complète : environnement avec dépendances, API, base et
    prestataire de paiement ; tests auth, upload, publication,
    commandes, versements et responsive.
4.  Vidéo en production : stockage et configuration d'offres à valider.

Ces points doivent rester visibles dans le suivi projet. Une refonte
visuelle ne les clôt pas.

------------------------------------------------------------------------

# 17. Priorisation de construction

## Lot 1 --- Contrat de navigation et socle

-   confirmer les routes ;
-   décider le shell public, personnel et professionnel ;
-   définir le contexte multi-espace ;
-   définir les destinations des cartes ;
-   créer les redirections de compatibilité si nécessaire ;
-   fixer les conventions de retour et de conservation des filtres.

**Critère de sortie :** aucune page n'est orpheline ; chaque action
principale mène à une destination définie.

## Lot 2 --- Découverte publique

-   accueil ;
-   recherche ;
-   annuaires ;
-   détail annonce ;
-   détail produit ;
-   vitrines boutique/restaurant/hôtel ;
-   profil livreur ;
-   profil agence.

**Critère de sortie :** un visiteur peut découvrir, comparer, consulter,
contacter et partager sans compte forcé.

## Lot 3 --- Identité et espace personnel

-   inscription/connexion ;
-   profil ;
-   mon activité ;
-   commandes ;
-   réservations ;
-   livraisons ;
-   favoris ;
-   notifications ;
-   messagerie.

**Critère de sortie :** le client retrouve et poursuit toutes ses
opérations.

## Lot 4 --- Annonces et commerce

-   publication ;
-   aperçu ;
-   gestion ;
-   panier ;
-   choix livraison/retrait ;
-   checkout ;
-   confirmation ;
-   suivi commande et livraison.

**Critère de sortie :** les chemins transactionnels fonctionnent avec
états réels, sans faux tarif ni faux succès.

## Lot 5 --- Professionnels et opérations

-   onboarding ;
-   sélecteur d'espaces ;
-   dashboard ;
-   catalogue spécialisé ;
-   commandes ;
-   réservations ;
-   livraisons ;
-   finances ;
-   abonnement ;
-   paramètres ;
-   agence et livreur.

**Critère de sortie :** chaque acteur peut réaliser ses tâches métier
sans écran générique inadapté.

## Lot 6 --- Storefront Builder

-   galerie templates ;
-   aperçu avec données réelles ;
-   personnalisation ;
-   mode expérience client ;
-   checklist ;
-   publication ;
-   partage.

**Critère de sortie :** l'aperçu et la vitrine publique sont identiques
fonctionnellement et utilisent le même renderer.

## Lot 7 --- Design, motion et finition

Après validation des lots fonctionnels : - identité et logo Loka ; -
tokens et palette ; - typographie ; - système de cartes et médias ; -
animations et transitions ; - états loading/empty/error/success/pending
; - responsive final ; - accessibilité ; - performance et tests visuels.

------------------------------------------------------------------------

# 18. Critères d'acceptation par page

Une page n'est pas considérée terminée parce qu'elle s'affiche ou
qu'elle compile. Elle est acceptée seulement si :

1.  son utilisateur cible est explicite ;
2.  son intention est compréhensible dès l'arrivée ;
3.  son résultat attendu est atteignable ;
4.  ses données sont exactes et pertinentes ;
5.  ses actions principales fonctionnent ;
6.  chaque action mène à la bonne destination ;
7.  le contexte est conservé en navigation ;
8.  le copywriting est humain et métier ;
9.  les états chargement, vide, erreur, succès et attente sont définis ;
10. le mobile permet réellement d'accomplir la tâche ;
11. aucun bouton n'est décoratif ou sans fonction ;
12. aucune donnée backend brute n'est exposée ;
13. aucune promesse non vérifiée n'est affichée ;
14. les permissions sont demandées au bon moment ;
15. les erreurs ne détruisent pas les saisies ;
16. les statuts paiement, commande, réservation, livraison et abonnement
    restent distincts ;
17. les tests couvrent au moins le chemin nominal et les erreurs
    principales.

## 18.1 Tests de parcours indispensables

-   Visiteur : accueil → recherche → vitrine → partage.
-   Acheteur : produit → panier → checkout → paiement confirmé →
    commande → livraison → évaluation.
-   Négociation : produit → chat → proposition structurée → acceptation
    → paiement → commande.
-   Annonceur : inscription → publication → preview → partage → contact
    → édition.
-   Boutique : création → produit → vitrine → commande reçue →
    préparation → livraison.
-   Restaurant : création → menu → commande ; puis parcours réservation
    séparé.
-   Hôtel : création → hébergement → disponibilité → réservation →
    arrivée/départ.
-   Livreur : profil → disponibilité → mission → retrait → remise →
    historique.
-   Agence : création → rattachement livreur → affectation → suivi →
    preuve.
-   Client récurrent : connexion → activité → reprise d'une opération.
-   Multi-espace : basculer boutique/restaurant sans mélanger leurs
    données.

------------------------------------------------------------------------

# 19. Décisions à valider avant le démarrage du frontend

Ces questions ne doivent pas être tranchées silencieusement par le
développeur :

1.  La marque finale est-elle exclusivement Loka ? Le document maître
    fourni porte le nom ProxiConnect.
2.  Le visiteur peut-il sauvegarder des favoris sans compte ?
3.  Les commandes multi-vendeurs sont-elles autorisées dans un même
    panier dans tous les cas ou seulement sous conditions ?
4.  Quels modes de livraison sont réellement activables au MVP par type
    d'établissement et zone ?
5.  Le tarif de livraison est-il obligatoire avant la création de
    commande ou peut-il être confirmé après demande ?
6.  Quelles opérations exigent une confirmation manuelle du
    professionnel ?
7.  Les réservations restaurant sont-elles instantanées ou soumises à
    acceptation ?
8.  Les réservations hôtel sont-elles instantanées ou soumises à
    acceptation ?
9.  Quel est le parcours officiel de rattachement d'un livreur à une
    agence ?
10. Quelles pages et actions sont disponibles selon les offres
    d'abonnement ?
11. Quelles données d'avis sont publiques et à partir de quelle
    transaction ?
12. Quels rôles et permissions composent l'administration Loka ?

Tant que ces décisions ne sont pas validées, l'interface doit présenter
les états réellement supportés sans inventer une règle métier.

------------------------------------------------------------------------

# 20. Conclusion --- le contrat de construction

Ce référentiel doit être utilisé comme contrat de conception pour chaque
page de Loka.

La méthode de travail devient :

1.  choisir une page ;
2.  confirmer son utilisateur et son intention ;
3.  vérifier ses données et ses capacités métier réelles ;
4.  définir son contenu et son résultat ;
5.  écrire ses actions et ses destinations ;
6.  valider son copywriting ;
7.  vérifier les états et la continuité ;
8.  construire la page fonctionnelle ;
9.  tester le parcours complet ;
10. appliquer ensuite le style, le logo, les animations et les
    finitions.

**On ne dessine plus une page parce qu'une route existe. On construit
une expérience parce qu'un utilisateur a une intention et doit pouvoir
obtenir un résultat.**

La réussite de Loka ne se mesure pas au nombre d'écrans livrés, mais à
la capacité de chaque personne --- visiteur, client, annonceur,
professionnel, livreur ou agence --- à accomplir son objectif sans
confusion, sans rupture et sans être exposée aux mécanismes techniques
internes.

# 21. Complément métier — livraison gratuite et paiement à la livraison

Ce complément formalise la décision métier validée pour le checkout boutique et restaurant.

## 21.1 Informations affichées sur une fiche produit ou un plat

La carte conserve le prix de l'article et affiche séparément l'une des informations de livraison :

- **Livraison gratuite** : l'établissement prend en charge les frais de livraison pour cet article lorsqu'il est commandé seul ou avec un groupe d'articles tous éligibles à la gratuité.
- **Livraison payante** : les frais de livraison restent à la charge du client selon le devis confirmé.
- **Sans livraison** : l'article ne peut pas être livré ; le checkout ne doit pas proposer le mode livraison pour un panier qui contient un tel article.

La gratuité concerne les frais de livraison et ne modifie jamais le prix du produit.

## 21.2 Paiement à la livraison : deux modes possibles

Lorsqu'un article est marqué **Paiement en espèces possible à la livraison**, le client peut choisir au checkout :

1. **Payer sur Loka** : le client règle la commande sur la plateforme avant la livraison. La commande est matérialisée après confirmation serveur du paiement.
2. **Payer en espèces à la livraison** : la commande est enregistrée sans transaction FedaPay. Le montant à encaisser est calculé par le serveur à partir du sous-total des articles et de la part des frais de livraison qui reste à la charge du client.

Le paiement sur Loka reste toujours disponible, y compris pour un article autorisant les espèces à la livraison.

## 21.3 Conditions d'éligibilité

- Le mode espèces n'est proposé que pour une commande effectivement livrée.
- Tous les articles du panier livré doivent autoriser le paiement en espèces à la livraison. Si un seul article ne l'autorise pas, le panier complet est réglé sur Loka.
- Le serveur relit les paramètres des produits/plats depuis la base de données. Les indicateurs envoyés par le navigateur ne font pas autorité.
- La gratuité est également déterminée côté serveur à partir des fiches produits/plats. Pour un groupe d'un même établissement, les frais sont intégralement pris en charge par l'établissement seulement si tous les articles du groupe sont marqués livraison gratuite. Dans un panier mixte, les frais du groupe sont payés par le client ; le checkout doit l'expliquer.
- Un panier multi-établissements garde un devis distinct par établissement et matérialise une sous-commande par établissement.

## 21.4 Confirmation des espèces par le livreur

Pour une commande en espèces :

- le statut du paiement reste **à la livraison** jusqu'à la remise physique ;
- le livreur affecté doit saisir le montant effectivement reçu et confirmer explicitement l'encaissement ;
- le montant saisi doit être exactement égal au montant calculé par le serveur ;
- le code de remise du client et la confirmation des espèces sont exigés dans la même action ;
- le serveur enregistre un reçu avec référence unique, montant, livreur et date ;
- la livraison et le paiement passent à leurs états terminés dans une même transaction MongoDB ;
- la même règle s'applique à une remise individuelle et à chaque arrêt de remise d'une mission groupée.

Une commande réglée sur Loka ne demande aucune collecte d'espèces au livreur : le paiement est déjà confirmé par la plateforme et le livreur ne valide que la remise.

## 21.5 États distincts

Le statut de livraison et le statut de paiement sont deux informations séparées. La livraison ne vaut pas paiement à elle seule ; pour le mode espèces, la remise n'est terminée que si le code de remise et la confirmation exacte de l'encaissement sont validés ensemble.

## 21.6 Limite comptable à ne pas masquer

Le reçu de collecte espèces et le statut de commande sont enregistrés. Le mécanisme de reversement/rapprochement des espèces collectées par un livreur ou une agence vers le bénéficiaire vendeur doit faire l'objet d'une règle financière dédiée avant de créditer le ledger. Aucun crédit FedaPay fictif ne doit être créé pour une collecte en espèces.

# 22. Complément de suivi — Chantier 11 : espaces, centre personnel et favoris

Le chantier 11 a intégré à la source les éléments suivants, en cohérence avec les sections 2, 5, 8, 11, 16 et 18 du présent référentiel :

- navigation publique, personnelle et professionnelle distincte, avec navigation mobile dédiée ;
- centre personnel `/app` (alias `/activites`) qui agrège les commandes boutique/restaurant, réservations hôtel/restaurant, livraisons client, messages, annonces et notifications à partir des endpoints backend ;
- pages client dédiées `/mes-commandes`, `/mes-reservations` et `/mes-livraisons` ;
- favoris persistants pour annonce, produit, boutique, restaurant, hôtel, livreur et agence, accessibles depuis l'accueil, les fiches, les annuaires et la recherche ;
- compatibilité avec les favoris d'annonces conservés historiquement dans `User.favoris` ;
- page `/notifications` avec lecture individuelle et globale ;
- profils publics `/livreur/:id` et `/agence/:id`, et destinations individuelles depuis les annuaires ;
- recherche étendue aux agences et recherche livreur par identité/zones/transport ; les plats renvoient vers le restaurant qui les propose, sans destination `#` ;
- sélecteur d'espace professionnel actif, conservation de `espaceId`/`espaceType` dans les parcours contextualisés et navigation conditionnée par le métier ; le mécanisme existant d'invitation/rattachement livreur-agence est conservé ;
- distinction visuelle et opérationnelle des cartes d'agence et de livreur.

**Décision de sécurité/expérience — complément :** les favoris invités sont enregistrés localement (maximum 100) et une fusion additive est proposée explicitement après connexion. Les doublons ne remplacent pas les entrées existantes. Le refus de fusion conserve les favoris sur l'appareil.

**Limites de validation :** les tests serveur disponibles et les contrôles syntaxiques passent, mais le build complet frontend, les tests MongoDB d'intégration et les parcours E2E restent à exécuter dans un environnement avec dépendances, base et navigateur opérationnels. Voir `CHANTIER_11_CONSOLIDATION_ESPACES_CENTRE_FAVORIS.md` pour les fichiers modifiés, les routes et la liste de clôture.


## 23. Complément — favoris invités et réglages par établissement

### Favoris invités

- Le visiteur peut ajouter/retirer un favori sans compte ; les sept familles restent disponibles.
- Les références sont stockées dans `localStorage` sous `loka_guest_favorites_v1`, avec déduplication et plafond de 100 éléments.
- La page `/favoris` est accessible sans connexion et résout les libellés via une route publique dédiée sans incrémenter les compteurs de vues.
- Après authentification, un écran demande explicitement si les favoris locaux doivent être fusionnés. « Fusionner mes favoris » lance `POST /api/favoris/fusion`; « Continuer sans fusionner » conserve la sélection locale, qui reste visible sur `/favoris` et peut être fusionnée plus tard depuis cette page.
- Le backend valide les types, identifiants et états des cibles, déduplique, utilise `$setOnInsert` et synchronise le champ historique des annonces. Aucun favori du compte n'est remplacé.

### Réglages propres aux espaces

`/pro/parametres` sépare maintenant les coordonnées du compte personnel et le formulaire métier de l'espace sélectionné. Le sélecteur réutilise le contexte `espaceId` et les espaces réels du compte.

- Boutique : contact, localisation et horaires hebdomadaires (nouveaux champs persistés `contact` et `horaires`).
- Restaurant : contact, localisation, horaires, service sur place et à emporter.
- Hôtel : contact, localisation, check-in/check-out, accueil 24 h/24, politiques, services et équipements.
- Livreur : zones, transport, tarifs et disponibilité, en conservant les gardes existantes liées aux missions actives.
- Agence : identité, contact, zones, tarifs ; l'équipe et les affectations restent dans l'écran opérationnel agence.

Les validations serveur contrôlent le format des horaires hebdomadaires, les jours non répétés, les coordonnées e-mail/téléphone et les heures d'accueil hôtelier. Aucun réglage de sécurité ou de paiement non supporté par les modèles n'a été ajouté artificiellement.
