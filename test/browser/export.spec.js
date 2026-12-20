/**
 * Export selon le standard urban-* (docflow globals b86658f8) :
 * getExportCapabilities() et exportDiagram(), SVG et PNG du DRD, XML
 * DMN. Le point dur du standard (§2) est vérifié en vrai navigateur :
 * même contenu pour un élément jamais attaché, visible, caché,
 * `display:none` ou hors écran.
 */

import { afterEach, describe, expect, it } from 'vitest';

import {
  CHANGE_EVENT, ERROR_EVENT, SELECTION_EVENT, UrbanDmnElement, VIEW_EVENT,
  exportDmn
} from '../../src/index.ts';
import pkg from '../../package.json';
import capabilitiesSource from '../../src/export/capabilities.json';
import { exportCapabilitiesFile } from '../../scripts/export-capabilities.mjs';
import reference from '../fixtures/export-reference.dmn?raw';

const created = [];
afterEach(() => {
  for (const el of created.splice(0)) {
    el.remove();
  }
});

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

/** Un élément chargé, jamais attaché à la page. */
function detached(xml = reference) {
  const el = document.createElement('urban-dmn');
  created.push(el);
  if (xml !== null) {
    el.setXml(xml);
  }
  return el;
}

/** Un élément attaché, dans l'état d'affichage demandé. */
async function attached(mode, xml = reference) {
  const el = document.createElement('urban-dmn');
  created.push(el);
  el.style.width = '1100px';
  el.style.height = '650px';
  if (mode === 'display-none') {
    el.style.display = 'none';
  } else if (mode === 'visibility-hidden') {
    el.style.visibility = 'hidden';
  } else if (mode === 'offscreen') {
    el.style.position = 'absolute';
    el.style.left = '-9000px';
  }
  document.body.appendChild(el);
  el.setXml(xml);
  if (mode === 'visible') {
    await until(() => el.shadowRoot.querySelector(
      '.react-flow__node[data-id="_eligible"]'));
  }
  return el;
}

const parseSvg = (svg) =>
  new DOMParser().parseFromString(svg, 'image/svg+xml');

async function decodePng(bytes) {
  const bitmap = await createImageBitmap(new Blob([ bytes ], { type: 'image/png' }));
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(bitmap, 0, 0);
  return { width: bitmap.width, height: bitmap.height,
    pixel: (x, y) => [ ...ctx.getImageData(x, y, 1, 1).data ] };
}

async function rejection(promise) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('expected a rejection');
}

describe('getExportCapabilities', () => {
  it('répond avant tout setXml, sur un élément jamais attaché', async () => {
    const caps = await detached(null).getExportCapabilities();
    expect(caps.standard).toBe('1');
    expect(caps.component).toEqual({ name: 'urban-dmn', version: pkg.version });
    expect(caps.formats.map((f) => f.id)).toEqual([ 'svg', 'png', 'dmn' ]);
    const png = caps.formats.find((f) => f.id === 'png');
    expect(png.output).toBe('binary');
    expect(png.genres[0].id).toBe('drd');
    expect(png.options.map((o) => o.id)).toEqual([ 'margin', 'background', 'scale', 'decision' ]);
    const scale = png.options.find((o) => o.id === 'scale');
    expect([ scale.default, scale.min, scale.max ]).toEqual([ 2, 1, 4 ]);
  });

  it('est identique au fichier publié dans le paquet Python', async () => {
    const caps = await detached(null).getExportCapabilities();
    expect(caps).toEqual(exportCapabilitiesFile(capabilitiesSource, pkg));
  });
});

describe('export SVG du DRD', () => {
  it('est un SVG autonome du DRD de référence', async () => {
    const result = await detached().exportDiagram({ format: 'svg' });
    expect(result).toMatchObject({ format: 'svg', genre: 'drd', version: '1.1',
      mediaType: 'image/svg+xml', filename: 'eligibilite-au-pret.svg' });
    const svg = result.content;
    expect(svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);

    const doc = parseSvg(svg);
    expect(doc.querySelector('parsererror')).toBeNull();
    const root = doc.documentElement;
    expect(root.getAttribute('xmlns')).toBe('http://www.w3.org/2000/svg');
    expect(root.getAttribute('version')).toBe('1.1');
    // dessin : x de -120 à 660, y de 40 à 460, plus 20 de marge
    expect(root.getAttribute('width')).toBe('820');
    expect(root.getAttribute('height')).toBe('460');
    expect(root.getAttribute('viewBox')).toBe('-140 20 820 460');

    // autonome : aucune variable, classe, référence externe
    expect(svg).not.toMatch(/var\(--|class=|href=|context-fill|calc\(|NaN/);
    for (const family of svg.matchAll(/font-family="([^"]+)"/g)) {
      expect(family[1]).toMatch(/sans-serif$/);
    }
    for (const id of svg.matchAll(/ id="([^"]+)"/g)) {
      expect(id[1]).toMatch(/^[A-Za-z_][\w.-]*$/);
    }
    for (const ref of svg.matchAll(/url\(#([^)]+)\)/g)) {
      expect(doc.getElementById(ref[1])).not.toBeNull();
    }

    // le contenu : libellés, coloration DMNDI, formes KIE
    for (const label of [ 'Prêt éligible', 'Niveau de risque', 'Demandeur',
      'Montant demandé', 'Barème de risque' ]) {
      expect(svg).toContain(label);
    }
    // couleurs SVG 1.1 : hexadécimal + opacité séparée, jamais rgba()
    expect(svg).not.toContain('rgba(');
    expect(svg).toContain('fill="#dbeafe" fill-opacity="0.9"');
    expect(svg).toContain('stroke="#1d4ed8"');
    expect(svg).toContain('fill="#1e3a8a" text-anchor');
    expect(svg).toContain('url(#urban-dmn-open-arrow)'); // exigence de connaissance
    expect(svg).toContain('stroke-dasharray="5 5"');
    expect(result.counts).toEqual({ exported: { element: 5, relation: 4 },
      skipped: {} });
    expect(result.warnings).toEqual([]);
  });

  it('dessine comme l’écran : mêmes positions relatives que l’éditeur', async () => {
    const el = await attached('visible');
    await new Promise((resolve) => setTimeout(resolve, 400));
    const { content } = await el.exportDiagram({ format: 'svg' });
    const doc = parseSvg(content);
    // les nœuds rectangulaires du SVG, par libellé
    const svgBox = (label) => {
      const text = [ ...doc.querySelectorAll('text') ]
        .find((t) => t.textContent.includes(label));
      const shape = text.parentNode.firstElementChild;
      return { x: Number(shape.getAttribute('x')), y: Number(shape.getAttribute('y')) };
    };
    const screenBox = (id) => el.shadowRoot.querySelector(
      `.react-flow__node[data-id="${ id }"]`).getBoundingClientRect();
    const a = screenBox('_eligible');
    const b = screenBox('_risque');
    const c = screenBox('_montant');
    const sa = svgBox('Prêt éligible');
    const sb = svgBox('Niveau de risque');
    const sc = svgBox('Montant demandé');
    const zoom = (a.x - b.x) / (sa.x - sb.x);
    expect(zoom).toBeGreaterThan(0);
    expect((a.y - b.y) / (sa.y - sb.y)).toBeCloseTo(zoom, 1);
    expect((c.x - a.x) / (sc.x - sa.x)).toBeCloseTo(zoom, 1);
    expect((c.y - a.y) / (sc.y - sa.y)).toBeCloseTo(zoom, 1);
  });

  it('applique le style de trait local posé par setNodeStyle', async () => {
    const el = detached();
    el.setNodeStyle('_montant', { traitStyle: 'dashed' });
    const { content } = await el.exportDiagram({ format: 'svg' });
    expect(content).toContain('stroke-dasharray="8 4"');
  });

  it('options margin et background, dont transparent', async () => {
    const el = detached();
    const wide = await el.exportDiagram({ format: 'svg',
      options: { margin: 0, background: '#102030' } });
    expect(parseSvg(wide.content).documentElement.getAttribute('width')).toBe('780');
    expect(wide.content).toContain('fill="#102030"');
    const clear = await el.exportDiagram({ format: 'svg',
      options: { background: 'transparent' } });
    // pas de rectangle de fond (celui-ci couvre tout le viewBox)
    expect(clear.content).not.toContain('<rect x="-140" y="20"');
    expect(wide.content).toContain('<rect x="-120" y="40" width="780"');
  });
});

describe('export PNG du DRD', () => {
  it('est un PNG valide : dimensions × scale, fond blanc, couleurs', async () => {
    const el = detached();
    const result = await el.exportDiagram({ format: 'png' });
    expect(result).toMatchObject({ format: 'png', genre: 'drd', version: '1.2',
      mediaType: 'image/png', filename: 'eligibilite-au-pret.png' });
    const bytes = result.content;
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect([ ...bytes.slice(0, 8) ]).toEqual([ 137, 80, 78, 71, 13, 10, 26, 10 ]);

    const png = await decodePng(bytes);
    expect([ png.width, png.height ]).toEqual([ 820 * 2, 460 * 2 ]);
    expect(png.pixel(2, 2)).toEqual([ 255, 255, 255, 255 ]);
    // centre du nœud « Prêt éligible » (x 300..480, y 40..120) : son fond
    const [ r, g, b ] = png.pixel((390 + 140) * 2, (60 - 20) * 2);
    expect(Math.abs(r - 219) + Math.abs(g - 234) + Math.abs(b - 254))
      .toBeLessThan(12);
    expect(result.counts.exported).toEqual({ element: 5, relation: 4 });
  });

  it('scale change la densité, transparent donne un canal alpha', async () => {
    const el = detached();
    const one = await decodePng((await el.exportDiagram({ format: 'png',
      options: { scale: 1, background: 'transparent' } })).content);
    expect([ one.width, one.height ]).toEqual([ 820, 460 ]);
    expect(one.pixel(2, 2)[3]).toBe(0);
  });

  it('scale hors bornes : EXPORT_OPTION_INVALID', async () => {
    const el = detached();
    for (const scale of [ 0.5, 5, '2' ]) {
      const error = await rejection(el.exportDiagram({ format: 'png',
        options: { scale } }));
      expect(error.name).toBe('ExportError');
      expect(error.code).toBe('EXPORT_OPTION_INVALID');
    }
  });

  it('deux appels identiques rendent les mêmes octets', async () => {
    const el = detached();
    const a = await el.exportDiagram({ format: 'png' });
    const b = await el.exportDiagram({ format: 'png' });
    expect(b.content).toEqual(a.content);
  });
});

describe('indépendance vis-à-vis de l’affichage (standard §2)', () => {
  it('même SVG et même PNG : jamais attaché, visible, caché, display:none, hors écran',
    async () => {
      const expected = detached();
      const svg = (await expected.exportDiagram({ format: 'svg' })).content;
      const png = (await expected.exportDiagram({ format: 'png' })).content;
      for (const mode of [ 'visible', 'visibility-hidden', 'display-none',
        'offscreen' ]) {
        const el = await attached(mode);
        expect((await el.exportDiagram({ format: 'svg' })).content, mode)
          .toBe(svg);
        expect((await el.exportDiagram({ format: 'png' })).content, mode)
          .toEqual(png);
      }
    });

  it('la fonction pure exportDmn rend le même SVG que l’élément', async () => {
    const fromElement = await detached().exportDiagram({ format: 'svg' });
    const pure = await exportDmn(reference, { format: 'svg' });
    expect(pure.content).toBe(fromElement.content);
  });
});

describe('export DMN', () => {
  it('rend le XML de getXml, relu sans perte', async () => {
    const el = detached();
    const result = await el.exportDiagram({ format: 'dmn' });
    expect(result).toMatchObject({ format: 'dmn', genre: 'decision',
      version: '1.6', mediaType: 'application/xml',
      filename: 'eligibilite-au-pret.dmn' });
    expect(result.content).toBe(el.getXml());
    expect(result.counts.exported).toEqual({ element: 5, relation: 4, annotation: 0 });

    const again = detached(result.content);
    expect(again.originalVersion).toBe('1.6');
    expect(again.getXml()).toBe(result.content);
  });
});

describe('cas limites et refus', () => {
  it('aucun modèle : EXPORT_NO_DOCUMENT, et urban-dmn-error export_impossible',
    async () => {
      const el = detached(null);
      const events = [];
      el.addEventListener(ERROR_EVENT, (e) => events.push(e.detail));
      const error = await rejection(el.exportDiagram({ format: 'svg' }));
      expect(error.name).toBe('ExportError');
      expect(error.code).toBe('EXPORT_NO_DOCUMENT');
      expect(events).toEqual([ { code: 'export_impossible',
        message: error.message, operation: 'exportDiagram',
        exportCode: 'EXPORT_NO_DOCUMENT' } ]);
    });

  it('modèle vide : fichiers valides, compteurs à zéro, EXPORT_EMPTY', async () => {
    const el = detached(UrbanDmnElement.emptyXml({ name: 'Vide' }));
    for (const format of [ 'svg', 'png', 'dmn' ]) {
      const result = await el.exportDiagram({ format });
      expect(result.warnings.map((w) => w.code), format).toContain('EXPORT_EMPTY');
      expect(Object.values(result.counts.exported).every((n) => n === 0), format)
        .toBe(true);
    }
    const svg = (await el.exportDiagram({ format: 'svg' })).content;
    expect(parseSvg(svg).querySelector('parsererror')).toBeNull();
    expect(svg).toContain('Empty diagram');
    const png = await decodePng((await el.exportDiagram({ format: 'png' })).content);
    expect(png.width).toBeGreaterThan(0);
  });

  it('format, genre, version ou option inconnus : refus avec le code du standard',
    async () => {
      const el = detached();
      const cases = [
        [ { format: 'jpeg' }, 'EXPORT_FORMAT_UNKNOWN' ],
        [ { format: 'svg', genre: 'decision' }, 'EXPORT_GENRE_UNKNOWN' ],
        [ { format: 'dmn', version: '1.5' }, 'EXPORT_VERSION_UNKNOWN' ],
        [ { format: 'svg', options: { zoom: 2 } }, 'EXPORT_OPTION_INVALID' ],
        [ { format: 'svg', options: { margin: -1 } }, 'EXPORT_OPTION_INVALID' ],
        [ { format: 'svg', options: { background: '"/><script>' } },
          'EXPORT_OPTION_INVALID' ],
        [ { format: 'dmn', options: { scale: 2 } }, 'EXPORT_OPTION_INVALID' ]
      ];
      for (const [ request, code ] of cases) {
        const error = await rejection(el.exportDiagram(request));
        expect(error.code, JSON.stringify(request)).toBe(code);
      }
      const unknown = await rejection(el.exportDiagram({ format: 'jpeg' }));
      expect(unknown.detail).toEqual({ requested: 'jpeg',
        accepted: [ 'svg', 'png', 'dmn' ] });
      // sans document, une requête invalide se dit comme telle
      const empty = await rejection(detached(null).exportDiagram({ format: 'gif' }));
      expect(empty.code).toBe('EXPORT_FORMAT_UNKNOWN');
    });

  it('aucun effet de bord : vue, sélection, modèle, événements', async () => {
    const el = await attached('visible');
    await el.openDecisionTable('_eligible');
    const before = { xml: el.getXml(), opened: el.openedDecisionId,
      selection: JSON.stringify(el.selection) };
    const events = [];
    for (const type of [ CHANGE_EVENT, VIEW_EVENT, SELECTION_EVENT ]) {
      el.addEventListener(type, () => events.push(type));
    }
    for (const format of [ 'svg', 'png', 'dmn' ]) {
      await el.exportDiagram({ format });
    }
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(events).toEqual([]);
    expect({ xml: el.getXml(), opened: el.openedDecisionId,
      selection: JSON.stringify(el.selection) }).toEqual(before);
  });
});
