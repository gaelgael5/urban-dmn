/**
 * L'enregistrement outillé : à chaque sauvegarde l'hôte récupère,
 * en plus du XML, la vignette SVG du schéma et un résumé du modèle
 * — et il crée ses nouveaux fichiers à partir du gabarit vide.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { UrbanDmnElement } from '../../src/index.ts';
import remise from '../../site/public/remise-accordee.dmn?raw';
import referenced from '../fixtures/referenced.dmn?raw';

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

beforeEach(() => {
  element = document.createElement('urban-dmn');
  element.style.width = '1100px';
  element.style.height = '650px';
  document.body.appendChild(element);
});

afterEach(() => {
  element.remove();
});

describe('enregistrement outillé', () => {
  it('getDiagramSvg rend la vignette du schéma', async () => {
    element.setXml(remise);
    await until(() =>
      element.shadowRoot.textContent.includes('Remise accordée'));

    const svg = await element.getDiagramSvg();
    expect(svg.length).toBeGreaterThan(500);
    const domdoc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    expect(domdoc.querySelector('parsererror')).toBeNull();
    expect(svg).toContain('Remise accordée');
    expect(svg).toContain('Politique commerciale');
  });

  it('getSummary compte le modèle et liste les références', async () => {
    element.setXml(remise);
    expect(element.getSummary()).toEqual({
      decisions: 2,
      donneesEntree: 2,
      sourcesAutorite: 1,
      bkm: 0,
      references: []
    });

    element.setXml(referenced);
    const summary = element.getSummary();
    expect(summary.donneesEntree).toBe(1);
    expect(summary.sourcesAutorite).toBe(1);
    expect(summary.references.map((r) => r.cle).sort()).toEqual(
      [ 'CONSTRAINT-7', 'OBJ-42' ]);
  });

  it('le gabarit vide s’ouvre, s’exporte, se rouvre, et se peuple', async () => {
    const xml = UrbanDmnElement.emptyXml({ name: 'Décision D-7' });
    element.setXml(xml);
    expect(element.lastError).toBeUndefined();
    expect(element.getSummary()).toMatchObject({
      decisions: 0, donneesEntree: 0, sourcesAutorite: 0, bkm: 0
    });

    // aller-retour
    element.setXml(element.getXml());
    expect(element.lastError).toBeUndefined();

    // on peut poser un objet dessus
    element.delegates = { resolveObjectName: () => 'Client' };
    const id = element.addReferencedNode({
      cle: 'OBJ-CLIENT', position: { x: 200, y: 160 } });
    await until(() =>
      element.shadowRoot.textContent.includes('Client'));
    expect(element.getSummary().donneesEntree).toBe(1);
    expect(element.references().map((r) => r.elementId)).toContain(id);
  });

  it('sans modèle ouvert : erreurs claires', async () => {
    expect(() => element.getSummary()).toThrow(/model/i);
    await expect(element.getDiagramSvg()).rejects.toThrow(/model/i);
  });
});

describe('vignette sans affichage (éditeur maison)', () => {
  it('test_getdiagramsvg_sur_un_element_jamais_attache', async () => {
    const seul = document.createElement('urban-dmn');
    seul.setXml(remise);
    const svg = await seul.getDiagramSvg();
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    expect(doc.querySelector('parsererror')).toBeNull();
    expect(doc.documentElement.localName).toBe('svg');
    expect(svg).toContain('Remise accordée');
    expect(svg).toContain('urban-dmn-closed-arrow');
  });
});
