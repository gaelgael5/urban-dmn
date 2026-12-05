# urban-dmn

Éditeur de décisions **DMN** en composant web (`<urban-dmn>`), construit
sur l'éditeur DMN React d'[Apache KIE](https://github.com/apache/incubator-kie-tools),
et livré en **paquet Python** servi depuis FastAPI / Starlette.

**Démonstration** : https://gaelgael5.github.io/urban-dmn/ ·
**PyPI** : https://pypi.org/project/urban-dmn/ (`pip install urban-dmn`)

> Étude de faisabilité conclue — rapport et recommandation dans
> [`docs/faisabilite.md`](docs/faisabilite.md) (verdict : l'éditeur
> KIE se monte en bibliothèque React ordinaire ; option recommandée :
> l'éditeur complet enveloppé).

## Ce que fait le dépôt

- **Front React + TypeScript** : le composant `<urban-dmn>` monte
  l'éditeur DMN d'Apache KIE (`@kie-tools/dmn-editor`) et lit/écrit le
  XML DMN avec `@kie-tools/dmn-marshaller`. Les paquets KIE sont des
  **dépendances npm ordinaires** : aucun code KIE n'est recopié ni
  modifié.
- **Paquet Python `urban-dmn`** : embarque le JS et le CSS construits
  et les sert depuis une application FastAPI / Starlette :

  ```python
  from fastapi import FastAPI
  import urban_dmn

  app = FastAPI()
  urban_dmn.mount(app, "/api/dmn")
  ```

  La page charge ensuite `/api/dmn/urban-dmn.js` (module ES) et
  `/api/dmn/urban-dmn.css`, puis utilise l'élément `<urban-dmn>` :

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

## Propriétés (la grille de propriétés de l'hôte)

L'hôte masque le panneau de l'éditeur (`hide-properties-panel`) et
affiche le sien, par l'API de propriétés. S'il porte aussi la
modélisation des données, `hide-data-types` cache l'onglet « Data
types » (le modèle et ses types restent intacts) :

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
met à jour les expressions FEEL qui citent l'élément. Valeur refusée :
`UrbanDmnError` (`propriete_inconnue`, `valeur_invalide`…), rien
n'est écrit. L'éditeur embarqué n'a pas d'annulation (Ctrl+Z) :
l'historique, s'il en faut un, est à l'hôte. Détail :
[`docs/contrat.md`](docs/contrat.md).

## Exports (standard urban-*)

Le composant produit lui-même ses exports, selon le standard commun
aux composants `urban-*` : une méthode dit ce qu'il sait faire, une
autre produit le fichier.

```js
const caps = await editor.getExportCapabilities();
// formats : svg et png du schéma (genre « drd »), dmn (XML avec DMNDI)
const { content, filename } = await editor.exportDiagram({
  format: "png", options: { scale: 2, background: "#ffffff" }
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

## Isolation et thème

Le composant rend l'éditeur dans un **Shadow DOM** : ses 2,2 Mo de
CSS (PatternFly…) ne touchent pas la page hôte, et les styles de la
page n'altèrent pas l'éditeur. Les panneaux flottants portés dans
`document.body` (popover « Overlays »…) sont stylés par une feuille
document confinée aux classes propriétaires (`.pf-*`, `.kie-*`…).

Le thème se règle par variables CSS sur l'élément :

```js
import { applyTheme, OSSIE_THEME, KIE_THEME } from "urban-dmn";

applyTheme(editor, OSSIE_THEME);   // bascule à chaud, sans recharger
```

Variables disponibles : `--urban-dmn-font-family`,
`--urban-dmn-font-family-mono`, `--urban-dmn-accent`,
`--urban-dmn-background`, `--urban-dmn-surface`, `--urban-dmn-text`,
`--urban-dmn-border`. Sans variable, l'éditeur garde l'apparence KIE
d'origine.

Si votre hébergement ne sert pas `urban-dmn.css` à côté de
`urban-dmn.js`, passez le CSS vous-même :

```js
import { provideEditorCss } from "urban-dmn";
provideEditorCss(cssText);
```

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

## Ce que le dépôt emprunte à Apache KIE

L'éditeur (`@kie-tools/dmn-editor`), le marshaller
(`@kie-tools/dmn-marshaller`) et leurs dépendances proviennent
d'[Apache KIE Tools](https://github.com/apache/incubator-kie-tools),
publiés sous licence **Apache-2.0**. Ils sont consommés tels quels
depuis npm et embarqués (bundlés) dans le JS construit.

Ce dépôt est lui aussi sous licence [Apache-2.0](LICENSE).
