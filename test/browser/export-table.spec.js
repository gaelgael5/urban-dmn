/**
 * Image d'une table de décision par le standard d'export urban-*
 * (ticket 884646c9) : genre `decision-table` des formats `svg` et
 * `png`, table désignée par l'option `decision` (id DMN de la
 * décision). Dessinée depuis le modèle : même image sur un élément
 * jamais attaché, caché ou visible, table ouverte ou non.
 */

import { afterEach, describe, expect, it } from 'vitest';

import { CHANGE_EVENT, VIEW_EVENT, exportDmn } from '../../src/index.ts';
import twoTables from '../fixtures/two-tables.dmn?raw';
import reference from '../fixtures/export-reference.dmn?raw';

const created = [];
afterEach(() => {
  for (const el of created.splice(0)) {
    el.remove();
  }
});

function detached(xml = twoTables) {
  const el = document.createElement('urban-dmn');
  created.push(el);
  el.setXml(xml);
  return el;
}

const parseSvg = (svg) => new DOMParser().parseFromString(svg, 'image/svg+xml');
/** Le texte affiché, sans les balises : ce qu'un lecteur voit. */
const textOf = (svg) => [ ...parseSvg(svg).querySelectorAll('tspan') ]
  .map((t) => t.textContent);

async function rejection(promise) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('expected a rejection');
}

const table = (decision, extra = {}) => ({ format: 'svg', genre: 'decision-table',
  ...extra, options: { decision, ...(extra.options ?? {}) } });

/** Les règles du standard §5 pour un SVG autonome. */
function expectSelfContained(svg) {
  expect(svg.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
  const doc = parseSvg(svg);
  expect(doc.querySelector('parsererror')).toBeNull();
  const root = doc.documentElement;
  expect(root.getAttribute('xmlns')).toBe('http://www.w3.org/2000/svg');
  expect(Number(root.getAttribute('width'))).toBeGreaterThan(0);
  expect(Number(root.getAttribute('height'))).toBeGreaterThan(0);
  expect(svg).not.toMatch(/<script|\son\w+=|foreignObject|href=|@import|var\(--|class=|NaN/i);
  for (const family of svg.matchAll(/font-family="([^"]+)"/g)) {
    expect(family[1]).toMatch(/sans-serif$/);
  }
}

describe('capacités', () => {
  it('annoncent le genre decision-table et l’option decision, en SVG et en PNG',
    async () => {
      const caps = await document.createElement('urban-dmn').getExportCapabilities();
      for (const id of [ 'svg', 'png' ]) {
        const format = caps.formats.find((f) => f.id === id);
        // le DRD reste le genre par défaut
        expect(format.genres.map((g) => g.id)).toEqual([ 'drd', 'decision-table' ]);
        expect(format.options.find((o) => o.id === 'decision'))
          .toMatchObject({ type: 'string', default: '' });
      }
    });
});

describe('SVG d’une table de décision', () => {
  it('chaque table s’exporte en SVG autonome, avec toute la table', async () => {
    const el = detached();
    const risque = await el.exportDiagram(table('_risque'));
    expect(risque).toMatchObject({ format: 'svg', genre: 'decision-table',
      version: '1.1', mediaType: 'image/svg+xml',
      filename: 'octroi-de-credit-niveau-de-risque.svg',
      view: { id: '_risque', label: 'Niveau de risque' },
      views: [ { id: '_risque', label: 'Niveau de risque' },
        { id: '_frais', label: 'Frais de dossier' } ],
      counts: { exported: { rule: 2, input: 1, output: 1, annotation: 1 }, skipped: {} },
      warnings: [] });
    expectSelfContained(risque.content);
    const texts = textOf(risque.content);
    // nom, politique, en-têtes, valeurs admises, règles, annotations
    for (const expected of [ 'Niveau de risque', 'Politique : Première (F)', 'F',
      'Montant demandé', 'Risque', 'Justification', '>= 0', '"faible", "élevé"',
      '< 10000 & client connu', '"faible"', '"élevé"', 'Petit montant',
      'sur deux lignes', 'Règle par défaut', '1', '2' ]) {
      expect(texts).toContain(expected);
    }
    // les caractères spéciaux sont échappés, pas injectés
    expect(risque.content).toContain('&lt; 10000 &amp; client connu');

    const frais = await el.exportDiagram(table('_frais'));
    expect(frais.filename).toBe('octroi-de-credit-frais-de-dossier.svg');
    expect(frais.counts.exported).toEqual({ rule: 3, input: 1, output: 1, annotation: 0 });
    expectSelfContained(frais.content);
    const fraisTexts = textOf(frais.content);
    for (const expected of [ 'Frais de dossier', 'Politique : Collecte (somme) (C+)',
      'Niveau de risque', 'Frais', '100', '250', '0', '3' ]) {
      expect(fraisTexts).toContain(expected);
    }
  });

  it('couleurs d’en-tête de l’écran : entrées, sorties, annotations', async () => {
    const { content } = await detached().exportDiagram(table('_risque'));
    for (const color of [ '#eef4fb', '#f0f7ee', '#f6f6f6' ]) {
      expect(content).toContain(`fill="${ color }"`);
    }
  });

  it('sans option decision : la première table du modèle', async () => {
    const el = detached();
    const first = await el.exportDiagram({ format: 'svg', genre: 'decision-table' });
    expect(first.view).toEqual({ id: '_risque', label: 'Niveau de risque' });
    expect(first.content).toBe((await el.exportDiagram(table('_risque'))).content);
  });

  it('même image : jamais attaché, lecture seule, attaché et table ouverte', async () => {
    const expected = (await detached().exportDiagram(table('_frais'))).content;

    const locked = detached();
    locked.readOnly = true;
    expect((await locked.exportDiagram(table('_frais'))).content).toBe(expected);

    const shown = document.createElement('urban-dmn');
    created.push(shown);
    shown.style.width = '900px';
    shown.style.height = '600px';
    document.body.appendChild(shown);
    shown.setXml(twoTables);
    await shown.openDecisionTable('_risque');
    const events = [];
    for (const type of [ CHANGE_EVENT, VIEW_EVENT ]) {
      shown.addEventListener(type, () => events.push(type));
    }
    expect((await shown.exportDiagram(table('_frais'))).content).toBe(expected);
    // aucun effet de bord : la table affichée reste celle de _risque
    expect(shown.openedDecisionId).toBe('_risque');
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(events).toEqual([]);

    expect((await exportDmn(twoTables, table('_frais'))).content).toBe(expected);
  });

  it('suit le XML rechargé : une règle modifiée apparaît', async () => {
    const el = detached();
    const before = await el.exportDiagram(table('_frais'));
    expect(textOf(before.content)).not.toContain('999');
    el.setXml(twoTables.replace('<text>250</text>', '<text>999</text>'));
    const after = await el.exportDiagram(table('_frais'));
    expect(textOf(after.content)).toContain('999');
    expect(textOf(after.content)).not.toContain('250');
  });

  it('options margin et background, dont transparent', async () => {
    const el = detached();
    const plain = await el.exportDiagram(table('_risque'));
    const wide = await el.exportDiagram(table('_risque', { options: { margin: 60 } }));
    const w = (svg) => Number(parseSvg(svg).documentElement.getAttribute('width'));
    expect(w(wide.content) - w(plain.content)).toBe(80);
    const clear = await el.exportDiagram(table('_risque',
      { options: { background: 'transparent' } }));
    expect(parseSvg(clear.content).documentElement.firstElementChild.getAttribute('fill'))
      .not.toBe('#ffffff');
  });
});

describe('PNG d’une table de décision', () => {
  it('est la rastérisation du SVG de la table, à l’échelle demandée', async () => {
    const el = detached();
    const svg = await el.exportDiagram(table('_risque'));
    const png = await el.exportDiagram(table('_risque', { format: 'png',
      options: { scale: 2 } }));
    expect(png).toMatchObject({ format: 'png', genre: 'decision-table',
      mediaType: 'image/png', filename: 'octroi-de-credit-niveau-de-risque.png',
      view: { id: '_risque', label: 'Niveau de risque' } });
    expect(png.content).toBeInstanceOf(Uint8Array);
    expect([ ...png.content.slice(0, 8) ])
      .toEqual([ 137, 80, 78, 71, 13, 10, 26, 10 ]);
    const bitmap = await createImageBitmap(new Blob([ png.content ], { type: 'image/png' }));
    const root = parseSvg(svg.content).documentElement;
    expect(bitmap.width).toBe(Number(root.getAttribute('width')) * 2);
    expect(bitmap.height).toBe(Number(root.getAttribute('height')) * 2);
  });
});

describe('refus', () => {
  it('table inconnue, supprimée ou décision sans table : EXPORT_VIEW_UNKNOWN', async () => {
    const el = detached();
    for (const id of [ '_inconnue', '_libre', '_montant' ]) {
      for (const format of [ 'svg', 'png' ]) {
        const error = await rejection(el.exportDiagram(table(id, { format })));
        expect(error.name).toBe('ExportError');
        expect(error.code).toBe('EXPORT_VIEW_UNKNOWN');
        expect(error.detail).toEqual({ requested: id, accepted: [ '_risque', '_frais' ] });
      }
    }
    // la décision supprimée du fichier : refus, jamais une image vide
    const withoutFrais = twoTables.replace(/<decision id="_frais"[\s\S]*?<\/decision>/, '');
    el.setXml(withoutFrais);
    const error = await rejection(el.exportDiagram(table('_frais')));
    expect(error.code).toBe('EXPORT_VIEW_UNKNOWN');
    expect(error.detail.accepted).toEqual([ '_risque' ]);
  });

  it('option decision pour le DRD : EXPORT_OPTION_INVALID', async () => {
    const error = await rejection(detached().exportDiagram({ format: 'svg',
      options: { decision: '_risque' } }));
    expect(error.code).toBe('EXPORT_OPTION_INVALID');
    const typed = await rejection(detached().exportDiagram(table(42)));
    expect(typed.code).toBe('EXPORT_OPTION_INVALID');
  });

  it('modèle sans table : SVG valide qui le dit, EXPORT_EMPTY', async () => {
    const result = await detached(reference).exportDiagram(
      { format: 'svg', genre: 'decision-table' });
    expectSelfContained(result.content);
    expect(result.content).toContain('No decision table');
    expect(result.views).toEqual([]);
    expect(result.view).toBeUndefined();
    expect(result.warnings.map((w) => w.code)).toEqual([ 'EXPORT_EMPTY' ]);
  });
});

describe('DRD inchangé', () => {
  it('le genre par défaut reste le DRD, sans view ni views', async () => {
    const result = await detached().exportDiagram({ format: 'svg' });
    expect(result.genre).toBe('drd');
    expect(result.filename).toBe('octroi-de-credit.svg');
    expect(result).not.toHaveProperty('view');
    expect(result).not.toHaveProperty('views');
  });
});
