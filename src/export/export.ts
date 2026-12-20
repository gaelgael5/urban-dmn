/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * The export of the standard (globals b86658f8): request
 * validation, then production from the MODEL only — shared by the
 * element (`exportDiagram`) and the pure function (`exportDmn`,
 * recommended by §2.5 of the standard).
 */

import { getMarshaller } from '@kie-tools/dmn-marshaller';
import { normalize } from '@kie-tools/dmn-marshaller/dist/normalization/normalize';

import { name as packageName, version as packageVersion }
  from '../../package.json';
import capabilitiesSource from './capabilities.json';
import { renderDrdSvg } from './drd-svg.ts';
import { decisionTables, renderNoTableSvg, renderTableSvg } from './table-svg.ts';
import {
  ExportError,
  type ExportCapabilities,
  type ExportFormat,
  type ExportRequest,
  type ExportResult
} from './types.ts';

/**
 * Static (standard §1.1): independent of the loaded document and of
 * the screen. The same object, written by
 * scripts/export-capabilities.mjs, is published as
 * `static/export-capabilities.json` in the Python package.
 */
export function exportCapabilities(): ExportCapabilities {
  return structuredClone({
    standard: '1',
    component: { name: packageName, version: packageVersion },
    formats: capabilitiesSource.formats as ExportFormat[]
  });
}

/**
 * A color for the `background` option. Validated because it is
 * written into the SVG markup: an unchecked string could break out
 * of the attribute.
 */
const COLOR = /^(transparent|#[0-9a-f]{3,8}|[a-z]{3,20}|rgba?\(\s*[\d.]+%?\s*,\s*[\d.]+%?\s*,\s*[\d.]+%?\s*(,\s*[\d.]+\s*)?\))$/i;

/** Genre of the decision table picture (ticket 884646c9). */
export const TABLE_GENRE = 'decision-table';

interface Resolved {
  format: ExportFormat;
  genre: string;
  version: string;
  options: Record<string, boolean | number | string>;
}

/**
 * Unknown values are REFUSED, never replaced by the default
 * (standard §1.3): a host asking for something not announced must
 * learn it, not receive something else.
 */
export function resolveRequest(request: ExportRequest): Resolved {
  const formats = exportCapabilities().formats;
  const format = formats.find((f) => f.id === request?.format);
  if (!format) {
    throw new ExportError('EXPORT_FORMAT_UNKNOWN',
      `Unknown export format: ${ String(request?.format) }.`,
      { requested: String(request?.format), accepted: formats.map((f) => f.id) });
  }
  const genre = request.genre ?? format.genres[0].id;
  if (!format.genres.some((g) => g.id === genre)) {
    throw new ExportError('EXPORT_GENRE_UNKNOWN',
      `Unknown genre for ${ format.id }: ${ genre }.`,
      { requested: genre, accepted: format.genres.map((g) => g.id) });
  }
  const version = request.version ?? format.versions[0].id;
  if (!format.versions.some((v) => v.id === version)) {
    throw new ExportError('EXPORT_VERSION_UNKNOWN',
      `Unknown version for ${ format.id }: ${ version }.`,
      { requested: version, accepted: format.versions.map((v) => v.id) });
  }
  const options: Record<string, boolean | number | string> = {};
  for (const spec of format.options) {
    options[spec.id] = spec.default;
  }
  for (const [ id, value ] of Object.entries(request.options ?? {})) {
    const spec = format.options.find((o) => o.id === id);
    const invalid = (why: string) => new ExportError('EXPORT_OPTION_INVALID',
      `Invalid option ${ id } for ${ format.id }: ${ why }.`,
      { requested: id, accepted: format.options.map((o) => o.id) });
    if (!spec) {
      throw invalid('unknown option');
    }
    if (spec.type === 'number') {
      if (typeof value !== 'number' || !Number.isFinite(value)
        || (spec.min !== undefined && value < spec.min)
        || (spec.max !== undefined && value > spec.max)) {
        throw invalid(`a number between ${ spec.min } and ${ spec.max } is expected`);
      }
    } else if (id === 'background') {
      if (typeof value !== 'string' || !COLOR.test(value)) {
        throw invalid('a color (#rrggbb, rgb(), name or transparent) is expected');
      }
    } else if (typeof value !== 'string') {
      throw invalid('a string is expected');
    }
    options[id] = value;
  }
  // la table à dessiner n'a de sens que pour le genre table : la
  // donner pour le DRD est une erreur de l'hôte, pas une option ignorée
  if (genre !== TABLE_GENRE && options.decision) {
    throw new ExportError('EXPORT_OPTION_INVALID',
      `Invalid option decision for ${ format.id }: it only applies to the `
      + `${ TABLE_GENRE } genre.`,
      { requested: 'decision', accepted: format.options.map((o) => o.id) });
  }
  return { format, genre, version, options };
}

/** `[a-z0-9-]` base from the model name (standard §1.2). */
export function slug(name: string): string {
  const base = name.normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return base || 'diagram';
}

/**
 * Chromium refuses canvases beyond ~16384 px per side; a bigger PNG
 * is rejected with a message rather than silently truncated
 * (standard §5 bis).
 */
const MAX_CANVAS_SIDE = 16384;

async function rasterize(svg: string, width: number, height: number):
Promise<Uint8Array> {
  // un <img> non attaché + un canvas hors page : rien ne dépend de
  // l'affichage, ni d'une capture d'écran (standard §5 bis)
  const image = new Image();
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await image.decode();
  let blob: Blob;
  if (typeof OffscreenCanvas !== 'undefined') {
    const canvas = new OffscreenCanvas(width, height);
    canvas.getContext('2d')!.drawImage(image, 0, 0, width, height);
    blob = await canvas.convertToBlob({ type: 'image/png' });
  } else {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d')!.drawImage(image, 0, 0, width, height);
    blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('canvas.toBlob gave nothing'))),
      'image/png'));
  }
  return new Uint8Array(await blob.arrayBuffer());
}

export interface ExportSource {
  /** Normalized model (marshaller representation). */
  model: any;
  /** Serializes the model to DMN XML (latest version). */
  build(): string;
  strokeStyles?: ReadonlyMap<string, 'dashed' | 'dotted'>;
}

const EMPTY_WARNING = { code: 'EXPORT_EMPTY',
  message: 'The model is empty: nothing to export.' };

/** Produces the export. The source is only read, never modified. */
export async function produceExport(source: ExportSource,
  request: ExportRequest): Promise<ExportResult> {
  const { format, genre, version, options } = resolveRequest(request);
  const definitions = source.model.definitions;
  const base = slug(String(definitions['@_name'] ?? ''));
  const result = (content: string | Uint8Array,
    counts: ExportResult['counts'], warnings: ExportResult['warnings']):
  ExportResult => ({
    format: format.id,
    genre,
    version,
    mediaType: format.mediaType,
    filename: base + '.' + format.extension,
    content,
    counts,
    warnings
  });

  try {
    if (format.id === 'dmn') {
      const elements = Array.isArray(definitions.drgElement)
        ? definitions.drgElement : [];
      const artifacts = Array.isArray(definitions.artifact)
        ? definitions.artifact : [];
      const relations = elements.reduce((total: number, e: any) => total
        + [ 'informationRequirement', 'knowledgeRequirement', 'authorityRequirement' ]
          .reduce((n, k) => n + (Array.isArray(e[k]) ? e[k].length : 0), 0), 0)
        + artifacts.filter((a: any) => a.__$$element === 'association').length;
      const notes = artifacts.filter((a: any) => a.__$$element !== 'association')
        .length;
      const empty = elements.length === 0 && artifacts.length === 0;
      return result(source.build(),
        { exported: { element: elements.length, relation: relations,
          annotation: notes }, skipped: {} },
        empty ? [ EMPTY_WARNING ] : []);
    }

    const drawingOptions = {
      margin: Number(options.margin),
      background: String(options.background),
      strokeStyles: source.strokeStyles
    };
    let suffix = '';
    let views: Pick<ExportResult, 'view' | 'views'> = {};
    let draw: (rasterScale?: number) => {
      svg: string; width: number; height: number; empty: boolean;
      counts: ExportResult['counts']; warnings: ExportResult['warnings'];
    };
    if (genre === TABLE_GENRE) {
      // la table désignée par l'id DMN de sa décision : stable d'une
      // version du fichier à l'autre (un renommage ne change pas l'id)
      const tables = decisionTables(definitions);
      const wanted = String(options.decision ?? '');
      const entry = wanted === '' ? tables[0]
        : tables.find((t) => t.id === wanted);
      if (wanted !== '' && !entry) {
        throw new ExportError('EXPORT_VIEW_UNKNOWN',
          `No decision table for decision « ${ wanted } » in the model.`,
          { requested: wanted, accepted: tables.map((t) => t.id) });
      }
      views = { views: tables.map((t) => ({ id: t.id, label: t.label })) };
      if (entry) {
        suffix = '-' + slug(entry.label);
        views.view = { id: entry.id, label: entry.label };
        draw = (scale = 1) => renderTableSvg(entry, drawingOptions, scale);
      } else {
        draw = (scale = 1) => renderNoTableSvg(drawingOptions, scale);
      }
    } else {
      draw = (scale = 1) => renderDrdSvg(definitions, drawingOptions, scale);
    }
    const named = (r: ExportResult): ExportResult => ({ ...r,
      filename: base + suffix + '.' + format.extension, ...views });

    if (format.id === 'svg') {
      const drawing = draw();
      return named(result(drawing.svg, drawing.counts,
        drawing.empty ? [ EMPTY_WARNING, ...drawing.warnings ] : drawing.warnings));
    }

    // png : la rastérisation du MÊME SVG (standard §5 bis)
    const scale = Number(options.scale);
    const probe = draw();
    const width = Math.round(probe.width * scale);
    const height = Math.round(probe.height * scale);
    if (width > MAX_CANVAS_SIDE || height > MAX_CANVAS_SIDE) {
      throw new ExportError('EXPORT_FAILED',
        `The PNG would be ${ width } × ${ height } px, beyond what the browser `
        + `can rasterize (${ MAX_CANVAS_SIDE } px per side): lower the scale.`);
    }
    const drawing = draw(scale);
    const png = await rasterize(drawing.svg, width, height);
    return named(result(png, drawing.counts,
      drawing.empty ? [ EMPTY_WARNING, ...drawing.warnings ] : drawing.warnings));
  } catch (error) {
    if (error instanceof ExportError) {
      throw error;
    }
    throw new ExportError('EXPORT_FAILED',
      'The export failed: ' + (error instanceof Error ? error.message : String(error)),
      undefined, { cause: error });
  }
}

/**
 * Pure export, without an element (standard §2.5): from DMN XML
 * (any version 1.0 → 1.6, upgraded in memory like `setXml`).
 */
export async function exportDmn(xml: string, request: ExportRequest):
Promise<ExportResult> {
  // la requête d'abord : une requête invalide se dit comme telle,
  // même sans document
  resolveRequest(request);
  if (!xml || xml.trim() === '') {
    throw new ExportError('EXPORT_NO_DOCUMENT', 'No DMN document given.');
  }
  let marshaller;
  let model;
  try {
    marshaller = getMarshaller(xml, { upgradeTo: 'latest' });
    model = normalize(marshaller.parser.parse());
  } catch (error) {
    throw new ExportError('EXPORT_FAILED',
      'The DMN document could not be read: '
      + (error instanceof Error ? error.message : String(error)),
      undefined, { cause: error });
  }
  const m = marshaller;
  return produceExport({ model, build: () => m.builder.build(model) }, request);
}
