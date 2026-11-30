# Faisabilité — éditeur DMN d'Apache KIE hors de son environnement

Constats du ticket « Socle : l'éditeur DMN d'Apache KIE ouvre et
réenregistre un fichier DMN » (30 novembre 2026). Ce document est
repris par le ticket « Rapport de faisabilité et recommandation ».

## Verdict du socle

**L'éditeur se monte comme une bibliothèque React ordinaire.** Aucun
« envelope » KIE, aucun code recopié ni modifié : `@kie-tools/dmn-editor`
et `@kie-tools/dmn-marshaller` sont déclarés en dépendances npm,
l'éditeur est rendu avec `createRoot` dans un custom element, et
l'aller-retour XML (ouverture, ajout de règle, réexport DMNDI compris,
réouverture identique) est vérifié par les tests.

## Versions

| Quoi | Version |
|------|---------|
| `@kie-tools/dmn-editor` | 10.2.0 (dernière publiée sur npm) |
| `@kie-tools/dmn-marshaller` | 10.2.0 |
| React **imposé par KIE** | `>=17.0.2 <19.0.0` → **React 18.3.1** (React 19 impossible) |
| DMN « latest » du marshaller | **1.6** (`DMN_LATEST_VERSION`) |
| Node / outillage | Node 22, Vite 8 (rolldown), Vitest 5 (mode navigateur), TypeScript 6 |

## Tailles construites

| Artefact | Brut | Gzip |
|----------|------|------|
| `urban-dmn.js` (bundle complet, React compris) | 11,3 Mo | 2,72 Mo |
| `urban-dmn.css` | 2,2 Mo | 655 ko |
| Roue Python `urban_dmn-0.1.0-py3-none-any.whl` | 8,9 Mo | — |

3 637 modules bundlés. Le poids vient des dépendances de l'éditeur :
**PatternFly 5** (react-core, react-icons, react-styles — l'essentiel
du CSS), **reactflow 11** (le DRD), **Monaco** via
`@kie-tools/feel-input-component` (édition FEEL), **elkjs**
(auto-layout), moment, immer, zustand.

## Contraintes constatées

- **React 18 imposé** (peer dep `<19`). L'hôte n'est pas concerné :
  React est bundlé dans le composant, mais on ne peut pas suivre
  React 19.
- **Imports profonds obligatoires** : `@kie-tools/dmn-editor` n'a ni
  `main`, ni `types`, ni `exports` dans son package.json ; on importe
  `@kie-tools/dmn-editor/dist/DmnEditor`. Le marshaller, lui, a un
  `main` correct.
- **Bundler obligatoire** : les `dist/` KIE sont en ESM avec des
  imports relatifs **sans extension** (`./schemas/...`), invalides en
  Node pur. Vite les résout sans configuration ; pas de SSR ni
  d'utilisation Node possible telle quelle.
- **DOM requis même pour le XML** : le marshaller passe par
  `DOMParser` → tous les tests (aller-retour compris) tournent en
  mode navigateur (Vitest + Playwright/Chromium), pas en Node.
- **CSS global** : l'éditeur importe `@patternfly/react-core/…/base.css`
  et le CSS de reactflow. Rendu en light DOM pour l'instant : le CSS
  (2,2 Mo) peut déborder sur la page hôte. L'isolation (shadow DOM /
  variables CSS) est l'objet du ticket « Composant web isolé et thème ».
- **`locale` est une prop obligatoire** de `DmnEditor` (`"en"` ici).
- Vite externalise `node:path` (importé par `dmn-language-service`) et
  `node:stream` (via `sax`) : avertissement au build, aucun impact
  constaté à l'exécution dans le navigateur.

## Aller-retour vérifié (tests)

- DMN **1.5** ouvert, mis à niveau en mémoire ; ajout d'une règle à la
  table ; réexport **DMN 1.6** valide, **DMNDI compris** ; réouverture
  strictement identique (égalité profonde des modèles normalisés).
- Fichier **DMN 1.3 produit par Camunda Modeler** (namespace camunda
  inclus) : s'ouvre sans erreur, DRD affiché.
- Fichier **vide** ou **XML invalide** : message d'erreur dans le
  composant, la page reste vivante, un fichier valide rouvre ensuite.
- Un déplacement de nœud dans le DRD déclenche `onModelChange`
  (debouncé par l'éditeur), réémis en événement `urban-dmn-change`.

## Contournements nécessaires

Aucun sur le code KIE. Détails d'intégration seulement :

- tests de drag : d3-drag exige des `MouseEvent` synthétiques avec
  `view: window` et des `mousemove`/`mouseup` dispatchés sur `window` ;
- l'édition de la table de décision n'a pas été automatisée en test UI
  (la règle est ajoutée au niveau du modèle, ce que fait l'éditeur en
  interne via immer) ; la vérification visuelle passera par le site de
  démonstration.

## Reste à vérifier (tickets suivants)

- Isolation shadow DOM et thème par variables CSS (PatternFly le
  supporte-t-il dans un shadow root ? Monaco ?).
- Points d'extension : délégués de l'hôte, références, rendu de
  cellule.
- Ouverture de la table de décision (boxed expressions) en conditions
  réelles sur le site de démonstration.
