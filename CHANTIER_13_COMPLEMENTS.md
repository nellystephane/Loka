# Chantier 13 — compléments (V20)

## Fait
- Catalogue professionnel : liste, modification, masquer/afficher, suppression avec confirmation pour produits (boutique), plats (restaurant) et chambres (hôtel). Formulaire en grand modal, retour avec message de confirmation. Création de catégorie sans `window.prompt`.
- Serveur : GET /api/produits/moi, /api/plats/moi, /api/chambres/moi (authentifiés, filtrés par créateur).
- Favoris / Mes livraisons : routes, schémas et populate vérifiés côté code (cohérents). Cause probable de l'erreur : serveur injoignable ou endormi. Ajout d'un bandeau de statut serveur (ping /api/health, nouvelle tentative auto) et de messages d'erreur explicites ; Auth.tsx utilise la même adresse d'API que le reste.
- CSS : globals.css 321 Ko -> ~150 Ko (règles mortes des démos et anciennes vitrines supprimées) ; couleurs claires codées en dur remplacées par les tokens (thème sombre).
- Tests : 82 passent.

## Non vérifié / limites
- Rien n'a été compilé ni exécuté dans un navigateur (pas de node_modules ni de réseau ici) ; vérifications par tsc filtré, node --check et tests source.
- Adresse API : https://proxiconnect.onrender.com (VITE_API_URL dans deploy.yml). À confirmer si le service Render a été renommé.
- Le formulaire des unités d'hébergement (tableau de bord hôtel) reste un modal agrandi, pas le LargeModal.
- Harmonisation visuelle page par page : tokens et dark mode corrigés globalement, mais aucune relecture visuelle dans un navigateur.
