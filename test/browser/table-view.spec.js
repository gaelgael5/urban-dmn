/**
 * Ouvrir la table de décision d'une décision et la lire (ticket
 * 90b9d233, epic « Éditeur DMN maison »).
 */

import { afterEach, describe, expect, it } from 'vitest';

import '../../src/index.ts';
import { UrbanDmnElement } from '../../src/index.ts';
import remise from '../../site/public/remise-accordee.dmn?raw';
import proprietes from '../fixtures/properties.dmn?raw';

async function until(condition, { timeout = 15000, step = 50 } = {}) {
  const start = Date.now();
  for (;;) {
    const value = condition();
    if (value) {
      return value;
    }
    if (Date.now() - start > timeout) {
      throw new Error('condition not met within ' + timeout + 'ms');
    }
    await new Promise((resolve) => setTimeout(resolve, step));
  }
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let element;
let vues;
let changes;

afterEach(() => {
  element?.remove();
  element = undefined;
});

async function monter(xml) {
  element = document.createElement('urban-dmn');
  element.style.cssText = 'display:block;width:1200px;height:700px';
  document.body.appendChild(element);
  vues = [];
  changes = 0;
  element.addEventListener('urban-dmn-view', (e) => vues.push(e.detail));
  element.addEventListener('urban-dmn-change', () => changes++);
  element.setXml(xml);
  await until(() => element.shadowRoot.querySelector('.react-flow__node'));
  await wait(300);
}

const sr = () => element.shadowRoot;
const lignes = () => [ ...sr().querySelectorAll('.urban-dmn-table tbody tr') ]
  .map((tr) => [ ...tr.children ].map((c) => c.textContent));
const entetes = () => [ ...sr().querySelectorAll('.urban-dmn-table thead tr:first-child th') ]
  .map((th) => th.textContent);

/** Les règles du fichier, lues dans le XML (ce que la table doit montrer). */
function reglesDuFichier(xml, decisionId) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const table = doc.querySelector(`[id="${ decisionId }"] decisionTable`);
  return [ ...table.querySelectorAll(':scope > rule') ].map((rule) =>
    [ ...rule.querySelectorAll(':scope > inputEntry > text, :scope > outputEntry > text') ]
      .map((t) => t.textContent));
}

describe('ouvrir et lire la table', () => {
  it('test_remise_table_affichee_comme_dans_le_fichier', async () => {
    await monter(remise);
    expect(await element.openDecisionTable('_remise')).toBe('_remise');
    expect(vues).toEqual([ { vue: 'table', decisionId: '_remise' } ]);
    expect(sr().querySelector('.urban-dmn-table-title').textContent).toBe('Remise accordée');
    // la sortie porte son libellé (« Remise ») ; les annotations, sans
    // colonne déclarée dans ce fichier, ont une colonne d'office
    expect(entetes()).toEqual([ 'U', 'Catégorie client', 'Montant commande', 'Remise',
      'Annotations' ]);
    const attendu = reglesDuFichier(remise, '_remise');
    expect(lignes().map((l) => l.slice(1, 1 + attendu[0].length))).toEqual(attendu);
    expect(lignes().map((l) => l[0])).toEqual(attendu.map((_, i) => String(i + 1)));
  });

  it('test_sans_id_ouvre_la_premiere_decision_a_table', async () => {
    await monter(remise);
    expect(await element.openDecisionTable()).toBe('_remise');
  });

  it('test_id_inconnu_element_inconnu_modele_sans_decision_aucune_decision', async () => {
    await monter(remise);
    const code = async (fn) => {
      try {
        await fn();
      } catch (e) {
        return e.code;
      }
    };
    expect(await code(() => element.openDecisionTable('_absent'))).toBe('element_inconnu');
    expect(await code(() => element.openDecisionTable('_client'))).toBe('element_inconnu');
    element.setXml(UrbanDmnElement.emptyXml());
    expect(await code(() => element.openDecisionTable())).toBe('aucune_decision');
  });

  it('test_decisions_liste_et_reflete_le_modele', async () => {
    await monter(remise);
    expect(element.decisions().map((d) => [ d.elementId, d.aTable ]))
      .toEqual([ [ '_categorie', false ], [ '_remise', true ] ]);
    const id = element.addReferencedNode({ kind: 'decision', cle: 'D', nom: 'Nouvelle' });
    expect(element.decisions().at(-1)).toEqual({ elementId: id, nom: 'Nouvelle', aTable: false });
  });

  it('test_decision_creee_juste_avant_s_ouvre_aussitot', async () => {
    await monter(remise);
    const id = element.addReferencedNode({ kind: 'decision', cle: 'D2', nom: 'Toute neuve' });
    expect(await element.openDecisionTable(id)).toBe(id);
    expect(sr().querySelector('.urban-dmn-table-title').textContent).toBe('Toute neuve');
  });

  it('test_decision_sans_table_message_puis_creer_la_table', async () => {
    await monter(remise);
    const id = element.addReferencedNode({ kind: 'decision', cle: 'D3', nom: 'Sans table' });
    changes = 0;
    await element.openDecisionTable(id);
    expect(sr().querySelector('.urban-dmn-no-table').textContent)
      .toContain("n'a pas encore de table");
    sr().querySelector('.urban-dmn-create-table').click();
    await until(() => sr().querySelector('.urban-dmn-table'));
    expect(changes).toBe(1);
    expect(element.decisions().find((d) => d.elementId === id).aTable).toBe(true);
    expect(entetes()).toEqual([ 'U', 'Entrée 1', 'Sortie 1', 'Annotations' ]);
    expect(lignes()).toEqual([ [ '1', '-', '', '' ] ]);
  });

  it('test_autre_expression_conservee_pas_de_creation', async () => {
    await monter(proprietes);
    await element.openDecisionTable('_remise');
    expect(sr().querySelector('.urban-dmn-no-table').textContent).toContain('autre expression');
    expect(sr().querySelector('.urban-dmn-create-table')).toBeNull();
    expect(element.getXml()).toContain('Montant * 0.1');
  });

  it('test_commande_ouvrir_la_table_sur_une_decision_selectionnee', async () => {
    await monter(remise);
    const node = sr().querySelector('.react-flow__node[data-id="_remise"]');
    const r = node.getBoundingClientRect();
    const opts = { bubbles: true, composed: true, view: window, button: 0,
      clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
    for (const t of [ 'mousedown', 'mouseup', 'click' ]) {
      node.dispatchEvent(new MouseEvent(t, opts));
    }
    (await until(() => sr().querySelector('.urban-dmn-open-table'))).click();
    await until(() => sr().querySelector('.urban-dmn-table'));
    expect(element.openedDecisionId).toBe('_remise');
  });

  it('test_retour_au_schema_vue_inchangee', async () => {
    await monter(remise);
    const vue = () => sr().querySelector('.react-flow__viewport').style.transform;
    const avant = vue();
    await element.openDecisionTable('_remise');
    sr().querySelector('.urban-dmn-back').click();
    await until(() => !sr().querySelector('.urban-dmn-table'));
    await wait(200);
    expect(vue()).toBe(avant);
    expect(vues.map((v) => v.vue)).toEqual([ 'table', 'schema' ]);
    expect(changes).toBe(0);
  });

  it('test_caracteres_speciaux_et_multiligne_affiches_a_l_identique', async () => {
    const xml = remise.replace(/(<outputEntry[^>]*>\s*<text>)[^<]*/,
      '$1« 10 % » &lt;si&gt; &amp; "fidèle"\nligne 2');
    await monter(xml);
    await element.openDecisionTable('_remise');
    expect(sr().querySelector('.urban-dmn-cell-output').textContent)
      .toBe('« 10 % » <si> & "fidèle"\nligne 2');
  });
});
