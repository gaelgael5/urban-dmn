# Rapport de faisabilité et recommandation

Étude menée du 30 novembre 2026 (epic « Faisabilité : éditeur DMN
React en composant web, sur l'éditeur d'Apache KIE »). Les annexes,
plus bas, donnent les constats détaillés de chaque ticket ; cette
première partie est la synthèse pour décider. **Le rapport
recommande, Gael décide.**

## Ce qui marche, ce qui ne marche pas

| Point vérifié | Verdict | Classement |
|---|---|---|
| Monter l'éditeur KIE hors de son « envelope », en bibliothèque React ordinaire | ✅ marche | API prévue |
| Aller-retour d'un fichier : DMN 1.0→1.6 ouvert, modifié, réexporté (DMNDI compris), réouvert identique | ✅ marche | API prévue (marshaller) |
| Fichier d'un autre outil (Camunda Modeler, DMN 1.3) | ✅ s'ouvre | API prévue |
| XML invalide ou vide : message, page vivante | ✅ marche | côté urban-dmn |
| Isolation Shadow DOM, dans les deux sens, page hostile comprise | ✅ marche | contournement propre (`:root` → `:host`) |
| Panneaux flottants portés dans `document.body` (Overlays…) | ✅ stylés et placés | contournement propre (feuille document filtrée CSSOM) |
| Thème par variables CSS (polices, couleurs, fonds), bascule à chaud | ✅ marche | contournement propre (tokens PF remappés) |
| Remplissages/traits des nœuds du DRD par le thème CSS global | ❌ non thémables | les valeurs par défaut sont posées par le code (SVG) |
| Couleurs **par nœud** (fond, trait, police) portées par le fichier | ✅ marche | API prévue — styles DMNDI du standard (`FillColor`/`StrokeColor`/`FontColor`), rendus d'office (`enableCustomNodeStyles` actif par défaut) ; vérifié en navigateur |
| Boîte à outils de l'hôte (pose d'un objet → Input Data / Knowledge Source) | ✅ marche | contournement propre (mutations exportées de KIE) ; pose programmatique, pas de drag natif |
| Délégué de l'hôte (nom à la pose) | ✅ marche | côté urban-dmn |
| Référence `urban:reference` (clé hôte dans le XML, survit à la réouverture) | ✅ marche | API prévue (extensions préservées — sauf texte interne des éléments inconnus) |
| Noms remis à jour à l'ouverture par la liste de l'hôte | ✅ marche | côté urban-dmn |
| Rendu personnalisé d'une cellule de table | ❌ | impossible sans modifier KIE (mécanisme interne non exposé) |
| Vue table seule | ✅ marche | API prévue (`openBoxedExpressionEditor`) |
| Retour au schéma | ✅ marche | contournement **fragile** (clic DOM sur « Back to Diagram », aucune API) |
| Vue schéma + table côte à côte (la vue Ossie-studio) | ✅ marche | deux instances synchronisées par XML |

Le tout est couvert par 25 tests navigateur, 8 pytest et un test de
fumée du site de démonstration (10 vérifications), verts en CI.

## Coût de possession (option A : éditeur complet)

- **React imposé : 18** (`>=17 <19`) — bundlé dans le composant,
  l'hôte n'est pas contraint ; mais pas de React 19 tant que KIE ne
  bouge pas.
- **Tailles livrées** : JS 11,3 Mo (2,72 Mo gzip), CSS 2,2 Mo
  (655 ko gzip), roue Python 8,9 Mo. Embarqué : PatternFly 5,
  reactflow 11, Monaco (FEEL), elkjs, moment, immer, zustand.
- **Cadence des versions KIE** : 2 versions npm à ce jour
  (10.1.0 → 10.2.0, neuf mois et demi d'écart). Churn faible — peu
  de montées à absorber — mais corrections amont lentes.
- **Ce qui risque de casser à chaque montée de version** (gardé par
  tests) : les imports profonds (`dist/…`, pas d'`exports` map), la
  mutation interne `addStandaloneNode`, le sélecteur du bouton
  « Back to Diagram », le préfixe CSS `.pf-v5-*` (une montée
  PatternFly 6 casserait la feuille de portails ET le mapping de
  thème), le gel immer des modèles émis.
- **Divers** : bundler obligatoire (dist ESM sans extensions),
  `DOMParser` requis même pour parser (tests en navigateur), console
  bavarde (« ID RANDOMIZER » à chaque ouverture).

## Le plan B, essayé (table KIE seule + DRD maison)

Essai réel (`test/browser/plan-b.spec.js`, vert en CI) :
`@kie-tools/boxed-expression-component` monté **seul**, sans
DmnEditor ni reactflow, avec la table « Remise accordée » du fichier
d'exemple. **Il tient debout** : une trentaine de lignes d'hôte
React (expression + onExpressionChange + largeurs), la table se rend
avec ses règles et sa politique de résultat.

- **Taille mesurée** : JS 6,2 Mo (1,37 Mo gzip) — la moitié de
  l'option A — mais CSS 2,0 Mo quasi identique : PatternFly et
  Monaco restent.
- **Ce que le plan B abandonne** : tout le DRD de KIE — à
  reconstruire en React Flow (nœuds DMN, exigences, aller-retour
  DMNDI, auto-layout, sélection/clavier), plusieurs semaines de
  travail et la partie la plus riche de l'éditeur ; les panneaux
  Propriétés / Data types / Included models ; les évolutions
  gratuites de l'éditeur amont.
- **Ce que le plan B n'améliore PAS** : le rendu personnalisé de
  cellule reste impossible — `BoxedExpressionEditor` n'expose pas
  plus le mécanisme interne que `DmnEditor`. (Descendre encore d'un
  étage, sur BeeTable directement, le rendrait accessible, au prix
  de réécrire l'orchestration de la table sur une API encore plus
  interne.)
- **Ce qu'il gagnerait** : un DRD entièrement à notre main (drag
  natif depuis la palette hôte, nœuds thémables, interactions
  Ossie-studio sans contournement).

## Recommandation

**Option A — l'éditeur complet enveloppé : recommandée.** L'étude a
levé les inconnues une à une et tout le chemin critique est prouvé
par des tests ; les contournements restants sont petits, localisés
et gardés. Ce qu'on accepte en la choisissant : pas de rendu
personnalisé de cellule (à ne pas promettre dans Ossie-studio, ou à
porter en PR amont chez Apache KIE), une pose d'objets programmatique
(pas de drag natif), des nœuds non thémables en profondeur, 11 Mo de
JS, et deux contournements à surveiller aux montées de version.

**Option B — table seule + DRD maison : ne la prendre que si le DRD
de KIE devient bloquant** (UX de pose, thème profond des nœuds,
interactions spécifiques). Elle coûte l'essentiel de la valeur
(reconstruire DRD + DMNDI), ne débloque pas le rendu de cellule, et
garde quand même 6 Mo de JS et le CSS PatternFly.

**Option C — renoncer** : plus d'édition DMN dans Ossie-studio ;
au vu des résultats, rien dans l'étude ne la justifie.

## Estimation grossière de l'epic suivant (option A)

« Contrat complet et paquet PyPI, comme urban-bpmn » : stabiliser le
contrat (événements fins, lecture seule, erreurs typées, API gelée)
2–4 j ; tests de garde des contournements et montée 10.x simulée
1–2 j ; publication PyPI + versioning + workflow `publish.yml` ~1 j ;
finitions thème / i18n / accessibilité 1–2 j. **Ordre de grandeur :
une à deux semaines**, sans inconnue de faisabilité restante.

---

# Annexes — constats détaillés par ticket

# Faisabilité — éditeur DMN d'Apache KIE hors de son environnement

Constats du ticket « Socle : l'éditeur DMN d'Apache KIE ouvre et
réenregistre un fichier DMN » (30 novembre 2026).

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

---

# Ticket « Composant web isolé et thème par variables CSS »

## Verdict de l'isolation

**Le Shadow DOM fonctionne.** L'éditeur complet (DRD reactflow,
onglets, panneau Propriétés) tourne dans un shadow root sans
modification du code KIE. Vérifié par tests sur une page hostile
(`* { font-family: serif !important; color: red !important }`) :
l'éditeur n'est pas altéré par la page, la page n'est pas altérée
par l'éditeur, et le même composant s'utilise depuis une page sans
framework et depuis une application React 18.

## Ce qu'il a fallu faire (sans toucher KIE)

- **`:root` → `:host`** : PatternFly déclare tous ses tokens sur
  `:root`, qui ne matche jamais dans un shadow tree. Le CSS construit
  est adopté (`adoptedStyleSheets`, une seule feuille partagée entre
  instances) après réécriture `:root` → `:host` et `body` → `:host`.
- **Chargement du CSS** : en production le composant récupère
  `urban-dmn.css` à côté de son propre module (`import.meta.url`) ;
  API publique `provideEditorCss(css)` pour les hébergements qui
  servent le CSS ailleurs ; repli dev sur les balises injectées par
  Vite.
- **Re-fixer les propriétés héritées** : les règles `!important` de
  la page s'appliquent à l'élément `<urban-dmn>` lui-même et
  s'héritent dans le shadow ; le conteneur interne re-déclare police,
  couleur, taille.

## Éléments flottants (le point de rupture annoncé)

- **Panneau Propriétés** : PF Drawer, reste dans le shadow — aucun
  problème.
- **Boutons de zoom** : infobulles natives (`title`), rendues par le
  navigateur — aucun problème.
- **Panneau « Overlays »** : PF **Popover porté dans
  `document.body`**, hors du shadow — s'affiche au bon endroit
  (Popper calcule à travers le shadow) mais sans styles. Résolu par
  une **seconde feuille au niveau document, filtrée par CSSOM** : on
  ne garde que les règles dont tous les sélecteurs commencent par un
  préfixe de classe propriétaire (`.pf-`, `.kie-`, `.react-flow`,
  `.monaco`…) — 3 600 règles sur 3 942 — et les règles de tokens
  `:root` sont réémises sur les racines de portail ; les resets
  globaux sont écartés. La page hôte n'utilise aucune de ces classes,
  donc rien ne fuit.
- **Impasse constatée** : `@scope` était la première piste, mais les
  sélecteurs nus n'y matchent pas la racine du scope, or tout le
  style du popover PF part de variables posées sur sa racine.
- **Limites résiduelles** : les règles `!important` de la page hôte
  atteignent les panneaux portés (ils vivent dans `document.body`) ;
  la police y est re-forcée via la variable de thème, les couleurs
  sont laissées à la cascade. Et si la page hôte utilise elle-même
  PatternFly 5, des collisions de classes sont possibles.

## Thème par variables CSS

Variables publiques (`--urban-dmn-font-family`, `-font-family-mono`,
`-accent`, `-background`, `-surface`, `-text`, `-border`), mappées
sur les tokens PatternFly de `:host`, valeurs d'origine PF5 en repli
— sans variable, l'éditeur garde son apparence KIE. Deux thèmes de
démonstration : `KIE_THEME` et `OSSIE_THEME` (fond `#eef3f4`, accent
`#0f5c55`, texte `#13232e`, IBM Plex). Bascule à chaud vérifiée par
test, modèle conservé, portails inclus (`applyTheme` pose aussi les
variables sur `document.documentElement` pour les panneaux portés —
donc un seul thème par document).

- **Se thème par variables** : polices, couleurs de texte, fonds,
  accent (liens, états actifs), bordures — schéma, panneaux et
  popovers compris.
- **Demande une surcharge de règles internes** : le fond de la
  surface du DRD (`.react-flow__pane`).
- **A priori impossible sans toucher KIE** : changer par le thème
  CSS les remplissages et traits PAR DÉFAUT des nœuds du DRD, posés
  en SVG inline par le code de l'éditeur. **Nuance vérifiée depuis**
  (question de Gael, maquette de coloration sémantique) : les
  couleurs **par nœud** passent par les styles DMNDI du standard
  (`dmndi:DMNStyle` sur la shape : `FillColor`, `StrokeColor`,
  `FontColor`), que l'éditeur rend d'office — elles voyagent dans le
  fichier et peuvent être posées par programme selon la sémantique
  hôte. Pas de tirets/pointillés dans le standard : surcharge CSS
  ciblée possible (les nœuds portent `data-id`), à vérifier. Pas de
  second libellé dans le nœud sans toucher KIE.

## Divers

- L'éditeur est très bavard en console (« ID RANDOMIZER: … » à
  chaque ouverture de fichier) ; pas d'interrupteur trouvé à ce
  stade.
- Coût unique de préparation des feuilles : ~160 ms (parse CSSOM du
  CSS de 2,2 Mo + filtrage).

---

# Ticket « Points d'extension : délégués de l'hôte, références, rendu d'une cellule »

Classement des cinq points, avec pour chacun : **faisable par une API
prévue**, **faisable en contournant** (comment, et le risque), ou
**impossible sans modifier KIE**.

## 1. Boîte à outils de l'hôte → **faisable en contournant, proprement**

L'éditeur KIE n'a aucune API pour ajouter des entrées à sa palette
(le panneau « DRG nodes » est fermé ; « external nodes » ne sert que
les modèles DMN inclus). Le contournement retenu : la boîte à outils
vit **dans la page hôte**, hors de l'éditeur, et la pose passe par
`urban-dmn.addReferencedNode({cle, type, kind, position})`, qui crée
l'Input Data (ou la Knowledge Source) **avec les mutations exportées
de KIE** (`@kie-tools/dmn-editor/dist/mutations/addStandaloneNode` :
nœud + shape DMNDI d'un coup). Risque de montée de version : ces
mutations sont une API interne non documentée mais publiée ;
signature stable à surveiller à chaque bump — un test la couvre.
Limite : pas de glisser-déposer natif sur le canevas à ce stade
(la pose est programmatique, position fournie par l'hôte).

## 2. Délégué de pose → **faisable** (via le même contournement)

`element.delegates = { resolveObjectName({cle, type}) }` : appelé à
la création quand aucun nom n'est fourni. Vérifié par test.

## 3. Référence dans le XML → **faisable par l'API prévue du marshaller**

La balise d'`urban-bpmn` est reprise telle quelle :
`<urban:reference cle="…" type="…"/>` dans `extensionElements`,
espace de noms `https://github.com/gaelgael5/urban-bpmn/schema/1.0`
(déclaré sur `definitions` s'il manque). Le marshaller représente
`extensionElements` en JSON par nom qualifié et **préserve les
éléments inconnus et leurs attributs** au parse → build, normalize
compris. La clé survit à enregistrement + réouverture (testé),
y compris après une édition dans l'éditeur. **Nuance** : le TEXTE
interne des éléments inconnus est perdu (`<x>texte</x>` → `<x/>`) ;
notre référence n'utilise que des attributs, donc sans impact — mais
une extension étrangère à contenu textuel serait amputée. Autre
nuance : la lecture est fidèle au préfixe réel du document (on
résout le préfixe lié à l'espace de noms urban, quel qu'il soit).

## 4. Noms à jour à l'ouverture → **faisable** (côté urban-dmn)

`setXml(xml, { referencedObjects: [{cle, nom}] })` renomme les
éléments rattachés (nœud + variable) ; `refreshReferencedNames()`
pour les mises à jour ultérieures. L'hôte reste la source de vérité
des noms. Vérifié par test, DRD et XML réexporté compris.

## 5. Rendu d'une cellule de table → **impossible sans modifier KIE**

Le mécanisme existe **à l'intérieur** de
`@kie-tools/boxed-expression-component` (prop
`cellComponentByColumnAccessor` de BeeTable), mais la chaîne
`DmnEditor → BoxedExpressionEditor → DecisionTableExpression →
BeeTable` le fixe en dur : rien n'est exposé dans les props de
`DmnEditor`. Contournements envisageables, tous déconseillés :
post-traitement du DOM par MutationObserver (très fragile, casse
probable à chaque montée de version, coût d'entretien élevé) ou fork
du composant (interdit par l'epic). La voie propre serait une PR
amont à Apache KIE exposant un point d'injection de rendu de
cellule. **Coût réel : élevé ; recommandation : ne pas en faire une
exigence du produit.**

## Garde-fous ajoutés

- Les modèles rendus par l'éditeur sont gelés (immer) : toute
  mutation programmatique passe par un clone (`structuredClone`)
  puis une nouvelle identité de modèle, que l'éditeur recharge.
- Une extension inconnue d'un autre outil présente dans le fichier
  d'origine est conservée à l'enregistrement (testé, critère 3 du
  ticket).

---

# Ticket « Site web de démonstration »

Deux livraisons du même contenu : page statique (GitHub Pages,
`site/`, composant embarqué dans le bundle avec `provideEditorCss`)
et application FastAPI (`demo/`, composant servi par
`urban_dmn.mount` — le chemin d'intégration réel). Vérifié par un
test de fumée navigateur (`scripts/smoke-site.mjs`, joué en CI).

## Les vues (dont la vue côte à côte)

- **Table seule** : `openDecisionTable()` — la ref `DmnEditorRef`
  expose `openBoxedExpressionEditor(nodeId)` (API prévue). Notre
  défaut : la première décision qui porte une table de décision.
- **Retour au schéma** : **aucune API KIE** ; `closeDecisionTable()`
  clique le contrôle « Back to Diagram » de l'éditeur
  (`.kie-dmn-editor--boxed-expression-back`) — contournement DOM,
  fragile à une montée de version (couvert par test).
- **Côte à côte (schéma + table), la vue voulue pour Ossie-studio :
  faisable** — un seul éditeur KIE ne montre qu'une vue à la fois,
  donc **deux instances `<urban-dmn>` sur le même XML**,
  synchronisées par l'événement de modification (garde d'égalité
  des XML, pas de ping-pong constaté), la seconde ouverte sur la
  table. Coût : double rendu (~2 × le DOM de l'éditeur) ; resynchro
  = `setXml` + réouverture de la table sur l'instance cible, avec
  réinitialisation de sa vue (acceptable en démo, à lisser pour
  Ossie-studio).

## Déploiement (standard dev-deploy.sh)

Application proportionnée du standard globals à une stack sans
état : shim `dev-deploy.sh` → logique unique
`scripts/deploy-demo.sh` (pull + ré-exécution si le dépôt change,
complétion du `.env` sans écrasement, build/up compose, smoke
`/health`, déclaration d'exposition en hook best-effort). Écarts
consignés dans le script : pas d'`install.sh`/CA, pas de projet
annexes, pas de `--resetdb` (aucune donnée). Le build Docker
(multi-étages node → roue → runtime, roue **installée** et servie
par `mount`, jamais copiée) reste à valider sur une machine de test
— pas de démon Docker exploitable avec le proxy de ce bac à sable.

## Reste à vérifier (tickets suivants)

- Monaco (édition FEEL au clic dans une cellule) dans le shadow
  root : la table s'affiche et s'édite au niveau structure, la
  saisie FEEL n'a pas été automatisée — à vérifier à la main sur le
  site déployé.
- Déploiement effectif de l'application FastAPI sur une machine de
  test (dev-deploy.sh de bout en bout).
