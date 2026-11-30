# Changelog

## 0.1.1 — 30 novembre 2026

Correctif. Aucune rupture de contrat.

- **Le module publié se charge désormais dans une page vierge**
  (`ReferenceError: process is not defined` corrigé) :
  `process.env.NODE_ENV` est remplacé à la compilation — les
  dépendances (React comprises) tournent en mode production — et les
  références résiduelles à `process` (monaco, sax…) sont neutralisées
  par une constante de portée module, sans toucher à l'espace global
  de l'hôte. Les hôtes n'ont plus à déclarer `process` avant de
  charger le module.
- Effet de bord bienvenu : le JS livré perd ~0,5 Mo (code de
  développement élagué).
- Nouveau test de garde en CI (`scripts/smoke-package.mjs`) : le
  module construit est chargé brut dans une page sans bundler ni
  script préalable — le défaut ne pourra pas revenir en silence à une
  montée de version de KIE.

## 0.1.0 — 30 novembre 2026

Première publication (étude de faisabilité) : éditeur DMN d'Apache
KIE en composant web `<urban-dmn>` (Shadow DOM, thème par variables
CSS, références `urban:reference`, vues schéma/table), servi par
`urban_dmn.mount(app, chemin)` depuis FastAPI/Starlette.
