# Changelog

Politique de version : semver, sur la surface décrite par
[`docs/contrat.md`](docs/contrat.md) — une rupture de ce contrat
impose une version majeure et est annoncée ici.

## 0.4.0 — non publiée

Corrections :

- **Un geste sur deux était perdu** dans l'éditeur (« ça ne fait
  rien, je dois le refaire ») : après une modification, le composant
  repassait à l'éditeur KIE un modèle périmé au rendu suivant (par
  exemple à la sélection du nouvel élément), et KIE effaçait le
  geste en cours. Visible surtout en posant des éléments depuis la
  palette, un dépôt sur deux.
- **Choisir une option dans un menu du panneau de propriétés** (langage
  d'expression, options de police…) n'avait aucun effet : sous
  Shadow DOM, le menu prenait le clic de l'option pour un clic
  extérieur et se fermait avant de le recevoir. Le langage
  d'expression choisi est maintenant écrit dans le fichier et émet
  `urban-dmn-change`.
- `openDecisionTable(id)` juste après la création de la décision
  (`addReferencedNode`) faisait planter l'éditeur : il attend
  maintenant que l'éditeur ait reçu le modèle.
- `setElementReference` sur une annotation de texte répond
  `element_non_rattachable` (et non plus `element_inconnu`).

Ajouts :

- **API de propriétés pour l'hôte** — pour remplacer le panneau de
  l'éditeur par la grille de propriétés de l'hôte :
  `getElementProperties`, `setElementProperties` (écriture
  partielle), `getModelProperties`, `setModelProperties`,
  `getPropertyChoices` (types de donnée et langages d'expression,
  libellé lisible + URI). Nouveaux codes d'erreur
  `propriete_inconnue`, `valeur_invalide`.
- **Decision et BKM rattachables** à un objet de l'hôte, comme les
  Input Data et Knowledge Sources : `kind` accepte `decision` et `bkm`
  dans `addReferencedNode`, le délégué `attach` (commande
  « Rattacher »), `resolveNodeStyle` et `setElementReference`. Valeur
  par défaut inchangée (`inputData`).
- **`decisions()`** : les décisions du modèle courant
  (`{ elementId, nom, aTable }`), pour que l'hôte demande quelle
  table ouvrir.
- **Option `hideDataTypes`** (attribut `hide-data-types`) : cache
  l'onglet « Data types » quand l'hôte porte la modélisation des
  données. Modèle intact ; par défaut, rien ne change.
- **`setXml` cadre la vue sur tout le dessin** (zoom ≤ 100 %), au
  lieu de l'ouvrir sur l'origine : un dessin loin de l'origine ne
  donne plus un écran vide. Sans `urban-dmn-change`, sans toucher
  au fichier. Un élément caché au moment du `setXml` (onglet de
  l'hôte affiché plus tard) est cadré quand il devient visible.

Changement de comportement :

- `addReferencedNode` **sans `position`** pose désormais le nœud au
  centre de la partie visible du schéma, et non plus en (80, 80)
  fixe. Repli sur (80, 80) quand le schéma n'est pas affiché
  (élément caché, de taille nulle, table de décision ouverte). Avec
  `position`, rien ne change.

## 0.3.0 — 5 décembre 2026

Ajouts (aucune rupture du contrat v1) :

- **Exports selon le standard urban-*** (docflow `globals`,
  « STANDARD — Export des composants web urban-* », version 1) :
  `getExportCapabilities()` et `exportDiagram(requête)`, formats
  `svg` et `png` du schéma des exigences (genre `drd`) et `dmn` (XML
  DMN 1.6 avec DMNDI). Options `margin`, `background`
  (`transparent` permis), `scale` (1 à 4, PNG). Rejet par
  `ExportError` (codes du standard) ; l'événement `urban-dmn-error`
  porte le nouveau code `export_impossible` et le champ
  `exportCode`.
- L'export est dessiné **depuis le modèle** (positions, tailles et
  couleurs DMNDI), aux formes de l'éditeur : il ne dépend ni de
  l'affichage ni de l'éditeur embarqué, et marche sur un élément
  caché, hors écran ou jamais attaché.
- Fonction pure `exportDmn(xml, requête)`, sans élément.
- Paquet Python : `static/export-capabilities.json`.

`getDiagramSvg()` reste inchangée (vignette de galerie produite par
l'éditeur).

## 0.2.0 — 1er décembre 2026

**Gel du contrat v1** : la surface publique est décrite et figée par
[`docs/contrat.md`](docs/contrat.md) ; ce qui n'y figure pas est
interne.

Ajouts (aucune rupture de la surface 0.1.x) :

- **Erreurs typées** : événement `urban-dmn-error` (`detail` :
  `{ code, message, operation }`) à chaque erreur, et les méthodes
  lèvent une `UrbanDmnError` portant le même `code`. Codes stables :
  `document_vide`, `xml_invalide`, `aucun_modele`, `lecture_seule`,
  `element_inconnu`, `element_non_rattachable`, `element_sans_forme`,
  `aucune_decision`, `editeur_indisponible`, `erreur_interne`.
  Nouvelle propriété `lastErrorCode` (code du dernier `setXml` en
  échec).
- **Mode lecture seule** : propriété `readOnly` / attribut `readonly`
  — le même éditeur, verrouillé.
- **Sélection remontée à l'hôte** : événement `urban-dmn-selection`,
  propriété `selection`, attribut `hide-properties-panel` (l'hôte
  tient sa propre property grid).
- **Rattachement après coup** : délégué `attach` (commande
  « Rattacher » sur une Input Data / Knowledge Source sélectionnée)
  et méthode `setElementReference`.
- **Suivi de vue** : événement `urban-dmn-view`
  (`{ vue: 'schema' }` / `{ vue: 'table', decisionId }`).
- **Enregistrement outillé** : `getDiagramSvg()` (vignette),
  `getSummary()` (compteurs + références),
  `UrbanDmnElement.emptyXml()` (gabarit vide).
- **Coloration sémantique** : `setNodeStyle` / `getNodeStyle`
  (couleurs en DMNDI, dans le fichier) et délégué `resolveNodeStyle`.

Correctif :

- **La commande « Rattacher » est de nouveau visible et cliquable à
  la souris** : la surface du schéma de KIE la recouvrait (le tiroir
  PatternFly forme une couche à z-index 100). L'éditeur KIE vit
  désormais dans sa propre couche d'empilement, sous les commandes du
  composant. Gardé par un test en vrai clic de souris
  (`test/browser/attach-visible.spec.js`).

Changements de comportement à connaître (hors contrat, mais visibles) :

- Les **messages d'erreur** sont désormais tous en anglais. Ils ne
  font pas partie du contrat : s'appuyer sur `code`.
- `setNodeStyle` / `getNodeStyle` sur un id **inexistant** lèvent
  `element_inconnu` (auparavant le même message que pour un élément
  sans forme).

Robustesse :

- **Sentinelles KIE** : les dépendances aux internes d'Apache KIE
  sont regroupées dans `src/web-component/kie-coupling.ts` et gardées
  (`test/browser/kie-sentinels.spec.js`,
  `scripts/check-kie-deep-imports.mjs`) ; une montée de version de
  KIE qui en casse une échoue en CI avec un message qui dit quoi
  réparer.
- Le contrat écrit est contrôlé par un test : un ajout à la surface
  sans mise à jour de `docs/contrat.md` fait échouer la CI.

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
