# Tableau de bord des sprints · Immersion Facilitée

Page statique publiée sur GitHub Pages : avancement du sprint en cours, historique des sprints, suivi Amelio Bizdev et répartition d'un sprint type (en nombre de tickets et en temps estimé).

Les données viennent du projet GitHub « Immersion Facilitée » (n°1) et du projet « IF Epics » (n°2). Elles sont régénérées chaque jour ouvré à 8h30 (heure de Paris, été comme hiver ; GitHub peut décaler le lancement de quelques minutes) par la GitHub Action `.github/workflows/deploy.yml`, puis la page est republiée.

## Mise en place (une fois)

1. **Secret `GH_PAT`** : Settings → Secrets and variables → Actions → *New repository secret*. Valeur : un token GitHub classique avec les droits `repo` et `read:project`, qui a accès à l'organisation Immersion-Facilitee. Sans ce secret, l'Action publie les données déjà présentes dans le dépôt, sans les mettre à jour.
2. **GitHub Pages** : Settings → Pages → *Source* : « GitHub Actions ».

## Lancer une mise à jour à la main

Onglet **Actions** → *Mise à jour et publication du tableau de bord* → **Run workflow**.

## Modifier les réglages

Dans `site/app.js`, en haut du fichier :

- `stCoefs` : coefficients d'effort par type de ticket (vue « temps » de l'onglet Constitution sprint) ;
- `stGoals` : cibles de la politique de remplissage, en %.

Un commit sur `main` republie la page.

## Contenu

- `site/` : la page (`index.html`, `app.js` pour les calculs et graphiques, `shim.js` pour le chargement des données) et `site/data/` (fichiers JSON générés).
- `scripts/` : lecture du projet GitHub (`fetch.py`, `timelines.py`) et calcul des fichiers (`build.py`, `amelio.py`, `sprint_type.py`). `update_all.sh` enchaîne le tout ; en local, il lit `GITHUB_TOKEN` dans l'environnement ou dans un fichier `.env` à la racine.
