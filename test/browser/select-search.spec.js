/**
 * search(texte) et select(slugOrId) : retrouver un élément du schéma
 * par son nom, puis le sélectionner par son slug carto (clé de
 * urban:reference) ou, à défaut, par son id DMN. Ni l'un ni l'autre ne
 * modifie le modèle ni la vue.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import '../../src/index.ts';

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

const ref = (cle) =>
  `<extensionElements><urban:reference cle="${ cle }" type="t" /></extensionElements>`;
const shape = (id, x, y) =>
  `<dmndi:DMNShape id="_s${ id }" dmnElementRef="${ id }"><dc:Bounds x="${ x }" y="${ y }" width="160" height="80"/></dmndi:DMNShape>`;

// _i1 et _i2 portent le même objet carto ; _k1 n'est rattaché à rien ;
// _d2 existe mais n'est pas dessiné ; l'annotation contient « Remise »
// sans être un élément nommé
const MODELE = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20230324/MODEL/"
  xmlns:dmndi="https://www.omg.org/spec/DMN/20230324/DMNDI/"
  xmlns:dc="http://www.omg.org/spec/DMN/20180521/DC/"
  xmlns:urban="https://github.com/gaelgael5/urban-bpmn/schema/1.0"
  id="_m" name="Recherche" namespace="https://urban-dmn.example/recherche">
  <decision id="_d1" name="Remise accordée">${ ref('REG-1') }</decision>
  <inputData id="_i1" name="Catégorie client">${ ref('OBJ-CLIENT') }</inputData>
  <inputData id="_i2" name="Client">${ ref('OBJ-CLIENT') }</inputData>
  <knowledgeSource id="_k1" name="Politique commerciale" />
  <decision id="_d2" name="Hors schéma" />
  <textAnnotation id="_t1"><text>Remise à revoir</text></textAnnotation>
  <dmndi:DMNDI><dmndi:DMNDiagram id="_drd">
    ${ shape('_d1', 0, 0) }${ shape('_i1', 300, 0) }${ shape('_i2', 600, 0) }
    ${ shape('_k1', 0, 200) }${ shape('_t1', 300, 200) }
  </dmndi:DMNDiagram></dmndi:DMNDI>
</definitions>`;

let element;
let events;

beforeEach(() => {
  element = document.createElement('urban-dmn');
  element.style.width = '1100px';
  element.style.height = '600px';
  document.body.appendChild(element);
  events = { change: 0, selection: [] };
  element.addEventListener('urban-dmn-change', () => events.change++);
  element.addEventListener('urban-dmn-selection',
    (e) => events.selection.push(e.detail.selection.map((s) => s.elementId).sort()));
});

afterEach(() => {
  element.remove();
});

const codeOf = (fn) => {
  try {
    fn();
  } catch (e) {
    return e.code;
  }
  return null;
};

/** Ids des nœuds marqués sélectionnés dans le DOM du schéma. */
const selectedInDom = () => [ ...element.shadowRoot
  .querySelectorAll('.react-flow__node.selected') ]
  .map((n) => n.getAttribute('data-id')).sort();

async function ouvrir() {
  element.setXml(MODELE);
  await until(() => element.shadowRoot.querySelectorAll('.react-flow__node').length === 5);
  await wait(300);
}

describe('search(texte)', () => {
  it('test_search_nom_partiel_rend_slug_label_et_id', async () => {
    await ouvrir();
    expect(element.search('remise')).toEqual([
      { slug: 'REG-1', label: 'Remise accordée', elementId: '_d1' }
    ]);
  });

  it('test_search_casse_et_accents_ignores_ordre_du_modele', async () => {
    await ouvrir();
    expect(element.search('  CATEGORIE ').map((r) => r.elementId)).toEqual([ '_i1' ]);
    expect(element.search('client').map((r) => r.elementId)).toEqual([ '_i1', '_i2' ]);
  });

  it('test_search_element_non_rattache_sans_cle_slug', async () => {
    await ouvrir();
    const [ found ] = element.search('politique');
    expect(found).toEqual({ label: 'Politique commerciale', elementId: '_k1' });
    expect('slug' in found).toBe(false);
  });

  it('test_search_vide_liste_tout_aucun_resultat_liste_vide', async () => {
    await ouvrir();
    // non dessiné compris (il existe dans le fichier), annotation exclue
    expect(element.search('').map((r) => r.elementId).sort())
      .toEqual([ '_d1', '_d2', '_i1', '_i2', '_k1' ]);
    expect(element.search('zzz')).toEqual([]);
  });

  it('test_search_ne_modifie_rien_sans_evenement_et_aucun_modele', async () => {
    expect(codeOf(() => element.search('x'))).toBe('aucun_modele');
    await ouvrir();
    const xml = element.getXml();
    events.selection = [];
    element.search('remise');
    await wait(200);
    expect(element.getXml()).toBe(xml);
    expect(events.change).toBe(0);
    expect(events.selection).toEqual([]);
  });
});

describe('select(slugOrId)', () => {
  it('test_select_slug_selectionne_le_noeud_un_evenement_rien_modifie', async () => {
    await ouvrir();
    const xml = element.getXml();
    const vue = element.shadowRoot.querySelector('.react-flow__viewport').style.transform;
    events.selection = [];
    element.select('REG-1');
    // à jour dès le retour, avant le rendu
    expect(element.selection.map((s) => s.elementId)).toEqual([ '_d1' ]);
    expect(events.selection).toEqual([ [ '_d1' ] ]);
    await until(() => selectedInDom().length === 1);
    expect(selectedInDom()).toEqual([ '_d1' ]);
    await wait(200);
    expect(events.selection).toEqual([ [ '_d1' ] ]);
    expect(events.change).toBe(0);
    expect(element.getXml()).toBe(xml);
    expect(element.shadowRoot.querySelector('.react-flow__viewport').style.transform).toBe(vue);
  });

  it('test_select_slug_pose_deux_fois_selectionne_les_deux', async () => {
    await ouvrir();
    element.select('OBJ-CLIENT');
    await until(() => selectedInDom().length === 2);
    expect(selectedInDom()).toEqual([ '_i1', '_i2' ]);
  });

  it('test_select_id_dmn_d_un_element_non_rattache_remplace_la_selection', async () => {
    await ouvrir();
    element.select('REG-1');
    element.select('_k1');
    await until(() => selectedInDom().join() === '_k1');
    expect(element.selection.map((s) => s.elementId)).toEqual([ '_k1' ]);
  });

  it('test_select_meme_cible_deux_fois_un_seul_evenement', async () => {
    await ouvrir();
    events.selection = [];
    element.select('_k1');
    element.select('_k1');
    await wait(300);
    expect(events.selection).toEqual([ [ '_k1' ] ]);
  });

  it('test_select_inconnu_ou_non_dessine_erreur_selection_inchangee', async () => {
    expect(codeOf(() => element.select('REG-1'))).toBe('aucun_modele');
    await ouvrir();
    element.select('REG-1');
    expect(codeOf(() => element.select('NEXISTE-PAS'))).toBe('element_inconnu');
    expect(codeOf(() => element.select('_d2'))).toBe('element_sans_forme');
    await wait(200);
    expect(element.selection.map((s) => s.elementId)).toEqual([ '_d1' ]);
    expect(selectedInDom()).toEqual([ '_d1' ]);
  });

  it('test_select_en_lecture_seule_autorise', async () => {
    await ouvrir();
    element.readOnly = true;
    element.select('REG-1');
    await until(() => selectedInDom().length === 1);
    expect(events.change).toBe(0);
  });

  it('test_select_juste_apres_setxml_applique_au_montage', async () => {
    element.setXml(MODELE);
    element.select('_k1');
    await until(() => selectedInDom().length === 1);
    expect(selectedInDom()).toEqual([ '_k1' ]);
  });

  it('test_nouveau_fichier_ne_rejoue_pas_la_selection_precedente', async () => {
    await ouvrir();
    element.select('_k1');
    await until(() => selectedInDom().length === 1);
    element.setXml(MODELE);
    await until(() => element.shadowRoot.querySelectorAll('.react-flow__node').length === 5);
    await wait(500);
    expect(selectedInDom()).toEqual([]);
    expect(element.selection).toEqual([]);
  });
});
