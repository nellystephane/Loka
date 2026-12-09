# Chantier 12 — Audit Loka V18 et premiers correctifs

## Backend
- server/index.js : montage de catalogue-boutique, finances, recherche, unites-hebergement (étaient seulement dans routes/index.js, jamais utilisé).
- Annonce : « bien » accepté (normalisé en « vente »), enum étendu (location, emploi).
- Paiement Pro : espaceId pris en compte ; clé FedaPay absente => 503 avec message clair ; erreur FedaPay => 502.
- Vitrine publique : vitrine par défaut automatique si rien n'est publié (l'espace actif est toujours visible).
- Tests : server/tests/route-mounts.test.js (routes montées, type annonce, identifiants de modèles).

## Vitrines
- Nouveau rendu unique StorefrontRenderer alimenté par les données réelles (onglets, filtres, Ouvert/Fermé calculé, infos pratiques).
- 8 modèles par métier alignés sur les identifiants du serveur (les anciens modèles démo n'étaient pas acceptés à l'enregistrement).
- Anciens modèles démo archivés dans _archive_demos_vitrines/.
- Éditeur : Enregistrer (brouillon) + Publier, erreurs affichées, aperçu avec couleurs.

## Navigation
- Navigation sans rechargement (utils/navigation.ts : navigate, useLocationKey, currentPath).
- Bug corrigé : identifiants lus avec le préfixe /Loka (annonce, réservation hôtel/restaurant, livraison).
- Recherche globale dans l'en-tête ; bandeau d'accueil carrousel pleine largeur sans recherche.
- Mobile : pilule flottante + bouton rond de recherche ; ordinateur : menu à rail repliable.

## Style
- Accent #007AFF ; thème clair par défaut, choix clair/sombre conservé.
- Cards : image plein cadre, pastilles, « Voir plus », toute la card cliquable, plus d'icône d'agrandissement.
- Grand modal (LargeModal) : dépôt d'annonce, produit boutique, carte restaurant / chambres, modals hôtel.

## Non vérifié
Pas de build ni de test dans un navigateur (aucune dépendance installable ici). Contrôles faits : syntaxe TypeScript, syntaxe serveur, 78 tests serveur.
