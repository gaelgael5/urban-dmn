/**
 * Cadrer la vue sur tout le dessin à l'ouverture d'un fichier
 * (ticket « Cadrer la vue sur l'ensemble du dessin à l'ouverture
 * d'un fichier (setXml) », epic « Retours d'intégration Ossie »).
 * Constat : un dessin vers y = -5000 s'ouvrait sur l'origine, écran
 * « vide ou presque ».
 */

import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';

import '../../src/index.ts';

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

/** Un DRD de décisions isolées, aux positions données. */
function drd(positions) {
  const elements = positions.map((_, i) =>
    `<decision id="_d${ i }" name="Décision ${ i }"><variable id="_v${ i }" name="Décision ${ i }"/></decision>`);
  const shapes = positions.map(([ x, y ], i) =>
    `<dmndi:DMNShape id="_s${ i }" dmnElementRef="_d${ i }"><dc:Bounds x="${ x }" y="${ y }" width="160" height="80"/></dmndi:DMNShape>`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<definitions xmlns="https://www.omg.org/spec/DMN/20230324/MODEL/"
  xmlns:dmndi="https://www.omg.org/spec/DMN/20230324/DMNDI/"
  xmlns:dc="http://www.omg.org/spec/DMN/20180521/DC/"
  id="_cadrage" name="Cadrage" namespace="https://urban-dmn.example/cadrage">
  ${ elements.join('\n  ') }
  <dmndi:DMNDI><dmndi:DMNDiagram id="_drd" name="DRD">
    ${ shapes.join('\n    ') }
  </dmndi:DMNDiagram></dmndi:DMNDI>
</definitions>`;
}

// le dessin de Gael : tout vers y = -5260 / -4960
const LOIN = drd([ [ 100, -5260 ], [ 460, -5260 ], [ -80, -4960 ], [ 280, -4960 ] ]);
// le même, plus un élément resté près de l'origine
const ECARTE = drd([ [ 100, -5260 ], [ 460, -5260 ], [ -80, -4960 ], [ 112, 112 ] ]);
const SEUL = drd([ [ 2000, 3000 ] ]);
const VIDE = drd([]);

let element;

afterEach(() => {
  element?.remove();
  element = undefined;
});

async function monter({ display = 'block' } = {}) {
  await page.viewport(1200, 800);
  element = document.createElement('urban-dmn');
  element.style.cssText = `display:${ display };width:1100px;height:650px`;
  document.body.appendChild(element);
}

/** [tx, ty, zoom] de la vue reactflow. */
function transform() {
  const style = element.shadowRoot.querySelector('.react-flow__viewport')
    .style.transform;
  const [ , tx, ty, zoom ] = style.match(
    /translate\(([-\d.]+)px, ([-\d.]+)px\) scale\(([-\d.]+)\)/);
  return [ Number(tx), Number(ty), Number(zoom) ];
}

/** Ids des décisions dont le nœud est entièrement dans la vue. */
function visibles() {
  const pane = element.shadowRoot.querySelector('.react-flow__pane')
    .getBoundingClientRect();
  return [ ...element.shadowRoot.querySelectorAll('.react-flow__node') ]
    .filter((n) => {
      const r = n.getBoundingClientRect();
      return r.width > 0 && r.left >= pane.left - 1 && r.right <= pane.right + 1
        && r.top >= pane.top - 1 && r.bottom <= pane.bottom + 1;
    })
    .map((n) => n.getAttribute('data-id'))
    .sort();
}

const tous = (n) => Array.from({ length: n }, (_, i) => '_d' + i).sort();

/** Attend que la vue ait fini de bouger (animation du cadrage). */
async function vueStable() {
  let previous = '';
  await until(() => {
    const current = element.shadowRoot.querySelector('.react-flow__viewport')
      ?.style.transform ?? '';
    const stable = current !== '' && current === previous;
    previous = current;
    return stable;
  }, { step: 250 });
}

async function ouvrir(xml) {
  element.setXml(xml);
  await until(() => element.shadowRoot.querySelector('.react-flow__pane'));
  await wait(600);
  await vueStable();
}

describe('cadrage à l’ouverture', () => {
  it('test_dessin_loin_de_l_origine_tous_les_elements_visibles', async () => {
    await monter();
    await ouvrir(LOIN);
    expect(visibles()).toEqual(tous(4));
  });

  it('test_elements_tres_ecartes_tous_visibles_zoom_reduit', async () => {
    await monter();
    await ouvrir(ECARTE);
    const [ , , zoom ] = transform();
    expect(zoom).toBeLessThan(1);
    expect(zoom).toBeGreaterThanOrEqual(0.1);
    // au-delà de la borne de zoom, la vue est centrée sur l'ensemble
    const pane = element.shadowRoot.querySelector('.react-flow__pane')
      .getBoundingClientRect();
    const [ tx, ty ] = transform();
    const centreX = (pane.width / 2 - tx) / zoom;
    const centreY = (pane.height / 2 - ty) / zoom;
    expect(centreX).toBeGreaterThan(-80);
    expect(centreX).toBeLessThan(620);
    expect(centreY).toBeGreaterThan(-5260);
    expect(centreY).toBeLessThan(192);
    if (zoom > 0.1001) {
      expect(visibles()).toEqual(tous(4));
    }
  });

  it('test_un_seul_element_centre_sans_depasser_100_pourcent', async () => {
    await monter();
    await ouvrir(SEUL);
    const [ tx, ty, zoom ] = transform();
    expect(zoom).toBeLessThanOrEqual(1);
    const pane = element.shadowRoot.querySelector('.react-flow__pane')
      .getBoundingClientRect();
    expect(Math.abs((pane.width / 2 - tx) / zoom - 2080)).toBeLessThan(5);
    expect(Math.abs((pane.height / 2 - ty) / zoom - 3040)).toBeLessThan(5);
    expect(visibles()).toEqual([ '_d0' ]);
  });

  it('test_diagramme_vide_aucune_erreur_vue_par_defaut', async () => {
    await monter();
    const erreurs = [];
    element.addEventListener('urban-dmn-error', (e) => erreurs.push(e.detail));
    await ouvrir(VIDE);
    expect(erreurs).toEqual([]);
    // la vue par défaut de React Flow : origine, 100 %
    expect(transform()).toEqual([ 0, 0, 1 ]);
  });

  it('test_fichier_invalide_erreur_inchangee_aucun_cadrage', async () => {
    await monter();
    const erreurs = [];
    element.addEventListener('urban-dmn-error', (e) => erreurs.push(e.detail.code));
    element.setXml('<pas du DMN');
    element.setXml('');
    await wait(500);
    expect(erreurs).toEqual([ 'xml_invalide', 'document_vide' ]);
    expect(element.shadowRoot.querySelector('.urban-dmn-error, .urban-dmn-message'))
      .not.toBeNull();
  });

  it('test_cadrage_sans_urban_dmn_change_ni_modification_du_xml', async () => {
    await monter();
    let changes = 0;
    element.addEventListener('urban-dmn-change', () => changes++);
    element.setXml(LOIN);
    const avant = element.getXml();
    await until(() => element.shadowRoot.querySelector('.react-flow__pane'));
    await wait(600);
    await vueStable();
    expect(visibles()).toEqual(tous(4));
    await wait(700);
    expect(changes).toBe(0);
    expect(element.getXml()).toBe(avant);
  });

  it('test_second_setxml_recadre_sur_le_nouveau_fichier', async () => {
    await monter();
    await ouvrir(LOIN);
    await ouvrir(SEUL);
    expect(visibles()).toEqual([ '_d0' ]);
    const [ tx, , zoom ] = transform();
    const pane = element.shadowRoot.querySelector('.react-flow__pane')
      .getBoundingClientRect();
    expect(Math.abs((pane.width / 2 - tx) / zoom - 2080)).toBeLessThan(5);
  });

  it('test_element_cache_au_setxml_cadre_quand_il_devient_visible', async () => {
    await monter({ display: 'none' });
    element.setXml(LOIN);
    await wait(800);
    element.style.display = 'block';
    await until(() => element.shadowRoot.querySelector('.react-flow__pane'));
    await wait(600);
    await vueStable();
    expect(visibles()).toEqual(tous(4));
  });
});

describe('fit() : recadrer pour consulter', () => {
  const centre = () => {
    const [ tx, ty, zoom ] = transform();
    const pane = element.shadowRoot.querySelector('.react-flow__pane')
      .getBoundingClientRect();
    return [ (pane.width / 2 - tx) / zoom, (pane.height / 2 - ty) / zoom, zoom ];
  };

  it('test_fit_petit_dessin_deplace_recentre_et_agrandi_au_dela_de_100', async () => {
    await monter();
    await ouvrir(LOIN);
    // l'utilisateur s'est perdu : vue ramenée loin du dessin, à 30 %
    element.shadowRoot.querySelector('.urban-dmn-controls button[aria-label="Zoom arrière"]').click();
    element.shadowRoot.querySelector('.urban-dmn-controls button[aria-label="Zoom arrière"]').click();
    await vueStable();
    let changes = 0;
    element.addEventListener('urban-dmn-change', () => changes++);
    element.fit();
    await wait(400);
    await vueStable();
    const [ cx, cy, zoom ] = centre();
    // dessin : x -80 → 620, y -5260 → -4880 ; centre (270, -5070)
    expect(Math.abs(cx - 270)).toBeLessThan(5);
    expect(Math.abs(cy - (-5070))).toBeLessThan(5);
    // 700 de large dans 1100 px : agrandi au-delà du plafond d'ouverture
    expect(zoom).toBeGreaterThan(1);
    expect(visibles()).toEqual(tous(4));
    expect(changes).toBe(0);
  });

  it('test_fit_element_seul_plafonne_a_200_pourcent', async () => {
    await monter();
    await ouvrir(SEUL);
    element.fit();
    await wait(400);
    await vueStable();
    const [ cx, cy, zoom ] = centre();
    expect(zoom).toBeCloseTo(2, 2);
    expect(Math.abs(cx - 2080)).toBeLessThan(5);
    expect(Math.abs(cy - 3040)).toBeLessThan(5);
  });

  it('test_fit_bouton_tout_afficher_meme_cadrage', async () => {
    await monter();
    await ouvrir(SEUL);
    element.shadowRoot.querySelector('.urban-dmn-controls button[aria-label="Tout afficher"]').click();
    await wait(400);
    await vueStable();
    expect(transform()[2]).toBeCloseTo(2, 2);
  });

  it('test_fit_sans_modele_aucun_modele_vide_ou_table_sans_effet', async () => {
    await monter();
    let code;
    try {
      element.fit();
    } catch (e) {
      code = e.code;
    }
    expect(code).toBe('aucun_modele');
    await ouvrir(VIDE);
    element.fit();
    await wait(300);
    expect(transform()).toEqual([ 0, 0, 1 ]);
    await ouvrir(LOIN);
    const avant = transform();
    await element.openDecisionTable('_d0').catch(() => {});
    element.fit();
    await wait(300);
    element.closeDecisionTable();
    await wait(300);
    expect(transform()).toEqual(avant);
  });
});
