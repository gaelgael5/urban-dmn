/**
 * Référence à un objet de l'hôte aussi sur Decision et Business
 * Knowledge Model (ticket b8842c99, epic « Retours d'intégration
 * Ossie ») : Ossie-studio paramètre les objets de la carto admis par
 * nature — Input Data, Knowledge Source, Decision, BKM.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import '../../src/index.ts';
import proprietes from '../fixtures/properties.dmn?raw';
import remise from '../../site/public/remise-accordee.dmn?raw';

async function until(condition, { timeout = 15000, step = 100 } = {}) {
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

let element;

afterEach(() => {
  element?.remove();
  element = undefined;
});

async function monter(xml, premierNoeud) {
  element = document.createElement('urban-dmn');
  element.style.cssText = 'display:block;width:1100px;height:650px';
  document.body.appendChild(element);
  element.setXml(xml);
  await until(() => element.shadowRoot.querySelector(
    `.react-flow__node[data-id="${ premierNoeud }"]`));
}

function selectionner(id) {
  const node = element.shadowRoot.querySelector(`.react-flow__node[data-id="${ id }"]`);
  const box = node.getBoundingClientRect();
  const options = { bubbles: true, composed: true, view: window, button: 0,
    clientX: box.x + box.width / 2, clientY: box.y + box.height / 2 };
  for (const type of [ 'mousedown', 'mouseup', 'click' ]) {
    node.dispatchEvent(new MouseEvent(type, options));
  }
}

const barre = () => element.shadowRoot.querySelector('.urban-dmn-attach-bar button');
const natureDe = (id) => new DOMParser().parseFromString(element.getXml(), 'application/xml')
  .querySelector(`[id="${ id }"]`)?.localName;

describe('Decision et BKM rattachables', () => {
  for (const [ kind, nature ] of [ [ 'decision', 'decision' ], [ 'bkm', 'businessKnowledgeModel' ] ]) {
    it(`test_addreferencednode_${ kind }_cree_l_element_avec_sa_reference`, async () => {
      const resolveNodeStyle = vi.fn(() => ({ fond: '#fef3c7', trait: '#b45309' }));
      await monter(remise, '_remise');
      element.delegates = { resolveNodeStyle };
      const id = element.addReferencedNode({ kind, cle: 'REG-01', type: 'Principle', nom: 'Règle' });
      expect(natureDe(id)).toBe(nature);
      expect(element.references()).toContainEqual(
        { cle: 'REG-01', type: 'Principle', elementId: id, nom: 'Règle' });
      expect(element.getXml()).toMatch(/<urban:reference[^>]*cle="REG-01"/);
      // critère 4 : le délégué de style reçoit la nature
      expect(resolveNodeStyle).toHaveBeenCalledWith({ cle: 'REG-01', type: 'Principle', kind });
      expect(element.getNodeStyle(id)).toMatchObject({ fond: '#fef3c7' });
      expect(element.getElementProperties(id).reference).toEqual({ cle: 'REG-01', type: 'Principle' });
    });

    it(`test_commande_rattacher_sur_${ kind }_appelle_le_delegue`, async () => {
      await monter(proprietes, '_remise');
      const id = kind === 'decision' ? '_remise' : '_bareme';
      const attach = vi.fn(async () => ({ cle: 'OBJ-9', type: 'Rule', nom: 'Règle 9' }));
      element.delegates = { attach };
      selectionner(id);
      (await until(barre)).click();
      await until(() => element.references().some((r) => r.cle === 'OBJ-9'));
      expect(attach).toHaveBeenCalledWith({ elementId: id, kind, reference: undefined });
      expect(element.getElementProperties(id).nom).toBe('Règle 9');
    });
  }

  it('test_decision_creee_par_l_hote_s_ouvre_avec_opendecisiontable', async () => {
    await monter(remise, '_remise');
    const id = element.addReferencedNode({ kind: 'decision', cle: 'REG-02', nom: 'Décision hôte' });
    expect(await element.openDecisionTable(id)).toBe(id);
    expect(element.openedDecisionId).toBe(id);
    element.closeDecisionTable();
  });

  it('test_setelementreference_accepte_decision_et_bkm', async () => {
    await monter(proprietes, '_remise');
    element.setElementReference('_remise', { cle: 'D-1', nom: 'Décision rattachée' });
    element.setElementReference('_bareme', { cle: 'B-1' });
    expect(element.references().map((r) => r.cle).sort()).toEqual([ 'B-1', 'D-1' ]);
  });

  it('test_setelementreference_natures_admises_les_quatre_seulement', async () => {
    // ticket 7a75542e : le contrat dit exactement ce que fait le code
    await monter(proprietes, '_remise');
    for (const id of [ '_montant', '_politique', '_remise', '_bareme' ]) {
      element.setElementReference(id, { cle: 'OBJ' + id });
    }
    expect(element.references().map((r) => r.elementId).sort())
      .toEqual([ '_bareme', '_montant', '_politique', '_remise' ]);
    const xml = element.getXml();
    for (const id of [ '_service', '_note' ]) {
      let code = null;
      try {
        element.setElementReference(id, { cle: 'X' });
      } catch (e) {
        code = e.code;
      }
      expect(code, id).toBe('element_non_rattachable');
    }
    expect(element.getXml()).toBe(xml);
  });

  it('test_rouvert_decision_et_bkm_gardent_leur_reference_et_sont_renommes', async () => {
    await monter(proprietes, '_remise');
    element.setElementReference('_remise', { cle: 'D-1' });
    element.setElementReference('_bareme', { cle: 'B-1' });
    element.setXml(element.getXml(), { referencedObjects: [
      { cle: 'D-1', nom: 'Décision renommée' }, { cle: 'B-1', nom: 'BKM renommé' } ] });
    expect(element.getElementProperties('_remise').nom).toBe('Décision renommée');
    expect(element.getElementProperties('_bareme').nom).toBe('BKM renommé');
    expect(element.refreshReferencedNames([ { cle: 'B-1', nom: 'BKM 2' } ])).toBe(1);
    expect(element.getElementProperties('_bareme').nom).toBe('BKM 2');
  });

  it('test_retrocompatibilite_kind_par_defaut_input_data', async () => {
    await monter(remise, '_remise');
    const id = element.addReferencedNode({ cle: 'OBJ-1' });
    expect(natureDe(id)).toBe('inputData');
  });
});

describe('nœud de l’hôte sans position (addReferencedNode)', () => {
  /** Monte l'éditeur sur un dessin décalé loin de l'origine. */
  async function monterLoin() {
    const loin = remise
      .replace(/(<dc:Bounds[^>]*\by=")(-?[\d.]+)/g, (_, a, v) => a + (Number(v) - 5000))
      .replace(/(<di:waypoint[^>]*\by=")(-?[\d.]+)/g, (_, a, v) => a + (Number(v) - 5000));
    await monter(loin, '_remise');
    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  it('test_sans_position_arrive_au_centre_de_la_vue', async () => {
    await monterLoin();
    const id = element.addReferencedNode({ cle: 'OBJ-C', nom: 'Au centre' });
    const node = await until(() =>
      element.shadowRoot.querySelector(`.react-flow__node[data-id="${ id }"]`));
    const r = node.getBoundingClientRect();
    const v = element.shadowRoot.querySelector('.react-flow__pane').getBoundingClientRect();
    expect(Math.abs(r.left + r.width / 2 - (v.left + v.width / 2))).toBeLessThan(3);
    expect(Math.abs(r.top + r.height / 2 - (v.top + v.height / 2))).toBeLessThan(3);
  });

  it('test_sans_position_juste_apres_closedecisiontable_au_centre', async () => {
    // ticket e1bfc780 : le schéma, masqué pendant la table, n'est pas
    // encore réaffiché quand l'hôte pose dans le même tour
    await monterLoin();
    await element.openDecisionTable('_remise');
    element.closeDecisionTable();
    const id = element.addReferencedNode({ cle: 'OBJ-T', nom: 'Après la table' });
    const node = await until(() =>
      element.shadowRoot.querySelector(`.react-flow__node[data-id="${ id }"]`));
    await until(() => node.getBoundingClientRect().width > 0);
    const r = node.getBoundingClientRect();
    const v = element.shadowRoot.querySelector('.react-flow__pane').getBoundingClientRect();
    // à une demi-largeur de nœud près (critère du ticket)
    expect(Math.abs(r.left + r.width / 2 - (v.left + v.width / 2))).toBeLessThan(r.width / 2);
    expect(Math.abs(r.top + r.height / 2 - (v.top + v.height / 2))).toBeLessThan(r.height / 2);
  });

  it('test_avec_position_exactement_a_la_position', async () => {
    await monterLoin();
    const id = element.addReferencedNode({ cle: 'OBJ-P', position: { x: 640, y: 260 } });
    const doc = new DOMParser().parseFromString(element.getXml(), 'application/xml');
    const b = doc.querySelector(`[dmnElementRef="${ id }"] Bounds`);
    expect([ b.getAttribute('x'), b.getAttribute('y') ]).toEqual([ '640', '260' ]);
  });

  it('test_schema_non_affiche_repli_en_80_80', async () => {
    element = document.createElement('urban-dmn');
    element.style.display = 'none';
    document.body.appendChild(element);
    element.setXml(remise);
    const id = element.addReferencedNode({ cle: 'OBJ-H' });
    const doc = new DOMParser().parseFromString(element.getXml(), 'application/xml');
    const b = doc.querySelector(`[dmnElementRef="${ id }"] Bounds`);
    expect([ b.getAttribute('x'), b.getAttribute('y') ]).toEqual([ '80', '80' ]);
  });
});
