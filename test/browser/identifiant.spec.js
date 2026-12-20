/**
 * Un objet de l'hôte est désigné par son type ET sa clé (3.1.0) : deux
 * objets de même clé et de types différents (`application/ACME`,
 * `processus/ACME`) ne se confondent plus — noms, résultats de search,
 * sélection, données passées au délégué. Même convention qu'urban-bpmn
 * 0.5.0. La clé seule reste acceptée partout où elle l'était.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { referenceId } from '../../src/index.ts';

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

const ref = (cle, type) => `<extensionElements><urban:reference cle="${ cle }"${
  type ? ` type="${ type }"` : '' } /></extensionElements>`;
const shape = (id, x, y) =>
  `<dmndi:DMNShape id="_s${ id }" dmnElementRef="${ id }"><dc:Bounds x="${ x }" y="${ y }" width="160" height="80"/></dmndi:DMNShape>`;
const dmn = (body, shapes) => `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20230324/MODEL/"
  xmlns:dmndi="https://www.omg.org/spec/DMN/20230324/DMNDI/"
  xmlns:dc="http://www.omg.org/spec/DMN/20180521/DC/"
  xmlns:urban="https://github.com/gaelgael5/urban-bpmn/schema/1.0"
  id="_m" name="Librairie" namespace="https://example.org/librairie">
  ${ body }
  <dmndi:DMNDI><dmndi:DMNDiagram id="_drd">${ shapes }</dmndi:DMNDiagram></dmndi:DMNDI>
</definitions>`;

// _app et _proc : même clé ACME, types différents ; _app2 : une
// seconde forme de application/ACME ; _old : une référence sans type
// (fichier d'avant les types) ; _libre : non rattaché
const MODELE = dmn(`
  <inputData id="_app" name="ancien nom 1">${ ref('ACME', 'application') }</inputData>
  <inputData id="_app2" name="ancien nom 1 bis">${ ref('ACME', 'application') }</inputData>
  <decision id="_proc" name="ancien nom 2">${ ref('ACME', 'processus') }</decision>
  <knowledgeSource id="_old" name="ancien nom 3">${ ref('GLOBEX') }</knowledgeSource>
  <inputData id="_libre" name="Panier" />`,
`${ shape('_app', 0, 0) }${ shape('_proc', 250, 0) }${ shape('_app2', 500, 0) }
 ${ shape('_old', 0, 200) }${ shape('_libre', 250, 200) }`);
const SHAPES = 5;

const OBJETS = [
  { cle: 'ACME', type: 'application', nom: 'Catalogue Acme',
    proprietes: { responsable: 'équipe catalogue' } },
  { cle: 'ACME', type: 'processus', nom: 'Commande Acme',
    proprietes: { responsable: 'équipe commande' } },
  { cle: 'GLOBEX', type: 'application', nom: 'Entrepôt Globex' }
];

let element;

beforeEach(() => {
  element = document.createElement('urban-dmn');
  element.style.width = '1100px';
  element.style.height = '600px';
  document.body.appendChild(element);
});

afterEach(() => {
  element.remove();
});

async function ouvrir(options, xml = MODELE) {
  element.setXml(xml, options);
  await until(() => element.shadowRoot.querySelectorAll('.react-flow__node').length === SHAPES);
}

const nom = (id) => element.getElementProperties(id).nom;
const selection = () => element.selection.map((s) => s.elementId).sort();

describe('noms : par type et clé', () => {
  it('test_setxml_deux_objets_meme_cle_types_differents_deux_noms', async () => {
    await ouvrir({ referencedObjects: OBJETS });
    expect(nom('_app')).toBe('Catalogue Acme');
    expect(nom('_app2')).toBe('Catalogue Acme');
    expect(nom('_proc')).toBe('Commande Acme');
  });

  it('test_refresh_deux_objets_meme_cle_types_differents_deux_noms', async () => {
    await ouvrir();
    // l'ordre de la liste ne décide plus : chacun prend le sien
    expect(element.refreshReferencedNames([ ...OBJETS ].reverse())).toBe(4);
    expect(nom('_app')).toBe('Catalogue Acme');
    expect(nom('_proc')).toBe('Commande Acme');
    expect(element.getXml()).toContain('name="Commande Acme"');
  });

  it('test_reference_sans_type_prend_l_objet_unique_de_sa_cle', async () => {
    await ouvrir({ referencedObjects: OBJETS });
    expect(nom('_old')).toBe('Entrepôt Globex');
  });

  it('test_objet_sans_type_cle_unique_renomme_comme_avant', async () => {
    await ouvrir();
    expect(element.refreshReferencedNames([ { cle: 'GLOBEX', nom: 'Entrepôt' } ])).toBe(1);
    expect(nom('_old')).toBe('Entrepôt');
  });

  it('test_objet_sans_type_cle_ambigue_ne_renomme_rien', async () => {
    await ouvrir();
    // ACME désigne deux objets du fichier : un objet sans type ne dit
    // pas lequel… mais chaque référence typée n'a qu'un candidat de
    // cette clé dans la liste : il est pris pour les deux
    expect(element.refreshReferencedNames([ { cle: 'ACME', nom: 'Acme' } ])).toBe(3);
    // deux objets de cette clé dans la liste, sans type : aucun n'est
    // deviné pour une référence sans type
    element.setXml(MODELE);
    expect(element.refreshReferencedNames([
      { cle: 'GLOBEX', nom: 'Un' }, { cle: 'GLOBEX', type: 'site', nom: 'Deux' }
    ])).toBe(0);
    expect(nom('_old')).toBe('ancien nom 3');
  });

  it('test_cle_unique_dans_la_liste_prise_meme_d_un_autre_type_comme_avant', async () => {
    await ouvrir();
    // un seul objet de cette clé dans la liste : il est pris, comme en
    // 3.0.x (type renommé chez l'hôte, fichier venu d'ailleurs…)
    expect(element.refreshReferencedNames([
      { cle: 'ACME', type: 'acteur', nom: 'Autre objet' } ])).toBe(3);
    expect(nom('_proc')).toBe('Autre objet');
    // deux objets de cette clé, aucun du type de la référence : aucun
    // n'est deviné
    element.setXml(MODELE);
    expect(element.refreshReferencedNames([
      { cle: 'ACME', type: 'acteur', nom: 'Un' },
      { cle: 'ACME', type: 'site', nom: 'Deux' } ])).toBe(0);
    expect(nom('_app')).toBe('ancien nom 1');
    expect(nom('_proc')).toBe('ancien nom 2');
  });
});

describe('search, délégué et select : par identifiant type/CLÉ', () => {
  it('test_search_deux_objets_meme_cle_deux_resultats', async () => {
    await ouvrir({ referencedObjects: OBJETS });
    expect(await element.search('acme')).toEqual([
      { cle: 'ACME', id: 'application/ACME', libelle: 'Catalogue Acme' },
      { cle: 'ACME', id: 'processus/ACME', libelle: 'Commande Acme' }
    ]);
    expect(await element.search('')).toEqual([
      { cle: 'ACME', id: 'application/ACME', libelle: 'Catalogue Acme' },
      { cle: 'ACME', id: 'processus/ACME', libelle: 'Commande Acme' },
      { cle: 'GLOBEX', id: 'GLOBEX', libelle: 'Entrepôt Globex' },
      { cle: '_libre', id: '_libre', libelle: 'Panier' }
    ]);
  });

  it('test_search_libelles_egaux_departages_par_identifiant', async () => {
    await ouvrir({ referencedObjects: [
      { cle: 'ACME', type: 'processus', nom: 'Acme' },
      { cle: 'ACME', type: 'application', nom: 'Acme' } ] });
    expect((await element.search('acme')).map((r) => r.id))
      .toEqual([ 'application/ACME', 'processus/ACME' ]);
  });

  it('test_select_par_identifiant_un_seul_objet', async () => {
    await ouvrir();
    expect(element.select('processus/ACME')).toBe(true);
    expect(selection()).toEqual([ '_proc' ]);
    expect(element.select('application/ACME')).toBe(true);
    expect(selection()).toEqual([ '_app', '_app2' ]);
    expect(element.select('acteur/ACME')).toBe(false);
    expect(selection()).toEqual([ '_app', '_app2' ]);
  });

  it('test_select_cle_seule_tous_les_objets_de_la_cle_comme_avant', async () => {
    await ouvrir();
    expect(element.select('ACME')).toBe(true);
    expect(selection()).toEqual([ '_app', '_app2', '_proc' ]);
    expect(element.select('GLOBEX')).toBe(true);
    expect(selection()).toEqual([ '_old' ]);
    expect(element.select('_libre')).toBe(true);
    expect(selection()).toEqual([ '_libre' ]);
  });

  it('test_select_rend_chaque_id_de_search', async () => {
    await ouvrir();
    for (const { id } of await element.search('')) {
      expect(element.select(id)).toBe(true);
    }
  });

  it('test_delegue_candidats_portent_l_identifiant_et_les_donnees_du_bon_type', async () => {
    await ouvrir({ referencedObjects: OBJETS });
    let seen;
    element.delegates = { search: (_, candidats) => {
      seen = candidats;
      return [];
    } };
    await element.search('acme');
    expect(seen.map((c) => [ c.cle, c.id, c.trouve, c.rattache ])).toEqual([
      [ 'ACME', 'application/ACME', true, true ],
      [ 'ACME', 'processus/ACME', true, true ],
      [ 'GLOBEX', 'GLOBEX', false, true ],
      [ '_libre', '_libre', false, false ]
    ]);
    expect(seen[0].objet).toEqual({ cle: 'ACME', type: 'application',
      nom: 'Catalogue Acme', proprietes: { responsable: 'équipe catalogue' } });
    expect(seen[1].objet).toEqual({ cle: 'ACME', type: 'processus',
      nom: 'Commande Acme', proprietes: { responsable: 'équipe commande' } });
    // référence sans type : l'objet unique de sa clé
    expect(seen[2].objet).toEqual({ cle: 'GLOBEX', type: 'application',
      nom: 'Entrepôt Globex' });
  });

  it('test_delegue_reponse_par_identifiant_ou_par_cle', async () => {
    await ouvrir({ referencedObjects: OBJETS });
    element.delegates = { search: () => [ 'processus/ACME', '_libre' ] };
    expect(await element.search('')).toEqual([
      { cle: 'ACME', id: 'processus/ACME', libelle: 'Commande Acme' },
      { cle: '_libre', id: '_libre', libelle: 'Panier' }
    ]);
    // une clé seule (hôte d'avant la 3.1.0) garde tous les objets de
    // cette clé ; un doublon ne compte qu'une fois
    element.delegates = { search: () =>
      [ 'GLOBEX', 'ACME', 'application/ACME', 'acteur/ACME' ] };
    expect((await element.search('')).map((r) => r.id))
      .toEqual([ 'GLOBEX', 'application/ACME', 'processus/ACME' ]);
  });
});

describe('referenceId', () => {
  it('test_reference_id_type_et_cle_ou_cle_seule', () => {
    expect(referenceId({ cle: 'ACME', type: 'application' })).toBe('application/ACME');
    expect(referenceId({ cle: 'ACME' })).toBe('ACME');
  });
});
