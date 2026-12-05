/**
 * Poser un élément depuis la palette de KIE, dans les conditions
 * d'un hôte (bug « Un élément posé depuis la palette arrive hors de
 * la vue », epic « Retours d'intégration Ossie (05/12/2026) »).
 *
 * Le glisser-déposer passe par Playwright (`dropTo`) : de vrais
 * événements souris puis HTML5 drag-and-drop, comme à la main.
 *
 * Constat du diagnostic : KIE convertit déjà le point de dépôt en
 * coordonnées du DRD ; ce qui échouait, c'est UN DÉPÔT SUR DEUX —
 * après un dépôt, le nom du nouvel élément est en édition et KIE,
 * pour le refermer avant le glisser suivant, fait
 * `document.activeElement.blur()` : sous Shadow DOM, c'est l'hôte
 * `<urban-dmn>`, pas le champ ; le glisser suivant était perdu.
 */

import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';

import '../../src/index.ts';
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

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const EMPTY = `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20230324/MODEL/"
  id="_vide" name="Vide" namespace="https://urban-dmn.example/vide" />`;

let element;
let host;

afterEach(() => {
  host?.remove();
  host = undefined;
  element = undefined;
});

/**
 * Monte l'éditeur comme Ossie-studio : un bandeau au-dessus, une
 * colonne à gauche, un cadre `isolation: isolate; overflow: hidden`
 * — le point de dépôt n'est donc pas relatif au coin de la page.
 */
async function monter(xml) {
  await page.viewport(1200, 900);
  document.body.style.margin = '0';
  host = document.createElement('div');
  host.innerHTML = '<div style="height:250px"></div>'
    + '<div class="cadre" style="isolation:isolate;height:560px;'
    + 'margin-left:300px;overflow:hidden"></div>';
  document.body.appendChild(host);
  element = document.createElement('urban-dmn');
  element.style.cssText = 'display:block;width:100%;height:100%';
  host.querySelector('.cadre').appendChild(element);
  element.setXml(xml);
  await until(() => element.shadowRoot.querySelector('.react-flow__pane'));
  await wait(800);
}

const pane = () => element.shadowRoot.querySelector('.react-flow__pane');

/** [tx, ty, zoom] de la vue reactflow. */
function transform() {
  const style = element.shadowRoot.querySelector('.react-flow__viewport')
    .style.transform;
  const [ , tx, ty, zoom ] = style.match(
    /translate\(([-\d.]+)px, ([-\d.]+)px\) scale\(([-\d.]+)\)/);
  return [ Number(tx), Number(ty), Number(zoom) ];
}

/**
 * Déplace la vue de (dx, dy) pixels à la molette (panOnScroll de
 * KIE, qui applique la moitié du delta : panOnScrollSpeed 0.5).
 */
async function deplacer(dx, dy) {
  dx *= 2;
  dy *= 2;
  const box = pane().getBoundingClientRect();
  const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 500);
  for (let i = 0; i < steps; i++) {
    pane().dispatchEvent(new WheelEvent('wheel', {
      deltaX: dx / steps, deltaY: dy / steps, bubbles: true,
      clientX: box.x + box.width / 2, clientY: box.y + box.height / 2
    }));
    await wait(30);
  }
  await wait(300);
}

/** Zoome par les boutons de l'éditeur jusqu'à approcher `cible`. */
async function zoomer(cible) {
  const plus = element.shadowRoot.querySelector('.react-flow__controls-zoomin');
  const moins = element.shadowRoot.querySelector('.react-flow__controls-zoomout');
  for (let i = 0; i < 12; i++) {
    const zoom = transform()[2];
    if (Math.abs(zoom - cible) / cible < 0.12) {
      return;
    }
    (zoom < cible ? plus : moins).click();
    await wait(350);
  }
}

/** Les DMNShape du fichier, par id d'élément. */
function formes() {
  const doc = new DOMParser().parseFromString(element.getXml(), 'application/xml');
  const out = new Map();
  for (const shape of doc.getElementsByTagNameNS('*', 'DMNShape')) {
    const b = shape.getElementsByTagNameNS('*', 'Bounds')[0];
    out.set(shape.getAttribute('dmnElementRef'), {
      x: Number(b.getAttribute('x')), y: Number(b.getAttribute('y'))
    });
  }
  return out;
}

/**
 * Dépose `classe` (bouton de la palette) au centre de la vue ; rend
 * la forme créée, le point de dépôt attendu en coordonnées du DRD et
 * le nombre de `urban-dmn-change` émis.
 */
async function deposer(classe) {
  const avant = formes();
  let changes = 0;
  const compter = () => changes++;
  element.addEventListener('urban-dmn-change', compter);
  const box = pane().getBoundingClientRect();
  const [ tx, ty, zoom ] = transform();
  // dropTo dépose au centre de la cible
  const attendu = {
    x: (box.width / 2 - tx) / zoom,
    y: (box.height / 2 - ty) / zoom
  };
  const bouton = element.shadowRoot.querySelector(
    '.kie-dmn-editor--palette-button.' + classe);
  await page.elementLocator(bouton).dropTo(page.elementLocator(pane()));
  await wait(600);
  element.removeEventListener('urban-dmn-change', compter);
  const nouvelles = [ ...formes() ].filter(([ id ]) => !avant.has(id));
  return { nouvelles, attendu, changes };
}

/** La forme est posée au point de dépôt (grille de 20 de KIE près). */
function expectAuPointDeDepot({ nouvelles, attendu }) {
  expect(nouvelles).toHaveLength(1);
  const [ , pos ] = nouvelles[0];
  expect(Math.abs(pos.x - attendu.x)).toBeLessThanOrEqual(20);
  expect(Math.abs(pos.y - attendu.y)).toBeLessThanOrEqual(20);
}

/** Le nœud créé est rendu dans la partie visible du schéma. */
function expectVisible([ id ]) {
  const node = element.shadowRoot.querySelector(
    '.react-flow__node[data-id="#' + id + '"]');
  expect(node).not.toBeNull();
  const r = node.getBoundingClientRect();
  const v = pane().getBoundingClientRect();
  expect(r.left < v.right && r.right > v.left
    && r.top < v.bottom && r.bottom > v.top).toBe(true);
}

describe('poser depuis la palette', () => {
  it('test_depot_vue_deplacee_loin_de_l_origine_arrive_au_point_de_depot', async () => {
    await monter(remise);
    await deplacer(0, -5000);
    expect(transform()[1]).toBeGreaterThan(4000);
    const depot = await deposer('decision');
    expectAuPointDeDepot(depot);
    expect(depot.nouvelles[0][1].y).toBeLessThan(-4000);
    expectVisible(depot.nouvelles[0]);
    expect(depot.changes).toBe(1);
  });

  it('test_depots_successifs_chaque_depot_cree_son_element', async () => {
    // le bug : un dépôt sur deux perdu (le nom du précédent en édition)
    await monter(remise);
    await deplacer(0, -5000);
    for (const classe of [ 'knowledge-source', 'input-data', 'bkm',
      'text-annotation', 'decision' ]) {
      const depot = await deposer(classe);
      expectAuPointDeDepot(depot);
      expectVisible(depot.nouvelles[0]);
      expect(depot.changes).toBe(1);
    }
  });

  it('test_meme_forme_deux_fois_au_meme_endroit_deux_elements_visibles', async () => {
    await monter(remise);
    const premier = await deposer('decision');
    const second = await deposer('decision');
    expectAuPointDeDepot(premier);
    expectAuPointDeDepot(second);
    expect(second.nouvelles[0][0]).not.toBe(premier.nouvelles[0][0]);
    expectVisible(premier.nouvelles[0]);
    expectVisible(second.nouvelles[0]);
  });

  for (const zoom of [ 0.5, 2 ]) {
    it(`test_depot_zoom_${ zoom * 100 }_pourcent_arrive_au_point_de_depot`, async () => {
      await monter(remise);
      await zoomer(zoom);
      expect(Math.abs(transform()[2] - zoom) / zoom).toBeLessThan(0.12);
      for (const classe of [ 'decision', 'input-data' ]) {
        const depot = await deposer(classe);
        expectAuPointDeDepot(depot);
        expectVisible(depot.nouvelles[0]);
      }
    });
  }

  for (const dx of [ 3000, -6000 ]) {
    it(`test_depot_vue_deplacee_horizontalement_${ dx }_arrive_au_point_de_depot`, async () => {
      await monter(remise);
      await deplacer(dx, 0);
      const depot = await deposer('knowledge-source');
      expectAuPointDeDepot(depot);
      expectVisible(depot.nouvelles[0]);
    });
  }

  it('test_diagramme_vide_vue_a_l_origine_arrive_au_point_de_depot', async () => {
    await monter(EMPTY);
    // l'accueil du diagramme vide fait pulser la palette (animation
    // sans fin : jamais « stable » pour Playwright) ; on le referme
    // comme l'utilisateur, la vue reste à l'origine
    element.shadowRoot.querySelector('.kie-dmn-editor--diagram-empty-state button[title="Close"]')
      ?.click();
    await wait(300);
    const depot = await deposer('decision');
    expectAuPointDeDepot(depot);
    expectVisible(depot.nouvelles[0]);
  });
});

describe('nœud créé par l’hôte (addReferencedNode)', () => {
  it('test_sans_position_vue_deplacee_arrive_au_centre_de_la_vue', async () => {
    await monter(remise);
    await deplacer(-3000, -5000);
    let changes = 0;
    element.addEventListener('urban-dmn-change', () => changes++);
    const id = element.addReferencedNode({ cle: 'OBJ-1', nom: 'Objet' });
    await until(() => element.shadowRoot.querySelector(
      '.react-flow__node[data-id="#' + id + '"]'));
    const pos = formes().get(id);
    const box = pane().getBoundingClientRect();
    const [ tx, ty, zoom ] = transform();
    expect(Math.abs(pos.x + 80 - (box.width / 2 - tx) / zoom)).toBeLessThanOrEqual(1);
    expect(Math.abs(pos.y + 40 - (box.height / 2 - ty) / zoom)).toBeLessThanOrEqual(1);
    expectVisible([ id ]);
    expect(changes).toBe(1);
  });

  it('test_avec_position_garde_exactement_la_position_donnee', async () => {
    await monter(remise);
    await deplacer(0, -5000);
    const id = element.addReferencedNode({
      cle: 'OBJ-2', nom: 'Objet', position: { x: 640, y: 260 }
    });
    expect(formes().get(id)).toEqual({ x: 640, y: 260 });
  });

  it('test_sans_position_editeur_non_affiche_repli_en_80_80', async () => {
    element = document.createElement('urban-dmn');
    element.style.display = 'none';
    host = element;
    document.body.appendChild(element);
    element.setXml(remise);
    const id = element.addReferencedNode({ cle: 'OBJ-3', nom: 'Objet' });
    expect(formes().get(id)).toEqual({ x: 80, y: 80 });
  });

  it('test_ajout_par_l_hote_puis_depot_les_deux_elements_restent', async () => {
    await monter(remise);
    const id = element.addReferencedNode({ cle: 'OBJ-4', nom: 'Objet' });
    const depot = await deposer('decision');
    expectAuPointDeDepot(depot);
    expect(formes().has(id)).toBe(true);
  });
});
