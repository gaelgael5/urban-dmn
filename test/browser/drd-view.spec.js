/**
 * Le schéma affiché par l'éditeur maison (ticket c8d88ea1 « Ouvrir un
 * fichier DMN et afficher le schéma avec l'éditeur maison », epic
 * « Éditeur DMN maison ») : chaque forme DMNDI à sa place, chaque
 * lien avec son style, sans Apache KIE.
 */

import { afterEach, describe, expect, it } from 'vitest';

import '../../src/index.ts';
import remise from '../../site/public/remise-accordee.dmn?raw';
import reference from '../fixtures/export-reference.dmn?raw';
import camunda from '../fixtures/camunda-dish.dmn?raw';
import toutes from '../fixtures/all-kinds.dmn?raw';
import builtJs from '../../dist/urban-dmn.js?raw';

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

let element;

afterEach(() => {
  element?.remove();
  element = undefined;
});

async function ouvrir(xml) {
  element = document.createElement('urban-dmn');
  element.style.cssText = 'display:block;width:1200px;height:800px';
  document.body.appendChild(element);
  element.setXml(xml);
  await until(() => element.shadowRoot.querySelector('.react-flow__viewport'));
  await wait(600);
}

/** Formes et liens DMNDI du fichier (ce que l'écran doit montrer). */
function attendu(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const shapes = [ ...doc.getElementsByTagNameNS('*', 'DMNShape') ].map((s) => {
    const b = s.getElementsByTagNameNS('*', 'Bounds')[0];
    return { id: s.getAttribute('dmnElementRef').replace(/^.*#/, ''),
      width: Number(b.getAttribute('width')), height: Number(b.getAttribute('height')) };
  });
  const edges = [ ...doc.getElementsByTagNameNS('*', 'DMNEdge') ]
    .map((e) => e.getAttribute('dmnElementRef').replace(/^.*#/, ''));
  return { shapes, edges };
}

const zoom = () => Number(element.shadowRoot.querySelector('.react-flow__viewport')
  .style.transform.match(/scale\(([\d.]+)\)/)[1]);
const noeud = (id) => element.shadowRoot.querySelector(`.react-flow__node[data-id="${ id }"]`);

describe('afficher le schéma', () => {
  for (const [ nom, xml ] of [ [ 'remise', remise ], [ 'reference', reference ],
    [ 'camunda', camunda ], [ 'toutes-natures', toutes ] ]) {
    it(`test_${ nom }_chaque_forme_et_chaque_lien_affiches`, async () => {
      await ouvrir(xml);
      const { shapes, edges } = attendu(xml);
      expect(shapes.length).toBeGreaterThan(0);
      for (const shape of shapes) {
        const node = noeud(shape.id);
        expect(node, shape.id).not.toBeNull();
        const r = node.getBoundingClientRect();
        expect(Math.abs(r.width - shape.width * zoom())).toBeLessThan(2);
        expect(Math.abs(r.height - shape.height * zoom())).toBeLessThan(2);
      }
      expect(element.shadowRoot.querySelectorAll('.react-flow__edge').length)
        .toBe(edges.length);
    });
  }

  it('test_couleurs_dmndi_appliquees', async () => {
    await ouvrir(reference);
    // _eligible : FillColor 219,234,254 / StrokeColor 29,78,216 / FontColor 30,58,138
    const svg = noeud('_eligible').querySelector('svg').innerHTML;
    expect(svg).toContain('fill="#dbeafe"');
    expect(svg).toContain('stroke="#1d4ed8"');
    expect(svg).toContain('fill="#1e3a8a"');
  });

  it('test_chaque_nature_de_lien_a_son_style', async () => {
    await ouvrir(toutes);
    const lien = (id) => element.shadowRoot.querySelector(
      `.react-flow__edge[data-testid="rf__edge-${ id }"]`).innerHTML;
    expect(lien('_ir')).toContain('url(#urban-dmn-closed-arrow)');
    expect(lien('_ir')).not.toContain('stroke-dasharray');
    expect(lien('_kr')).toContain('url(#urban-dmn-open-arrow)');
    expect(lien('_kr')).toContain('stroke-dasharray="5 5"');
    expect(lien('_ar')).toContain('url(#urban-dmn-closed-circle)');
    expect(lien('_assoc')).toContain('stroke-dasharray="1.5 10"');
    // les marqueurs sont définis dans le shadow root
    expect(element.shadowRoot.querySelector('#urban-dmn-closed-arrow')).not.toBeNull();
  });

  it('test_fichier_sans_dmndi_disposition_proposee_et_annoncee', async () => {
    const sansSchema = remise.replace(/<dmndi:DMNDI>[^]*<\/dmndi:DMNDI>/, '');
    expect(sansSchema).not.toContain('DMNShape');
    await ouvrir(sansSchema);
    expect(element.shadowRoot.querySelector('.urban-dmn-generated').textContent)
      .toContain("n'a pas de schéma");
    for (const id of [ '_client', '_montant', '_categorie', '_remise' ]) {
      expect(noeud(id), id).not.toBeNull();
    }
    // la disposition est une vue : le fichier n'est pas modifié
    expect(element.getXml()).not.toContain('DMNShape');
  });

  it('test_ouvrir_n_emet_aucun_change_et_relit_le_meme_modele', async () => {
    element = document.createElement('urban-dmn');
    element.style.cssText = 'display:block;width:1200px;height:800px';
    document.body.appendChild(element);
    let changes = 0;
    element.addEventListener('urban-dmn-change', () => changes++);
    element.setXml(remise);
    const premier = element.getXml();
    await wait(1200);
    expect(changes).toBe(0);
    expect(element.getXml()).toBe(premier);
    element.setXml(premier);
    expect(element.getXml()).toBe(premier);
  });

  it('test_interface_en_francais', async () => {
    await ouvrir(remise);
    const titres = [ ...element.shadowRoot.querySelectorAll('.urban-dmn-controls button') ]
      .map((b) => b.title);
    expect(titres).toEqual([ 'Zoom avant', 'Zoom arrière', 'Tout afficher' ]);
  });

  it('test_paquet_construit_sans_editeur_kie', () => {
    // l'éditeur KIE n'est plus dans le paquet ; les classes PatternFly
    // encore citées par styles.ts partent avec le ticket de retrait
    // de KIE (c5dbb2ca)
    expect(builtJs).not.toContain('kie-dmn-editor');
    expect(builtJs).not.toContain('boxed-expression');
  });
});
