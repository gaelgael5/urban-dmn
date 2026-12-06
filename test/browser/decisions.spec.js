/**
 * Lister les décisions du modèle pour l'hôte (ticket ce39941a, epic
 * « Retours d'intégration Ossie ») : le bouton « Table » d'Ossie
 * demande laquelle ouvrir.
 */

import { afterEach, describe, expect, it } from 'vitest';

import '../../src/index.ts';
import { UrbanDmnElement } from '../../src/index.ts';
import remise from '../../site/public/remise-accordee.dmn?raw';
import proprietes from '../fixtures/properties.dmn?raw';

let element;

afterEach(() => {
  element?.remove();
  element = undefined;
});

function monter(xml, { readOnly = false } = {}) {
  element = document.createElement('urban-dmn');
  element.readOnly = readOnly;
  document.body.appendChild(element);
  if (xml) {
    element.setXml(xml);
  }
}

describe('decisions()', () => {
  it('test_n_decisions_dans_l_ordre_du_modele_avec_table', () => {
    monter(remise);
    expect(element.decisions()).toEqual([
      { elementId: '_categorie', nom: 'Catégorie client', aTable: false },
      { elementId: '_remise', nom: 'Remise accordée', aTable: true }
    ]);
  });

  it('test_elementid_ouvre_la_table', async () => {
    monter(remise);
    element.style.cssText = 'display:block;width:1100px;height:650px';
    const [ , remiseEntry ] = element.decisions();
    expect(await element.openDecisionTable(remiseEntry.elementId)).toBe('_remise');
  });

  it('test_modele_sans_decision_liste_vide', () => {
    monter(UrbanDmnElement.emptyXml());
    expect(element.decisions()).toEqual([]);
  });

  it('test_sans_modele_meme_erreur_que_getsummary', () => {
    monter(null);
    const code = (fn) => {
      try {
        fn();
      } catch (e) {
        return e.code;
      }
    };
    expect(code(() => element.decisions())).toBe(code(() => element.getSummary()));
    expect(code(() => element.decisions())).toBe('aucun_modele');
  });

  it('test_reflete_le_modele_en_cours_ajout_renommage', () => {
    monter(proprietes);
    expect(element.decisions().map((d) => d.nom)).toEqual([ 'Remise' ]);
    const id = element.addReferencedNode({ kind: 'decision', cle: 'R-1', nom: 'Nouvelle' });
    element.setElementProperties('_remise', { nom: 'Remise renommée' });
    expect(element.decisions()).toEqual([
      { elementId: '_remise', nom: 'Remise renommée', aTable: false },
      { elementId: id, nom: 'Nouvelle', aTable: false }
    ]);
  });

  it('test_decision_sans_forme_listee_quand_meme_lecture_seule_sans_evenement', () => {
    const sansForme = proprietes.replace(
      /<dmndi:DMNShape id="_s2"[^]*?<\/dmndi:DMNShape>/, '');
    monter(sansForme, { readOnly: true });
    let events = 0;
    for (const t of [ 'urban-dmn-change', 'urban-dmn-error' ]) {
      element.addEventListener(t, () => events++);
    }
    expect(sansForme).not.toContain('dmnElementRef="_remise"');
    expect(element.decisions().map((d) => d.elementId)).toEqual([ '_remise' ]);
    expect(events).toBe(0);
  });
});
