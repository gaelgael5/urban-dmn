# urban-dmn

Éditeur de décisions **DMN** en composant web (`<urban-dmn>`) : le
**schéma des exigences de décision** (DRD) et la **table de décision**,
dessinés par le composant lui-même, en français — et livré en **paquet
Python** servi depuis FastAPI / Starlette. Il sert à **décrire** un
métier : rien n'est exécuté, les cellules des tables sont du texte
libre.

**Démonstration** : https://gaelgael5.github.io/urban-dmn/ ·
**PyPI** : https://pypi.org/project/urban-dmn/ (`pip install urban-dmn`)

> Jusqu'à la 0.3.0, le composant enveloppait l'éditeur DMN d'Apache
> KIE (étude dans [`docs/faisabilite.md`](docs/faisabilite.md)). Depuis
> la **1.0.0**, il a son propre éditeur : chaque besoin d'intégration
> devenait un contournement des internes de KIE (voir `CHANGELOG.md`).

## Ce que fait le dépôt

- **Front React + TypeScript** : le composant `<urban-dmn>` dessine
  le schéma avec React Flow et la table en HTML, et lit/écrit le XML
  DMN avec le marshaller d'Apache KIE (`@kie-tools/dmn-marshaller`),
  dépendance npm ordinaire.
- **Paquet Python `urban-dmn`** : embarque le JS construit
  et les sert depuis une application FastAPI / Starlette :

  ```python
  from fastapi import FastAPI
  import urban_dmn

  app = FastAPI()
  urban_dmn.mount(app, "/api/dmn")
  ```

  La page charge ensuite `/api/dmn/urban-dmn.js` (module ES) — et,
  facultatif, `/api/dmn/urban-dmn.css` (taille de l'élément) — puis
  utilise l'élément `<urban-dmn>` :

  ```html
  <link rel="stylesheet" href="/api/dmn/urban-dmn.css" />
  <script type="module" src="/api/dmn/urban-dmn.js"></script>
  <urban-dmn></urban-dmn>
  <script type="module">
    const editor = document.querySelector("urban-dmn");
    editor.setXml(monXmlDmn);          // DMN 1.0 → 1.6, mis à niveau en mémoire ;
                                       // la vue se cadre sur tout le dessin
    editor.addEventListener("urban-dmn-change", () => {
      const xml = editor.getXml();     // réexport DMN 1.6, DMNDI compris
    });
  </script>
  ```

## Le geste d'enregistrement (côté hôte)

Pas de bouton « Enregistrer » dans le composant : la persistance
appartient à l'hôte. À chaque modification, il récupère tout ce que
sa galerie affichera sans rouvrir l'éditeur :

```js
editor.addEventListener("urban-dmn-change", async () => {
  const xml = editor.getXml();          // le fichier .dmn
  const svg = await editor.getDiagramSvg();  // la vignette
  const resume = editor.getSummary();   // compteurs + références
  // → l'hôte écrit les trois dans son brouillon
});
```

`getSummary()` rend `{ decisions, donneesEntree, sourcesAutorite,
bkm, references }`. Pour créer un fichier neuf avant d'ouvrir
l'éditeur : `UrbanDmnElement.emptyXml({ name, namespace })` rend un
DMN minimal valide.

## Choisir la table à ouvrir

```js
editor.decisions();  // [{ elementId, nom, aTable }] — modèle courant, dessinées ou non
editor.openDecisionTable(choix.elementId);
```

## Rechercher et sélectionner un élément

Même contrat que les autres composants urban-*. `search` cherche
parmi les éléments dessinés sur le schéma, rattachés ou non à un
objet carto, ceux dont le libellé contient le texte, sans tenir
compte de la casse ni des accents. La clé est celle de l'objet carto
si l'élément est rattaché (`urban:reference`), sinon son id DMN.
L'identifiant `id` (3.1.0) désigne l'objet par son type et sa clé
(`application/ACME`), comme urban-bpmn : deux objets de même clé et de
types différents restent deux résultats. `select` les sélectionne et
les amène dans l'écran.

```js
const trouves = await editor.search("client");  // [{ cle, id, libelle }]
editor.select(trouves[0].id);                     // true, ou false si non dessiné
```

Pour filtrer sur ce que le composant ne connaît pas (propriétés,
objets reliés dans le catalogue de l'hôte), le délégué `search` reçoit
**tous** les éléments cherchés, avec le verdict du composant
(`trouve`) et la marque `rattache` (`cle` est alors une clé d'objet
carto, sinon un id DMN), et rend les identifiants (`id`) à garder,
dans l'ordre voulu :

```js
editor.setXml(xml, { referencedObjects: [
  { cle: "OBJ-42", type: "donnee", nom: "Score de risque client",
    proprietes: { responsable: "X" } }
] });
editor.delegates = {
  async search(texte, candidats) {
    // c.objet : { cle, type, nom, proprietes } — ce que l'hôte a donné
    return candidats
      .filter((c) => c.trouve && c.rattache
        && c.objet.proprietes?.responsable === "X")
      .map((c) => c.id);
  }
};
```

Sans délégué, `candidats.filter((c) => c.trouve)` est exactement le
résultat par défaut. Détail : [`docs/contrat.md`](docs/contrat.md),
section « Délégués ».

## Propriétés (la grille de propriétés de l'hôte)

L'éditeur n'a pas de panneau de propriétés interne : l'hôte affiche
le sien, par l'API de propriétés :

```js
editor.addEventListener("urban-dmn-selection", (e) => {
  const [sel] = e.detail.selection;
  if (!sel) return;
  const props = editor.getElementProperties(sel.elementId);
  // props.champs : les champs de cette nature, dans l'ordre d'affichage
});
editor.getPropertyChoices();   // types de donnée, langages (libellé + URI)
editor.setElementProperties(id, { nom: "Éligibilité" });   // écriture partielle
editor.setModelProperties({ langageExpression: "https://www.omg.org/spec/DMN/20240513/B-FEEL/" });
```

Une écriture qui change le modèle émet un `urban-dmn-change` et rend
`true` ; sans changement, `false` et aucun événement. Un renommage
ne réécrit pas les expressions (texte libre) : seules les colonnes de
table dont l'expression d'entrée est exactement l'ancien nom le
suivent. Valeur refusée : `UrbanDmnError` (`propriete_inconnue`,
`valeur_invalide`…), rien n'est écrit. Les écritures de l'hôte
s'annulent comme les gestes de l'utilisateur (Ctrl+Z, Ctrl+Y). Détail :
[`docs/contrat.md`](docs/contrat.md).

## Exports (standard urban-*)

Le composant produit lui-même ses exports, selon le standard commun
aux composants `urban-*` : une méthode dit ce qu'il sait faire, une
autre produit le fichier.

```js
const caps = await editor.getExportCapabilities();
// formats : svg et png du schéma (genre « drd ») ou d'une table de
// décision (genre « decision-table »), dmn (XML avec DMNDI)
const { content, filename } = await editor.exportDiagram({
  format: "png", options: { scale: 2, background: "#ffffff" }
});
// l'image d'une table, désignée par l'id DMN de sa décision
const table = await editor.exportDiagram({
  format: "svg", genre: "decision-table", options: { decision: "_risque" }
});
```

L'export est dessiné **depuis le modèle**, pas depuis l'écran : il
marche sur un éditeur caché, hors écran ou jamais mis dans la page.
Sans élément, `exportDmn(xml, requête)` fait la même chose. Côté
serveur, le paquet Python publie les capacités dans
`static/export-capabilities.json`.

## Contrat et erreurs

La surface publique (attributs, propriétés, méthodes, événements,
codes d'erreur, variables CSS, délégués) est **figée** dans
[`docs/contrat.md`](docs/contrat.md), avec sa politique semver ; ce
qui n'y figure pas est interne.

Chaque erreur émet `urban-dmn-error` avec un **code stable** — l'hôte
affiche ses propres messages sans parser les textes :

```js
editor.addEventListener("urban-dmn-error", (event) => {
  const { code, operation } = event.detail;  // ex. "lecture_seule", "addReferencedNode"
  afficherToast(messagesHote[code]);
});
```

Les méthodes lèvent en plus une `UrbanDmnError` portant le même
`code` ; `setXml` ne lève jamais (le code est dans `lastErrorCode`).

## Éditer

Dans le composant (hors lecture seule) :

- **schéma** : palette (glisser ou cliquer), relier depuis le point de
  liaison d'un nœud (le type de lien suit la norme DMN), déplacer,
  redimensionner, renommer (double-clic), supprimer (Suppr) ;
  « Ouvrir la table » sur une décision sélectionnée ;
- **table** : cellules en texte libre (Entrée valide, Maj+Entrée va à
  la ligne, Échap annule), règles et colonnes, politique de résultat ;
- **annuler / rétablir** : Ctrl+Z, Ctrl+Y, et deux boutons. Une
  écriture de l'hôte par l'API s'annule comme un geste.

Chaque modification émet un `urban-dmn-change`.

## Isolation et thème

Le composant se rend dans un **Shadow DOM** : ses styles ne touchent
pas la page hôte, et les styles de la page n'altèrent pas l'éditeur.
Rien n'est chargé ni ajouté au document.

Le thème se règle par variables CSS sur l'élément :

```js
import { applyTheme, OSSIE_THEME, KIE_THEME } from "urban-dmn";

applyTheme(editor, OSSIE_THEME);   // bascule à chaud, sans recharger
```

Variables disponibles : `--urban-dmn-font-family`,
`--urban-dmn-font-family-mono`, `--urban-dmn-accent`,
`--urban-dmn-background`, `--urban-dmn-surface`, `--urban-dmn-text`,
`--urban-dmn-border`. Sans variable, l'éditeur a une apparence neutre
(`KIE_THEME`, nom gardé des versions 0.x).

## Points d'extension (références hôte)

Comme `urban-bpmn`, le composant ne connaît pas les objets de
l'application hôte : c'est elle qui les fournit. Un élément rattaché
porte la clé de l'objet dans une extension
`<urban:reference cle="…" type="…"/>` (même balise et même espace de
noms qu'`urban-bpmn`), qui survit à l'enregistrement et à la
réouverture — y compris dans les autres outils DMN, qui l'ignorent.

```js
const editor = document.querySelector("urban-dmn");

// le délégué fournit les noms
editor.delegates = {
  resolveObjectName: ({ cle }) => catalogue.get(cle)?.nom
};

// boîte à outils côté hôte : poser un objet crée une Input Data
// (kind : "inputData" par défaut, "knowledgeSource", "decision", "bkm")
editor.addReferencedNode({ cle: "OBJ-42", type: "business-object",
                           position: { x: 640, y: 260 } });

// rattacher après coup un élément existant : Input Data, Knowledge
// Source, Decision ou BKM (sinon UrbanDmnError element_non_rattachable)
editor.setElementReference("_remise", { cle: "REG-7", nom: "Remise fidélité" });

// à l'ouverture, l'hôte remet les noms à jour
editor.setXml(xml, { referencedObjects: [
  { cle: "OBJ-42", nom: "Score de risque client" }
] });

editor.references();   // → [{ cle, type, elementId, nom }]
```

## Démonstration

Le même contenu de démonstration (décision « Remise accordée »,
trois vues dont schéma + table côte à côte, deux thèmes, boîte à
outils d'hôte factice, panneau XML) est livré deux fois :

- **Page statique** (GitHub Pages) : `npm run build:site`, servie
  depuis `dist-site/` — le composant est embarqué dans le bundle.
- **Application FastAPI** (`demo/`) : la roue Python est installée
  et `urban_dmn.mount` sert le composant — le chemin d'intégration
  réel. En local :

  ```bash
  npm run build:python
  PYTHONPATH=python python -m uvicorn demo.app:app
  ```

  Sur une machine de dev/test, déploiement par le script unique
  idempotent :

  ```bash
  ./dev-deploy.sh [branche]
  ```

  (standard « Instance de dev/test » : pull + ré-exécution si le
  dépôt change, `.env` complété sans écrasement, build/up Docker,
  smoke `/health` ; port et nom de stack via `URBAN_DMN_DEV_PORT`
  et `COMPOSE_PROJECT_NAME` dans `demo/.env`.)

## Développement

```bash
npm install
npm run all            # lint + typecheck + tests (navigateur) + build
npm run build:python   # assemble python/urban_dmn/static
```

Côté Python :

```bash
python -m build --wheel python/
python -m pytest python/tests
```

## Ce que le dépôt emprunte

- Le marshaller DMN (`@kie-tools/dmn-marshaller`) d'[Apache KIE
  Tools](https://github.com/apache/incubator-kie-tools), licence
  **Apache-2.0**, consommé tel quel depuis npm.
- [React Flow](https://reactflow.dev) 11, licence **MIT**, pour le
  dessin et les gestes du schéma.

Les formes du schéma reprennent celles de l'éditeur KIE 10.2.0, pour
que les fichiers dessinés avec les versions 0.x gardent leur aspect.

Ce dépôt est lui aussi sous licence [Apache-2.0](LICENSE).
