# Correctif GitHub Pages — Chantier 11

## Diagnostic établi

Le workflow présent dans l'archive précédente contenait déjà `actions/upload-pages-artifact@v3` avant `actions/deploy-pages@v4`, avec le chemin `client/dist`. Le journal fourni (`No artifacts named "github-pages"`) ne permet donc pas d'affirmer que l'action d'upload était absente du fichier source. Il indique que l'artefact n'était pas disponible dans le run consulté.

Causes à distinguer dans GitHub Actions :
- le run de déploiement n'a pas exécuté le workflow de build/upload attendu ;
- le build ou la vérification du dossier de sortie a échoué avant l'upload ;
- un autre workflow ou un ancien fichier de workflow a déclenché `deploy-pages` ;
- l'upload n'a pas été exécuté ou n'a pas créé l'artefact attendu.

## Correctif livré

Le workflow est désormais organisé en deux jobs :
1. `build` installe les dépendances, exécute `npm run build`, vérifie explicitement `client/dist/index.html`, puis publie un artefact nommé `github-pages`.
2. `deploy` dépend de la réussite de `build` (`needs: build`) et demande explicitement le même artefact à `actions/deploy-pages@v4`.

Le job de déploiement ne peut donc plus démarrer si le job de compilation et d'upload échoue. Le workflow affiche aussi le contenu du dossier `dist` avant l'upload.

## Avertissement punycode

Le message `DEP0040` concernant `punycode` est un avertissement de dépréciation Node.js. Il n'explique pas l'absence de l'artefact et n'est pas la cause de cet échec Pages.

## Contrôles à faire dans le dépôt GitHub

- Remplacer le fichier du dépôt `.github/workflows/deploy.yml` par celui livré dans cette archive.
- Dans l'onglet Actions, vérifier qu'un seul workflow de déploiement Pages est actif. Désactiver/supprimer les anciens workflows qui appellent aussi `actions/deploy-pages`.
- Vérifier que le commit exécuté contient bien ce nouveau fichier de workflow.
- Dans Settings > Pages, choisir `GitHub Actions` comme source de publication.
- Relancer le workflow `Deploy frontend to GitHub Pages`.

## Limites de validation

Le workflow a été corrigé dans l'archive source. Aucun accès au dépôt GitHub ni à son historique Actions n'est disponible ici : le succès d'un run distant ne peut donc pas être prétendu. La validation finale est le run GitHub Actions après remplacement du fichier dans le dépôt.
