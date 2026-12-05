/**
 * Sentinelles KIE — chaque dépendance du composant à un INTERNE
 * d'Apache KIE (src/web-component/kie-coupling.ts) est gardée ici.
 * Une montée de version de KIE qui en casse une fait échouer la
 * sentinelle avec un message « SENTINELLE KIE — … / À réparer : … »
 * qui dit quoi réparer, au lieu d'une dégradation silencieuse.
 *
 * Contre l'artefact CONSTRUIT pour le CSS (`npm run build` d'abord,
 * comme isolation.spec.js). La résolution des imports profonds est
 * gardée côté Node par scripts/check-kie-deep-imports.mjs, lancé en
 * `prebuild` (une résolution ratée empêche ce fichier même de se
 * charger).
 */

import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { getMarshaller } from '@kie-tools/dmn-marshaller';
import * as dmnEditorModule from '@kie-tools/dmn-editor/dist/DmnEditor';
import * as addStandaloneNodeModule
  from '@kie-tools/dmn-editor/dist/mutations/addStandaloneNode';
import * as nodeTypesModule
  from '@kie-tools/dmn-editor/dist/diagram/nodes/NodeTypes';
import * as normalizeModule
  from '@kie-tools/dmn-marshaller/dist/normalization/normalize';
import * as renameNodeModule
  from '@kie-tools/dmn-editor/dist/mutations/renameNode';

import { UrbanDmnElement } from '../../src/index.ts';
import {
  BACK_TO_DIAGRAM_SELECTOR,
  CURRENT_TAB_CLASS,
  DATA_TYPES_TAB_SELECTOR,
  EDITOR_TAB_SELECTOR,
  FIT_VIEW_SELECTOR,
  KIE_DEEP_IMPORTS,
  NODE_SELECTOR,
  PANE_SELECTOR,
  PORTAL_ROOT_CLASSES,
  PROPERTIES_PANEL_SELECTORS,
  SELECTED_NODE_SELECTOR,
  SHADOW_MENU_SELECTOR,
  VIEWPORT_SELECTOR,
  VIEWPORT_TRANSFORM
} from '../../src/web-component/kie-coupling.ts';
import { componentStyleSheet } from '../../src/web-component/styles.ts';
import componentSource
  from '../../src/web-component/UrbanDmnElement.tsx?raw';
import propertiesSource from '../../src/properties.ts?raw';
import builtCss from '../../dist/urban-dmn.css?raw';
import remise from '../../site/public/remise-accordee.dmn?raw';

/** Échoue avec un message qui nomme la casse et le remède. */
function sentinel(ok, quoi, reparer) {
  if (!ok) {
    throw new Error('SENTINELLE KIE — ' + quoi + '\nÀ réparer : ' + reparer);
  }
}

/** Attend une condition ; rend false au lieu de lever (la sentinelle
 * formule elle-même le message). */
async function eventually(condition, timeout = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (condition()) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  return Boolean(condition());
}

const IMPORTED = {
  '@kie-tools/dmn-editor/dist/DmnEditor': dmnEditorModule,
  '@kie-tools/dmn-editor/dist/mutations/addStandaloneNode':
    addStandaloneNodeModule,
  '@kie-tools/dmn-editor/dist/diagram/nodes/NodeTypes': nodeTypesModule,
  '@kie-tools/dmn-editor/dist/mutations/renameNode': renameNodeModule,
  '@kie-tools/dmn-marshaller/dist/normalization/normalize': normalizeModule
};

let element;

async function mountRemise() {
  element = document.createElement('urban-dmn');
  // un élément personnalisé est inline par défaut : sans display,
  // largeur et hauteur seraient ignorées
  element.style.display = 'block';
  element.style.width = '1100px';
  element.style.height = '650px';
  document.body.appendChild(element);
  element.setXml(remise);
  sentinel(
    await eventually(() => element.shadowRoot.querySelector(
      '.react-flow__node[data-id="#_remise"]')),
    'les nœuds du DRD ne sont plus des `.react-flow__node[data-id="#<id>"]`.',
    'la lecture de la sélection (SELECTED_NODE_SELECTOR, getter '
    + '`selection` de UrbanDmnElement.tsx) et les tests qui ciblent les '
    + 'nœuds.');
}

afterEach(() => {
  element?.remove();
  element = undefined;
});

describe('sentinelles KIE', () => {
  it('imports profonds : chaque nom utilisé existe encore', () => {
    for (const [ path, names ] of Object.entries(KIE_DEEP_IMPORTS)) {
      for (const name of names) {
        sentinel(IMPORTED[path] && name in IMPORTED[path],
          `\`${ name }\` n'est plus exporté par \`${ path }\`.`,
          `retrouver \`${ name }\` dans le nouveau KIE, corriger l'import `
          + 'dans UrbanDmnElement.tsx et KIE_DEEP_IMPORTS (kie-coupling.ts).');
      }
    }
  });

  it('imports profonds : la liste gardée couvre tout le composant', () => {
    const used = [ ...(componentSource + propertiesSource).matchAll(
      /from '(@kie-tools\/[^']+\/dist\/[^']+)'/g) ].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(0);
    for (const path of used) {
      sentinel(path in KIE_DEEP_IMPORTS && path in IMPORTED,
        `UrbanDmnElement.tsx importe \`${ path }\`, qui n'est pas gardé.`,
        'l\'ajouter à KIE_DEEP_IMPORTS (kie-coupling.ts) et à IMPORTED '
        + 'dans ce fichier.');
    }
  });

  it('renameDrgElement : renomme l’élément, sa variable et les expressions', () => {
    const { renameDrgElement } = renameNodeModule;
    const reparer = 'applyElement (src/properties.ts), renommage de '
      + 'setElementProperties.';
    sentinel(typeof renameDrgElement === 'function',
      '`renameDrgElement` n\'est plus une fonction.', reparer);
    const definitions = {
      drgElement: [
        { __$$element: 'inputData', '@_id': '_a', '@_name': 'Montant',
          variable: { '@_id': '_va', '@_name': 'Montant' } },
        { __$$element: 'decision', '@_id': '_d', '@_name': 'D',
          variable: { '@_id': '_vd', '@_name': 'D' },
          informationRequirement: [ { '@_id': '_ir', requiredInput: { '@_href': '#_a' } } ],
          expression: { __$$element: 'literalExpression', '@_id': '_e',
            text: { __$$text: 'Montant * 2' } } }
      ]
    };
    renameDrgElement({ definitions, newName: 'Somme', index: 0,
      externalDmnModelsByNamespaceMap: new Map(),
      shouldRenameReferencedExpressions: true });
    sentinel(definitions.drgElement[0]['@_name'] === 'Somme'
      && definitions.drgElement[0].variable['@_name'] === 'Somme',
    'renameDrgElement ne renomme plus l\'élément et sa variable.', reparer);
    sentinel(definitions.drgElement[1].expression.text.__$$text === 'Somme * 2',
      'renameDrgElement ne met plus à jour les expressions FEEL qui citent '
      + 'l\'élément (« ' + definitions.drgElement[1].expression.text.__$$text + ' »).',
      reparer);
  });

  it('addStandaloneNode : même signature, crée l’élément ET sa shape', () => {
    const { addStandaloneNode } = addStandaloneNodeModule;
    const { NODE_TYPES } = nodeTypesModule;
    const reparer = 'addReferencedNode dans UrbanDmnElement.tsx (seul '
      + 'appelant de cette mutation interne de KIE).';
    sentinel(typeof addStandaloneNode === 'function',
      '`addStandaloneNode` n\'est plus une fonction.', reparer);
    for (const kind of [ 'inputData', 'knowledgeSource' ]) {
      sentinel(typeof NODE_TYPES?.[kind] === 'string',
        `\`NODE_TYPES.${ kind }\` a disparu.`, reparer);
    }

    const marshaller = getMarshaller(UrbanDmnElement.emptyXml(),
      { upgradeTo: 'latest' });
    const model = normalizeModule.normalize(marshaller.parser.parse());
    let result;
    try {
      result = addStandaloneNode({
        definitions: model.definitions,
        drdIndex: 0,
        newNode: {
          type: NODE_TYPES.inputData,
          bounds: { '@_x': 80, '@_y': 80, '@_width': 160, '@_height': 80 }
        },
        externalModelsByNamespace: undefined
      });
    } catch (error) {
      sentinel(false, '`addStandaloneNode` refuse les arguments attendus ('
        + error.message + ').', reparer);
    }
    sentinel(typeof result?.href === 'string',
      '`addStandaloneNode` ne rend plus `{ href }`.', reparer);
    const id = result.href.replace(/^#/, '');
    sentinel((model.definitions.drgElement ?? []).some(
      (e) => e['@_id'] === id && e.__$$element === 'inputData'),
    'l\'élément créé n\'est plus dans `definitions.drgElement`.', reparer);
    const shapes = model.definitions['dmndi:DMNDI']?.['dmndi:DMNDiagram']?.[0]
      ?.['dmndi:DMNDiagramElement'] ?? [];
    sentinel(shapes.some((s) => s['@_dmnElementRef'] === id),
      'la shape DMNDI du nœud créé n\'est plus produite.', reparer);
  });

  it('« Back to Diagram » : le contrôle existe et ramène au schéma', async () => {
    await mountRemise();
    await element.openDecisionTable('_remise');
    const found = await eventually(() =>
      element.shadowRoot.querySelector(BACK_TO_DIAGRAM_SELECTOR));
    sentinel(found,
      `le contrôle « Back to Diagram » (\`${ BACK_TO_DIAGRAM_SELECTOR }\`) `
      + 'est introuvable après ouverture de la table.',
      'BACK_TO_DIAGRAM_SELECTOR (kie-coupling.ts) — sans lui, '
      + 'closeDecisionTable() ne fait plus rien.');

    element.closeDecisionTable();
    sentinel(await eventually(() => element.openedDecisionId === undefined),
      'cliquer le contrôle « Back to Diagram » ne ramène plus au schéma.',
      'closeDecisionTable dans UrbanDmnElement.tsx (KIE a peut-être '
      + 'ajouté une vraie API de retour au schéma).');
  });

  it('sélection : un clic marque le nœud `.react-flow__node.selected`', async () => {
    await mountRemise();
    const node = element.shadowRoot.querySelector(
      '.react-flow__node[data-id="#_remise"]');
    const box = node.getBoundingClientRect();
    // composed : le mouseup doit atteindre window, où d3-drag
    // (reactflow) attend la fin du geste — sinon le glisser reste
    // ouvert et le test suivant le poursuit
    const options = {
      bubbles: true, composed: true, view: window, button: 0,
      clientX: box.x + box.width / 2, clientY: box.y + box.height / 2
    };
    for (const type of [ 'mousedown', 'mouseup', 'click' ]) {
      node.dispatchEvent(new MouseEvent(type, options));
    }
    sentinel(await eventually(() =>
      element.shadowRoot.querySelector(SELECTED_NODE_SELECTOR)),
    `un nœud cliqué ne porte plus \`${ SELECTED_NODE_SELECTOR }\`.`,
    'SELECTED_NODE_SELECTOR (kie-coupling.ts) — sans lui, '
    + 'urban-dmn-selection n\'est plus émis.');
  });

  it('vue du schéma : pane et viewport reactflow, transform lisible', async () => {
    await mountRemise();
    const pane = element.shadowRoot.querySelector(PANE_SELECTOR);
    const viewport = element.shadowRoot.querySelector(VIEWPORT_SELECTOR);
    const reparer = 'PANE_SELECTOR / VIEWPORT_SELECTOR / VIEWPORT_TRANSFORM '
      + '(kie-coupling.ts) — sans eux, addReferencedNode sans position '
      + 'retombe en (80, 80), hors de la vue de l\'utilisateur.';
    sentinel(pane && pane.getBoundingClientRect().width > 0,
      `la surface du schéma (\`${ PANE_SELECTOR }\`) a disparu.`, reparer);
    sentinel(viewport && VIEWPORT_TRANSFORM.test(viewport.style.transform),
      `le viewport (\`${ VIEWPORT_SELECTOR }\`) ne porte plus de `
      + `transform translate()/scale() lisible : « ${ viewport?.style.transform } ».`,
      reparer);
  });

  it('cadrage : le bouton « fit view » existe et recadre la vue', async () => {
    await mountRemise();
    const reparer = 'FIT_VIEW_SELECTOR / NODE_SELECTOR (kie-coupling.ts) — '
      + 'sans eux, setXml ne cadre plus la vue sur le dessin.';
    sentinel(element.shadowRoot.querySelector(NODE_SELECTOR),
      `les nœuds ne sont plus des \`${ NODE_SELECTOR }\`.`, reparer);
    await eventually(() => element.shadowRoot.querySelector(FIT_VIEW_SELECTOR));
    const button = element.shadowRoot.querySelector(FIT_VIEW_SELECTOR);
    sentinel(button, `le bouton \`${ FIT_VIEW_SELECTOR }\` a disparu.`, reparer);
    const viewport = element.shadowRoot.querySelector(VIEWPORT_SELECTOR);
    // déplacer la vue loin du dessin, puis cadrer : elle doit revenir
    await eventually(() => false, 1200);
    const pane = element.shadowRoot.querySelector(PANE_SELECTOR);
    for (let i = 0; i < 6; i++) {
      pane.dispatchEvent(new WheelEvent('wheel', { deltaY: -1000, bubbles: true }));
    }
    await eventually(() => false, 400);
    const loin = viewport.style.transform;
    button.click();
    sentinel(await eventually(() => viewport.style.transform !== loin, 3000),
      'le bouton « fit view » ne déplace plus la vue.', reparer);
  });

  it('menus PatternFly dans le shadow root : classe du menu ouvert', async () => {
    // le panneau de propriétés ne s'affiche que si l'éditeur tient
    // dans la fenêtre : ne pas dépendre de la taille laissée par un
    // autre test
    await page.viewport(1300, 900);
    await mountRemise();
    const reparer = 'SHADOW_MENU_SELECTOR (kie-coupling.ts) — sans lui, un '
      + 'clic sur une option de menu (langage d\'expression…) est perdu.';
    // ouvrir le panneau de propriétés — l'éditeur peut l'ouvrir ou le
    // fermer lui-même pendant qu'il s'installe : on vérifie l'état
    // réel à chaque essai plutôt que de basculer à l'aveugle
    const bouton = () => element.shadowRoot.querySelector(
      '.pf-v5-c-drawer.pf-m-expanded .pf-v5-c-select button');
    for (let i = 0; i < 8 && !bouton(); i++) {
      if (!element.shadowRoot.querySelector('.pf-v5-c-drawer.pf-m-expanded')) {
        // clic programmatique : un clic souris au mauvais instant peut
        // amorcer un glisser de nœud que reactflow poursuit après le
        // démontage de l'élément (erreur non gérée)
        element.shadowRoot.querySelector(
          '.kie-dmn-editor--properties-panel-toggle-button')?.click();
      }
      await eventually(bouton, 1000);
    }
    sentinel(bouton(), 'aucun Select PatternFly dans le panneau de propriétés.',
      reparer);
    await userEvent.click(bouton());
    sentinel(await eventually(() => element.shadowRoot.querySelector(
      SHADOW_MENU_SELECTOR + ' .pf-v5-c-select__menu-item'), 3000),
    `le menu ouvert n'est plus un \`${ SHADOW_MENU_SELECTOR }\` du shadow root.`,
    reparer);
  });

  it('onglets : « Editor » puis « Data types », onglet courant marqué', async () => {
    await mountRemise();
    const reparer = 'EDITOR_TAB_SELECTOR / DATA_TYPES_TAB_SELECTOR / '
      + 'CURRENT_TAB_CLASS (kie-coupling.ts) — sans eux, hide-data-types '
      + 'cache le mauvais onglet ou n\'en sort plus.';
    const editeur = element.shadowRoot.querySelector(EDITOR_TAB_SELECTOR);
    const types = element.shadowRoot.querySelector(DATA_TYPES_TAB_SELECTOR);
    sentinel(editeur?.textContent.includes('Editor'),
      `le premier onglet n'est plus « Editor » : « ${ editeur?.textContent } ».`, reparer);
    sentinel(types?.textContent.includes('Data types'),
      `le deuxième onglet n'est plus « Data types » : « ${ types?.textContent } ».`, reparer);
    sentinel(editeur.classList.contains(CURRENT_TAB_CLASS),
      `l'onglet courant ne porte plus \`${ CURRENT_TAB_CLASS }\`.`, reparer);
  });

  it('panneau de propriétés : les pièces masquées existent', async () => {
    await mountRemise();
    const [ toggle, drawer ] = PROPERTIES_PANEL_SELECTORS;
    sentinel(await eventually(() => element.shadowRoot.querySelector(toggle)),
      `le bouton du panneau de propriétés (\`${ toggle }\`) a disparu.`,
      'PROPERTIES_PANEL_SELECTORS (kie-coupling.ts) — sans lui, '
      + 'hide-properties-panel ne cache plus rien.');
    sentinel(builtCss.includes(drawer),
      `le tiroir du panneau (\`${ drawer }\`) n'existe plus dans le CSS.`,
      'PROPERTIES_PANEL_SELECTORS (kie-coupling.ts).');
  });

  it('PatternFly v5 : classes des portails et jetons du thème', () => {
    for (const name of PORTAL_ROOT_CLASSES) {
      sentinel(builtCss.includes('.' + name),
        `la classe \`.${ name }\` n'existe plus dans le CSS construit `
        + '(PatternFly a sans doute changé de version majeure).',
        'PORTAL_ROOT_CLASSES (kie-coupling.ts) : les panneaux flottants '
        + 'portés dans document.body perdraient styles et thème.');
    }

    const themeCss = [ ...componentStyleSheet().cssRules ]
      .map((rule) => rule.cssText).join('\n');
    const tokens = new Set(themeCss.match(/--pf-v5-[\w-]+/g));
    expect(tokens.size).toBeGreaterThan(5);
    for (const token of tokens) {
      sentinel(builtCss.includes(token + ':'),
        `le jeton \`${ token }\` n'est plus déclaré par le CSS de KIE.`,
        'le mapping de thème (THEME_CSS et PORTAL_THEME_CSS de '
        + 'styles.ts) : la variable --urban-dmn-* correspondante ne '
        + 'thème plus rien.');
    }
  });
});
