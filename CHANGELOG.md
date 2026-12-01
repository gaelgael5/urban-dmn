# Changelog

Politique de version : semver, sur la surface décrite par
[`docs/contrat.md`](docs/contrat.md) — une rupture de ce contrat
impose une version majeure et est annoncée ici.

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
