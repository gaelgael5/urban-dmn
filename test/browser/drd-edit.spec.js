/**
 * Éditer le schéma (ticket 7709ca24, epic « Éditeur DMN maison ») :
 * poser depuis la palette, relier, déplacer, redimensionner,
 * renommer, supprimer — chaque geste répond du premier coup et émet
 * un seul `urban-dmn-change`.
 *
 * Les dépôts depuis la palette passent par Playwright (`dropTo` : un
 * vrai glisser-déposer HTML5). Les glissers de React Flow (d3-drag)
 * sont joués par des événements souris composés.
 */

import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';

import '../../src/index.ts';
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

let host;
let element;
let changes;

afterEach(() => {
  host?.remove();
  host = undefined;
  element = undefined;
});

/** Décale tout le dessin d'un fichier (formes et liens). */
function decaler(xml, dx, dy) {
  return xml
    .replace(/(<dc:Bounds[^>]*\bx=")(-?[\d.]+)/g, (_, a, v) => a + (Number(v) + dx))
    .replace(/(<dc:Bounds[^>]*\by=")(-?[\d.]+)/g, (_, a, v) => a + (Number(v) + dy))
    .replace(/(<di:waypoint[^>]*\bx=")(-?[\d.]+)/g, (_, a, v) => a + (Number(v) + dx))
    .replace(/(<di:waypoint[^>]*\by=")(-?[\d.]+)/g, (_, a, v) => a + (Number(v) + dy));
}

/** Monté comme dans Ossie-studio : bandeau, colonne, cadre isolé. */
async function monter(xml) {
  await page.viewport(1300, 900);
  document.body.style.margin = '0';
  host = document.createElement('div');
  host.innerHTML = '<div style="height:200px"></div>'
    + '<div class="cadre" style="isolation:isolate;height:620px;'
    + 'margin-left:250px;overflow:hidden"></div>';
  document.body.appendChild(host);
  element = document.createElement('urban-dmn');
  element.style.cssText = 'display:block;width:100%;height:100%';
  host.querySelector('.cadre').appendChild(element);
  element.setXml(xml);
  await until(() => element.shadowRoot.querySelector('.react-flow__node'));
  await wait(500);
  changes = 0;
  element.addEventListener('urban-dmn-change', () => changes++);
}

const sr = () => element.shadowRoot;
const pane = () => sr().querySelector('.react-flow__pane');
const noeud = (id) => sr().querySelector(`.react-flow__node[data-id="${ id }"]`);

function transform() {
  const [ , tx, ty, z ] = sr().querySelector('.react-flow__viewport').style.transform
    .match(/translate\(([-\d.]+)px, ([-\d.]+)px\) scale\(([-\d.]+)\)/);
  return { tx: Number(tx), ty: Number(ty), zoom: Number(z) };
}

/** Point écran → coordonnées du DRD. */
function versDrd(clientX, clientY) {
  const box = pane().getBoundingClientRect();
  const { tx, ty, zoom } = transform();
  return { x: (clientX - box.left - tx) / zoom, y: (clientY - box.top - ty) / zoom };
}

/** Le modèle relu : éléments, formes, liens. */
function modele() {
  const doc = new DOMParser().parseFromString(element.getXml(), 'application/xml');
  const formes = new Map([ ...doc.getElementsByTagNameNS('*', 'DMNShape') ].map((s) => {
    const b = s.getElementsByTagNameNS('*', 'Bounds')[0];
    return [ s.getAttribute('dmnElementRef'), { x: Number(b.getAttribute('x')),
      y: Number(b.getAttribute('y')), width: Number(b.getAttribute('width')),
      height: Number(b.getAttribute('height')) } ];
  }));
  const liens = new Map([ ...doc.getElementsByTagNameNS('*', 'DMNEdge') ].map((e) => [
    e.getAttribute('dmnElementRef'),
    [ ...e.getElementsByTagNameNS('*', 'waypoint') ].map((p) =>
      ({ x: Number(p.getAttribute('x')), y: Number(p.getAttribute('y')) })) ]));
  return { doc, formes, liens };
}

/** Dépose `kind` (bouton de palette) au centre de la vue ; rend id, forme et point visé. */
async function deposer(kind) {
  const avant = modele().formes;
  const box = pane().getBoundingClientRect();
  const vise = versDrd(box.left + box.width / 2, box.top + box.height / 2);
  const bouton = sr().querySelector('.urban-dmn-palette-' + kind);
  await page.elementLocator(bouton).dropTo(page.elementLocator(pane()));
  await wait(300);
  const [ id, forme ] = [ ...modele().formes ].find(([ ref ]) => !avant.has(ref)) ?? [];
  return { id, forme, vise };
}

function expectSousLePointeur({ forme, vise }) {
  expect(forme).toBeDefined();
  // centré sous le pointeur, à la grille de 20 près
  expect(Math.abs(forme.x + forme.width / 2 - vise.x)).toBeLessThanOrEqual(20);
  expect(Math.abs(forme.y + forme.height / 2 - vise.y)).toBeLessThanOrEqual(20);
}

function expectVisible(id) {
  const r = noeud(id).getBoundingClientRect();
  const v = pane().getBoundingClientRect();
  expect(r.left < v.right && r.right > v.left && r.top < v.bottom && r.bottom > v.top).toBe(true);
}

/** Un glisser de souris (d3-drag de React Flow), en coordonnées écran. */
async function glisser(cible, from, to) {
  const opts = (p, buttons) => ({ bubbles: true, composed: true, cancelable: true,
    view: window, button: 0, buttons, clientX: p.x, clientY: p.y });
  // un geste à vitesse humaine : React Flow traite les mouvements par
  // images ; trop rapide, sous charge, le relâchement arrive avant que
  // le dernier mouvement soit pris en compte
  cible.dispatchEvent(new MouseEvent('mousedown', opts(from, 1)));
  await wait(50);
  const steps = 10;
  for (let i = 1; i <= steps; i++) {
    const p = { x: from.x + (to.x - from.x) * i / steps, y: from.y + (to.y - from.y) * i / steps };
    (sr().elementFromPoint(p.x, p.y) ?? cible).dispatchEvent(new MouseEvent('mousemove', opts(p, 1)));
    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 10)));
  }
  await wait(100); // un temps d'arrêt sur la cible, comme à la main
  (sr().elementFromPoint(to.x, to.y) ?? cible).dispatchEvent(new MouseEvent('mouseup', opts(to, 0)));
  await wait(300);
}

const centreEcran = (el) => {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
};

function cliquer(el) {
  const p = centreEcran(el);
  const opts = { bubbles: true, composed: true, view: window, button: 0, clientX: p.x, clientY: p.y };
  for (const type of [ 'mousedown', 'mouseup', 'click' ]) {
    el.dispatchEvent(new MouseEvent(type, opts));
  }
}

async function relier(sourceId, targetId) {
  // comme à la main : on tire le lien depuis le point de liaison du
  // nœud (visible au survol), sans le sélectionner d'abord ; on laisse
  // à React Flow le temps de mesurer les poignées après le geste
  // précédent
  await wait(300);
  const poignee = noeud(sourceId).querySelector('.urban-dmn-handle-source');
  await glisser(poignee, centreEcran(poignee), centreEcran(noeud(targetId)));
}

async function zoomer(cible) {
  for (let i = 0; i < 12 && Math.abs(transform().zoom - cible) / cible > 0.12; i++) {
    sr().querySelector(`.urban-dmn-controls button[title="${
      transform().zoom < cible ? 'Zoom avant' : 'Zoom arrière' }"]`).click();
    await wait(300);
  }
}

const KINDS = [ 'decision', 'inputData', 'businessKnowledgeModel', 'knowledgeSource',
  'decisionService', 'group', 'textAnnotation' ];

describe('poser depuis la palette', () => {
  it('test_chaque_nature_arrive_sous_le_pointeur_vue_loin_de_l_origine', async () => {
    await monter(decaler(remise, 0, -5000));
    expect(transform().ty).toBeGreaterThan(4000);
    for (const kind of KINDS) {
      const depot = await deposer(kind);
      expectSousLePointeur(depot);
      expectVisible(depot.id);
      expect(modele().doc.querySelector(`[id="${ depot.id }"]`).localName).toBe(kind);
    }
    expect(changes).toBe(KINDS.length);
  });

  for (const zoom of [ 0.5, 2 ]) {
    it(`test_zoom_${ zoom * 100 }_pourcent_arrive_sous_le_pointeur`, async () => {
      await monter(remise);
      await zoomer(zoom);
      expect(Math.abs(transform().zoom - zoom) / zoom).toBeLessThan(0.12);
      const depot = await deposer('decision');
      expectSousLePointeur(depot);
      expectVisible(depot.id);
    });
  }

  it('test_cinq_depots_successifs_cinq_elements', async () => {
    await monter(remise);
    const ids = [];
    for (let i = 0; i < 5; i++) {
      ids.push((await deposer('inputData')).id);
    }
    expect(new Set(ids).size).toBe(5);
    expect(ids.every(Boolean)).toBe(true);
    expect(changes).toBe(5);
  });

  it('test_clic_sur_la_palette_pose_au_centre_de_la_vue', async () => {
    await monter(decaler(remise, 3000, 0));
    const avant = modele().formes;
    sr().querySelector('.urban-dmn-palette-decision').click();
    await wait(200);
    const [ id ] = [ ...modele().formes ].find(([ ref ]) => !avant.has(ref));
    expectVisible(id);
    expect(changes).toBe(1);
  });
});

describe('relier', () => {
  it('test_liens_autorises_crees_avec_le_bon_type', async () => {
    await monter(proprietes);
    const cas = [
      [ '_bareme', '_remise', 'knowledgeRequirement' ],
      [ '_politique', '_remise', 'authorityRequirement' ],
      [ '_note', '_remise', 'association' ]
    ];
    for (const [ source, target, kind ] of cas) {
      const avant = modele().liens.size;
      await relier(source, target);
      await until(() => modele().liens.size > avant, { timeout: 2000 }).catch(() => {});
      const { doc, liens } = modele();
      expect(liens.size, `${ source } → ${ target }`).toBe(avant + 1);
      if (kind === 'association') {
        expect(doc.querySelector(`association sourceRef[href="#${ source }"]`)).not.toBeNull();
      } else {
        const exigence = doc.querySelector(`[id="${ target }"] > ${ kind } [href="#${ source }"]`);
        expect(exigence, kind).not.toBeNull();
      }
    }
    expect(changes).toBe(cas.length);
  });

  it('test_lien_interdit_ou_deja_present_ne_cree_rien', async () => {
    await monter(proprietes);
    const avant = element.getXml();
    await relier('_remise', '_montant'); // décision → donnée d'entrée : interdit
    await relier('_montant', '_remise'); // déjà présent
    expect(element.getXml()).toBe(avant);
    expect(changes).toBe(0);
  });
});

describe('renommer, déplacer, redimensionner, supprimer', () => {
  async function renommer(id, texte, touche = 'Enter') {
    noeud(id).querySelector('svg').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    const champ = await until(() => noeud(id).querySelector('textarea'));
    champ.value = texte;
    champ.dispatchEvent(new KeyboardEvent('keydown', { key: touche, bubbles: true }));
    await wait(200);
  }

  it('test_renommer_sur_le_schema_ecrit_le_nom_et_la_variable', async () => {
    await monter(proprietes);
    await renommer('_montant', 'Montant TTC');
    const { doc } = modele();
    expect(doc.querySelector('[id="_montant"]').getAttribute('name')).toBe('Montant TTC');
    expect(doc.querySelector('[id="_montant"] > variable').getAttribute('name')).toBe('Montant TTC');
    expect(changes).toBe(1);
  });

  it('test_nom_vide_ou_echap_rien_ne_change', async () => {
    await monter(proprietes);
    await renommer('_montant', '   ');
    await renommer('_montant', 'Autre', 'Escape');
    expect(modele().doc.querySelector('[id="_montant"]').getAttribute('name')).toBe('Montant');
    expect(changes).toBe(0);
  });

  it('test_deplacer_un_noeud_les_liens_suivent', async () => {
    await monter(proprietes);
    const avant = modele();
    const depart = centreEcran(noeud('_montant'));
    await glisser(noeud('_montant'), depart, { x: depart.x + 200, y: depart.y + 100 });
    const apres = modele();
    const { zoom } = transform();
    expect(Math.abs(apres.formes.get('_montant').x - avant.formes.get('_montant').x - 200 / zoom))
      .toBeLessThanOrEqual(20);
    // l'extrémité du lien sur _montant a suivi : elle est sur son bord
    const lien = apres.liens.get('_ir-montant');
    const b = apres.formes.get('_montant');
    const debut = lien[0];
    expect(debut.x >= b.x - 1 && debut.x <= b.x + b.width + 1
      && debut.y >= b.y - 1 && debut.y <= b.y + b.height + 1).toBe(true);
    expect(changes).toBe(1);
  });

  it('test_redimensionner_un_noeud', async () => {
    await monter(proprietes);
    cliquer(noeud('_remise'));
    const poignee = await until(() =>
      noeud('_remise').querySelector('.react-flow__resize-control.handle.bottom.right'));
    const depart = centreEcran(poignee);
    await glisser(poignee, depart, { x: depart.x + 80, y: depart.y + 40 });
    const { formes } = modele();
    expect(formes.get('_remise').width).toBeGreaterThan(160);
    expect(formes.get('_remise').height).toBeGreaterThan(80);
    expect(changes).toBe(1);
  });

  it('test_supprimer_un_noeud_retire_ses_liens', async () => {
    await monter(proprietes);
    cliquer(noeud('_montant'));
    await wait(100);
    noeud('_montant').dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    await wait(200);
    const { doc, formes, liens } = modele();
    expect(doc.querySelector('[id="_montant"]')).toBeNull();
    expect(formes.has('_montant')).toBe(false);
    expect(liens.has('_ir-montant')).toBe(false);
    expect(doc.querySelector('[id="_ir-montant"]')).toBeNull();
    expect(noeud('_montant')).toBeNull();
    expect(changes).toBe(1);
  });

  it('test_supprimer_un_lien_par_la_commande', async () => {
    await monter(proprietes);
    const lien = sr().querySelector('.react-flow__edge[data-testid="rf__edge-_ir-montant"] path');
    lien.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    const bouton = await until(() => sr().querySelector('.urban-dmn-commands button'));
    bouton.click();
    await wait(200);
    const { doc, liens } = modele();
    expect(doc.querySelector('[id="_ir-montant"]')).toBeNull();
    expect(liens.has('_ir-montant')).toBe(false);
    expect(doc.querySelector('[id="_montant"]')).not.toBeNull();
    expect(changes).toBe(1);
  });

  it('test_rejeu_setxml_redonne_le_meme_schema', async () => {
    await monter(proprietes);
    await deposer('decision');
    await relier('_bareme', '_remise');
    const xml = element.getXml();
    element.setXml(xml);
    expect(element.getXml()).toBe(xml);
  });
});
