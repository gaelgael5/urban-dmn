# urban-dmn

Éditeur de décisions **DMN** en composant web (`<urban-dmn>`), construit
sur l'éditeur DMN React d'[Apache KIE](https://github.com/apache/incubator-kie-tools),
et livré en **paquet Python** servi depuis FastAPI / Starlette.

> Étude de faisabilité en cours — voir [`docs/faisabilite.md`](docs/faisabilite.md)
> pour les constats (versions, contraintes, tailles, contournements).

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
    editor.setXml(monXmlDmn);          // DMN 1.0 → 1.6, mis à niveau en mémoire
    editor.addEventListener("urban-dmn-change", () => {
      const xml = editor.getXml();     // réexport DMN 1.6, DMNDI compris
    });
  </script>
  ```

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
