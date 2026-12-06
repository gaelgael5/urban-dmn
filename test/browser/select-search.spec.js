/**
 * search(texte), son délégué, et select(cle) : retrouver un objet
 * carto placé sur le schéma (élément rattaché par urban:reference) par
 * son libellé — ou laisser l'hôte décider —, puis le sélectionner par
 * sa clé. Contrat partagé avec les autres composants urban-*.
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
const dmn = (body, shapes) => `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20230324/MODEL/"
  xmlns:dmndi="https://www.omg.org/spec/DMN/20230324/DMNDI/"
  xmlns:dc="http://www.omg.org/spec/DMN/20180521/DC/"
  xmlns:urban="https://github.com/gaelgael5/urban-bpmn/schema/1.0"
  id="_m" name="Recherche" namespace="https://urban-dmn.example/recherche">
  ${ body }
  <dmndi:DMNDI><dmndi:DMNDiagram id="_drd">${ shapes }</dmndi:DMNDiagram></dmndi:DMNDI>
</definitions>`;

// _i1 et _i2 portent le même objet carto (_i1 dessiné d'abord : il
// donne le libellé) ; _k1 n'est rattaché à rien ; _d2 est rattaché mais
// pas dessiné ; _n1 est rattaché sans nom ; V2 / V10 vérifient l'ordre
// numérique, DBL-A / DBL-B le départage par la clé ; l'annotation
// contient « Remise » sans être un objet
const MODELE = dmn(`
  <decision id="_d1" name="Remise accordée">${ ref('REG-1') }</decision>
  <inputData id="_i1" name="Catégorie client">${ ref('OBJ-CLIENT') }</inputData>
  <inputData id="_i2" name="Client">${ ref('OBJ-CLIENT') }</inputData>
  <inputData id="_v10" name="Client V10">${ ref('V10') }</inputData>
  <inputData id="_v2" name="Client V2">${ ref('V2') }</inputData>
  <inputData id="_n1">${ ref('OBJ-SANS-NOM') }</inputData>
  <knowledgeSource id="_b2" name="Doublon">${ ref('DBL-B') }</knowledgeSource>
  <knowledgeSource id="_b1" name="Doublon">${ ref('DBL-A') }</knowledgeSource>
  <knowledgeSource id="_k1" name="Politique client" />
  <decision id="_d2" name="Client hors schéma">${ ref('HORS') }</decision>
  <textAnnotation id="_t1"><text>Remise client</text></textAnnotation>`,
`${ shape('_d1', 0, 0) }${ shape('_i1', 200, 0) }${ shape('_i2', 400, 0) }
 ${ shape('_v10', 600, 0) }${ shape('_v2', 800, 0) }${ shape('_n1', 0, 150) }
 ${ shape('_b2', 200, 150) }${ shape('_b1', 400, 150) }${ shape('_k1', 600, 150) }
 ${ shape('_t1', 800, 150) }`);
const SHAPES = 10;

/** Résultat par défaut de search('') : tout, par libellé puis clé. */
const TOUS = [
  { cle: 'OBJ-CLIENT', libelle: 'Catégorie client' },
  { cle: 'V2', libelle: 'Client V2' },
  { cle: 'V10', libelle: 'Client V10' },
  { cle: 'DBL-A', libelle: 'Doublon' },
  { cle: 'DBL-B', libelle: 'Doublon' },
  { cle: 'OBJ-SANS-NOM', libelle: 'OBJ-SANS-NOM' },
  { cle: 'REG-1', libelle: 'Remise accordée' }
];

let element;
let events;

beforeEach(() => {
  element = document.createElement('urban-dmn');
  element.style.width = '1100px';
  element.style.height = '600px';
  document.body.appendChild(element);
  events = { change: 0, selection: [], view: 0, error: 0 };
  element.addEventListener('urban-dmn-change', () => events.change++);
  element.addEventListener('urban-dmn-view', () => events.view++);
  element.addEventListener('urban-dmn-error', () => events.error++);
  element.addEventListener('urban-dmn-selection',
    (e) => events.selection.push(e.detail.selection.map((s) => s.elementId).sort()));
});

afterEach(() => {
  element.remove();
});

const rejectionOf = async (promise) => {
  try {
    await promise;
  } catch (e) {
    return e;
  }
  return null;
};

/** Ids des nœuds marqués sélectionnés dans le DOM du schéma. */
const selectedInDom = () => [ ...element.shadowRoot
  .querySelectorAll('.react-flow__node.selected') ]
  .map((n) => n.getAttribute('data-id')).sort();

/** [tx, ty, zoom] de la vue reactflow. */
function transform() {
  const style = element.shadowRoot.querySelector('.react-flow__viewport').style.transform;
  const [ , tx, ty, zoom ] = style.match(
    /translate\(([-\d.e]+)px, ([-\d.e]+)px\) scale\(([-\d.e]+)\)/);
  return [ Number(tx), Number(ty), Number(zoom) ];
}

async function ouvrir(xml = MODELE, count = SHAPES, options) {
  element.setXml(xml, options);
  await until(() => element.shadowRoot.querySelectorAll('.react-flow__node').length === count);
  await wait(300);
}

describe('search(texte) sans délégué', () => {
  it('test_search_rend_une_promesse_de_cle_libelle', async () => {
    await ouvrir();
    const pending = element.search('remise');
    expect(pending).toBeInstanceOf(Promise);
    expect(await pending).toEqual([ { cle: 'REG-1', libelle: 'Remise accordée' } ]);
  });

  it('test_search_prefixe_avant_contient_puis_ordre_fr_numerique', async () => {
    await ouvrir();
    // « Client V2 », « Client V10 » commencent par le texte (V2 avant
    // V10 : collation numérique) ; « Catégorie client » le contient
    expect(await element.search('client')).toEqual([
      { cle: 'V2', libelle: 'Client V2' },
      { cle: 'V10', libelle: 'Client V10' },
      { cle: 'OBJ-CLIENT', libelle: 'Catégorie client' }
    ]);
  });

  it('test_search_casse_et_accents_ignores', async () => {
    await ouvrir();
    expect((await element.search('  CATEGORIE ')).map((r) => r.cle))
      .toEqual([ 'OBJ-CLIENT' ]);
    expect((await element.search('accordee')).map((r) => r.cle)).toEqual([ 'REG-1' ]);
  });

  it('test_search_libelle_egal_departage_par_la_cle', async () => {
    await ouvrir();
    expect((await element.search('doublon')).map((r) => r.cle))
      .toEqual([ 'DBL-A', 'DBL-B' ]);
  });

  it('test_search_vide_tous_les_objets_places_une_fois_chacun', async () => {
    await ouvrir();
    // OBJ-CLIENT une seule fois, libellé de sa première forme ; ni
    // l'élément non rattaché, ni le non dessiné, ni l'annotation
    expect(await element.search('')).toEqual(TOUS);
    expect(await element.search('zzz')).toEqual([]);
  });

  it('test_search_objet_sans_nom_libelle_est_la_cle', async () => {
    await ouvrir();
    expect(await element.search('sans-nom'))
      .toEqual([ { cle: 'OBJ-SANS-NOM', libelle: 'OBJ-SANS-NOM' } ]);
  });

  it('test_search_aucun_modele_liste_vide', async () => {
    expect(await element.search('x')).toEqual([]);
    expect(events.error).toBe(0);
  });

  it('test_search_texte_non_chaine_rejette_typeerror', async () => {
    await ouvrir();
    for (const texte of [ undefined, null, 42, {} ]) {
      const error = await rejectionOf(element.search(texte));
      expect(error).toBeInstanceOf(TypeError);
    }
  });

  it('test_search_ne_modifie_rien_sans_evenement', async () => {
    await ouvrir();
    element.readOnly = true;
    const xml = element.getXml();
    events.selection = [];
    await element.search('client');
    await wait(200);
    expect(element.getXml()).toBe(xml);
    expect(events).toEqual({ change: 0, selection: [], view: 0, error: 0 });
  });
});

describe('délégué search', () => {
  it('test_delegue_absent_comportement_inchange', async () => {
    await ouvrir();
    element.delegates = { resolveObjectName: () => 'x' };
    expect(await element.search('')).toEqual(TOUS);
  });

  it('test_delegue_appele_une_fois_avec_tous_les_candidats_ordonnes', async () => {
    await ouvrir();
    const calls = [];
    element.delegates = {
      search: (texte, candidats) => {
        calls.push({ texte, candidats });
        return [];
      }
    };
    await element.search('client');
    expect(calls).toHaveLength(1);
    const [ { texte, candidats } ] = calls;
    expect(texte).toBe('client');
    // trouvés d'abord, dans l'ordre par défaut ; puis les autres par
    // libellé puis clé
    expect(candidats.map((c) => [ c.cle, c.libelle, c.trouve ])).toEqual([
      [ 'V2', 'Client V2', true ],
      [ 'V10', 'Client V10', true ],
      [ 'OBJ-CLIENT', 'Catégorie client', true ],
      [ 'DBL-A', 'Doublon', false ],
      [ 'DBL-B', 'Doublon', false ],
      [ 'OBJ-SANS-NOM', 'OBJ-SANS-NOM', false ],
      [ 'REG-1', 'Remise accordée', false ]
    ]);
  });

  it('test_delegue_candidats_trouves_redonnent_le_resultat_par_defaut', async () => {
    await ouvrir();
    for (const texte of [ 'client', 'o', 'remise', 'zzz' ]) {
      element.delegates = {};
      const parDefaut = (await element.search(texte)).map((r) => r.cle);
      let seen;
      element.delegates = { search: (_, candidats) => {
        seen = candidats;
        return candidats.filter((c) => c.trouve).map((c) => c.cle);
      } };
      expect((await element.search(texte)).map((r) => r.cle)).toEqual(parDefaut);
      expect(seen.filter((c) => c.trouve).map((c) => c.cle)).toEqual(parDefaut);
      expect(seen).toHaveLength(TOUS.length);
    }
  });

  it('test_delegue_texte_vide_tous_trouves', async () => {
    await ouvrir();
    let seen;
    element.delegates = { search: (_, candidats) => {
      seen = candidats;
      return [];
    } };
    await element.search('');
    expect(seen.map((c) => c.cle)).toEqual(TOUS.map((o) => o.cle));
    expect(seen.every((c) => c.trouve === true)).toBe(true);
  });

  it('test_delegue_objet_porte_les_donnees_de_l_hote', async () => {
    await ouvrir(MODELE, SHAPES, { referencedObjects: [
      { cle: 'REG-1', nom: 'Remise accordée', type: 'regle',
        proprietes: { responsable: 'X', niveaux: [ 1, 2 ] } }
    ] });
    let seen;
    element.delegates = { search: (_, candidats) => {
      seen = new Map(candidats.map((c) => [ c.cle, c.objet ]));
      return [];
    } };
    await element.search('');
    expect(seen.get('REG-1')).toEqual({ cle: 'REG-1', type: 'regle',
      nom: 'Remise accordée', proprietes: { responsable: 'X', niveaux: [ 1, 2 ] } });
    // sans donnée de l'hôte : ce que dit le fichier
    expect(seen.get('V2')).toEqual({ cle: 'V2', type: 't', nom: 'Client V2' });

    // refreshReferencedNames met à jour les propriétés, même sans
    // changer de nom
    element.refreshReferencedNames([
      { cle: 'REG-1', nom: 'Remise accordée', proprietes: { responsable: 'Y' } }
    ]);
    await element.search('');
    expect(seen.get('REG-1').proprietes).toEqual({ responsable: 'Y' });
  });

  it('test_delegue_modifier_un_candidat_ne_change_rien', async () => {
    await ouvrir(MODELE, SHAPES, { referencedObjects: [
      { cle: 'REG-1', nom: 'Remise accordée', proprietes: { responsable: 'X' } }
    ] });
    element.delegates = { search: (_, candidats) => {
      for (const c of candidats) {
        c.libelle = 'abîmé';
        if (c.objet.proprietes) {
          c.objet.proprietes.responsable = 'abîmé';
        }
      }
      return [ 'REG-1' ];
    } };
    expect(await element.search('')).toEqual([ { cle: 'REG-1', libelle: 'Remise accordée' } ]);
    let seen;
    element.delegates = { search: (_, candidats) => {
      seen = candidats.find((c) => c.cle === 'REG-1');
      return [];
    } };
    await element.search('');
    expect(seen.objet.proprietes).toEqual({ responsable: 'X' });
  });

  it('test_delegue_ordre_rendu_respecte_meme_non_trouves', async () => {
    await ouvrir();
    element.delegates = { search: async () => {
      await wait(10);
      return [ 'REG-1', 'V10', 'OBJ-CLIENT' ];
    } };
    expect(await element.search('client')).toEqual([
      { cle: 'REG-1', libelle: 'Remise accordée' },
      { cle: 'V10', libelle: 'Client V10' },
      { cle: 'OBJ-CLIENT', libelle: 'Catégorie client' }
    ]);
  });

  it('test_delegue_cles_inconnues_et_doublons_ignores', async () => {
    await ouvrir();
    // HORS est rattaché mais non dessiné, _k1 est un id, pas une clé
    element.delegates = { search: () =>
      [ 'V2', 'INCONNU', 'HORS', '_k1', 'REG-1', 'V2', 'REG-1' ] };
    expect(await element.search('x')).toEqual([
      { cle: 'V2', libelle: 'Client V2' },
      { cle: 'REG-1', libelle: 'Remise accordée' }
    ]);
  });

  it('test_delegue_rejet_propage_tel_quel', async () => {
    await ouvrir();
    const boom = new Error('catalogue indisponible');
    element.delegates = { search: () => Promise.reject(boom) };
    expect(await rejectionOf(element.search('x'))).toBe(boom);
    element.delegates = { search: () => {
      throw boom;
    } };
    expect(await rejectionOf(element.search('x'))).toBe(boom);
    expect(events.error).toBe(0);
  });

  it('test_delegue_retour_invalide_typeerror_nommant_search', async () => {
    await ouvrir();
    for (const retour of [ undefined, null, 'V2', { 0: 'V2' }, [ 'V2', 3 ],
      [ { cle: 'V2' } ], Promise.resolve('V2') ]) {
      element.delegates = { search: () => retour };
      const error = await rejectionOf(element.search('x'));
      expect(error).toBeInstanceOf(TypeError);
      expect(error.message).toMatch(/\bsearch\b/);
    }
  });

  it('test_delegue_aucun_modele_liste_vide_sans_appel', async () => {
    let calls = 0;
    element.delegates = { search: () => {
      calls++;
      return [ 'X' ];
    } };
    expect(await element.search('x')).toEqual([]);
    element.setXml('<pas du dmn');
    expect(await element.search('x')).toEqual([]);
    expect(calls).toBe(0);
  });

  it('test_delegue_candidats_et_libelles_du_moment_de_l_appel', async () => {
    await ouvrir();
    let release;
    let seen;
    element.delegates = { search: (_, candidats) => {
      seen = candidats;
      return new Promise((resolve) => {
        release = () => resolve([ 'REG-1' ]);
      });
    } };
    const pending = element.search('remise');
    await until(() => release);
    // renommé pendant que le délégué travaille
    element.setElementProperties('_d1', { nom: 'Rabais' });
    release();
    expect(await pending).toEqual([ { cle: 'REG-1', libelle: 'Remise accordée' } ]);
    expect(seen.find((c) => c.cle === 'REG-1').libelle).toBe('Remise accordée');
  });

  it('test_delegue_aucun_evenement_rien_modifie', async () => {
    await ouvrir();
    element.readOnly = true;
    const xml = element.getXml();
    events.selection = [];
    element.delegates = { search: (_, candidats) => candidats.map((c) => c.cle) };
    expect(await element.search('')).toEqual(TOUS);
    await wait(200);
    expect(element.getXml()).toBe(xml);
    expect(events).toEqual({ change: 0, selection: [], view: 0, error: 0 });
  });

  it('test_delegue_ne_change_pas_select', async () => {
    await ouvrir();
    let calls = 0;
    element.delegates = { search: () => {
      calls++;
      return [];
    } };
    expect(element.select('REG-1')).toBe(true);
    expect(calls).toBe(0);
  });
});

describe('select(cle)', () => {
  it('test_select_cle_selectionne_le_noeud_un_evenement_rien_modifie', async () => {
    await ouvrir();
    const xml = element.getXml();
    const vue = element.shadowRoot.querySelector('.react-flow__viewport').style.transform;
    events.selection = [];
    expect(element.select('REG-1')).toBe(true);
    // à jour dès le retour, avant le rendu
    expect(element.selection.map((s) => s.elementId)).toEqual([ '_d1' ]);
    expect(events.selection).toEqual([ [ '_d1' ] ]);
    await until(() => selectedInDom().length === 1);
    expect(selectedInDom()).toEqual([ '_d1' ]);
    await wait(200);
    expect(events.selection).toEqual([ [ '_d1' ] ]);
    expect(events.change).toBe(0);
    expect(element.getXml()).toBe(xml);
    // déjà visible : la vue ne bouge pas
    expect(element.shadowRoot.querySelector('.react-flow__viewport').style.transform).toBe(vue);
  });

  it('test_select_objet_pose_deux_fois_selectionne_les_deux', async () => {
    await ouvrir();
    expect(element.select('OBJ-CLIENT')).toBe(true);
    await until(() => selectedInDom().length === 2);
    expect(selectedInDom()).toEqual([ '_i1', '_i2' ]);
  });

  it('test_select_remplace_la_selection', async () => {
    await ouvrir();
    element.select('REG-1');
    element.select('V2');
    await until(() => selectedInDom().join() === '_v2');
    expect(element.selection.map((s) => s.elementId)).toEqual([ '_v2' ]);
  });

  it('test_select_meme_cible_deux_fois_un_seul_evenement', async () => {
    await ouvrir();
    events.selection = [];
    element.select('V2');
    element.select('V2');
    await wait(300);
    expect(events.selection).toEqual([ [ '_v2' ] ]);
  });

  it('test_select_non_place_rend_false_selection_inchangee', async () => {
    expect(element.select('REG-1')).toBe(false);
    await ouvrir();
    element.select('REG-1');
    events.selection = [];
    // inconnu ; rattaché non dessiné ; id d'un élément non rattaché
    for (const cle of [ 'NEXISTE-PAS', 'HORS', '_k1', '_d1', undefined ]) {
      expect(element.select(cle)).toBe(false);
    }
    await wait(200);
    expect(element.selection.map((s) => s.elementId)).toEqual([ '_d1' ]);
    expect(selectedInDom()).toEqual([ '_d1' ]);
    expect(events.selection).toEqual([]);
    expect(events.error).toBe(0);
  });

  it('test_select_table_ouverte_revient_au_schema', async () => {
    await ouvrir();
    await element.openDecisionTable('_d1');
    events.view = 0;
    expect(element.select('V2')).toBe(true);
    expect(element.openedDecisionId).toBeUndefined();
    expect(events.view).toBe(1);
    await until(() => selectedInDom().join() === '_v2');
  });

  it('test_select_hors_ecran_amene_dans_la_vue_sans_changer_le_zoom', async () => {
    // si écartés qu'au zoom minimal le cadrage n'en montre aucun
    const loin = dmn(`
      <inputData id="_a" name="Ici">${ ref('ICI') }</inputData>
      <inputData id="_z" name="Là-bas">${ ref('LOIN') }</inputData>`,
    `${ shape('_a', 0, 0) }${ shape('_z', 30000, 20000) }`);
    await ouvrir(loin, 2);
    const [ , , zoom ] = transform();
    const pane = element.shadowRoot.querySelector('.react-flow').getBoundingClientRect();
    const inView = (id) => {
      const box = element.shadowRoot
        .querySelector(`.react-flow__node[data-id="${ id }"]`).getBoundingClientRect();
      return box.left >= pane.left && box.right <= pane.right
        && box.top >= pane.top && box.bottom <= pane.bottom;
    };
    expect(inView('_z')).toBe(false);
    expect(element.select('LOIN')).toBe(true);
    await until(() => inView('_z'));
    expect(transform()[2]).toBe(zoom);
    expect(element.select('ICI')).toBe(true);
    await until(() => inView('_a'));
    expect(transform()[2]).toBe(zoom);
  });

  it('test_select_en_lecture_seule_autorise', async () => {
    await ouvrir();
    element.readOnly = true;
    expect(element.select('REG-1')).toBe(true);
    await until(() => selectedInDom().length === 1);
    expect(events.change).toBe(0);
  });

  it('test_select_juste_apres_setxml_applique_au_montage', async () => {
    element.setXml(MODELE);
    expect(element.select('V2')).toBe(true);
    await until(() => selectedInDom().length === 1);
    expect(selectedInDom()).toEqual([ '_v2' ]);
  });

  it('test_nouveau_fichier_ne_rejoue_pas_la_selection_precedente', async () => {
    await ouvrir();
    element.select('V2');
    await until(() => selectedInDom().length === 1);
    element.setXml(MODELE);
    await until(() => element.shadowRoot.querySelectorAll('.react-flow__node').length === SHAPES);
    await wait(500);
    expect(selectedInDom()).toEqual([]);
    expect(element.selection).toEqual([]);
  });
});
