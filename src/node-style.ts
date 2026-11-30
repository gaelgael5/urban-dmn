/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Styles par nœud du DRD, portés par le fichier : le standard DMN
 * prévoit `dmndi:DMNStyle` sur la `DMNShape` (`dmndi:FillColor`,
 * `dmndi:StrokeColor`, `dmndi:FontColor`), que l'éditeur KIE rend
 * d'office (`enableCustomNodeStyles` actif par défaut). Les couleurs
 * voyagent donc dans le XML et survivent à l'aller-retour.
 *
 * Le style de trait (tirets, pointillés) n'existe PAS dans le
 * standard : il est appliqué côté composant par une feuille CSS du
 * shadow (`stroke-dasharray` ciblé par `data-id`), et ne persiste
 * pas dans le fichier.
 */

import type { UrbanDmnNodeStyle } from './contract/types.ts';

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? '_' + crypto.randomUUID()
    : '_style-' + Math.random().toString(36).slice(2);
}

/** `#rgb` ou `#rrggbb` → couleur DMNDI. */
export function hexToColor(hex: string): any {
  const value = hex.trim().replace(/^#/, '');
  const long = value.length === 3
    ? value.split('').map((c) => c + c).join('')
    : value;
  if (!/^[0-9a-fA-F]{6}$/.test(long)) {
    throw new Error('Couleur attendue en hexadécimal (#rrggbb) : ' + hex);
  }
  return {
    '@_red': parseInt(long.slice(0, 2), 16),
    '@_green': parseInt(long.slice(2, 4), 16),
    '@_blue': parseInt(long.slice(4, 6), 16)
  };
}

function colorToHex(color: any): string | undefined {
  if (!color || color['@_red'] === undefined) {
    return undefined;
  }
  const part = (n: any) =>
    Number(n ?? 0).toString(16).padStart(2, '0');
  return '#' + part(color['@_red']) + part(color['@_green'])
    + part(color['@_blue']);
}

/** La DMNShape d'un élément, dans le premier diagramme. */
export function shapeOf(definitions: any, elementId: string): any | null {
  const diagram = definitions['dmndi:DMNDI']?.['dmndi:DMNDiagram']?.[0];
  const elements = diagram?.['dmndi:DMNDiagramElement'] ?? [];
  return (Array.isArray(elements) ? elements : []).find(
    (e: any) => e.__$$element === 'dmndi:DMNShape'
      && e['@_dmnElementRef'] === elementId) ?? null;
}

/**
 * Pose (ou fusionne) le style DMNDI d'un élément, en place. Un style
 * partiel ne touche que ce qu'il nomme. Retourne false si l'élément
 * n'a pas de shape dans le diagramme.
 */
export function setDmndiStyleOn(
  definitions: any, elementId: string, style: UrbanDmnNodeStyle
): boolean {
  const shape = shapeOf(definitions, elementId);
  if (!shape) {
    return false;
  }
  // représentation du parseur : la clé est celle de la tête de
  // substitution (`di:Style`), l'élément réel est dans __$$element
  const current = shape['di:Style'] ?? {
    '__$$element': 'dmndi:DMNStyle',
    '@_id': newId()
  };
  if (style.fond !== undefined) {
    current['dmndi:FillColor'] = hexToColor(style.fond);
  }
  if (style.trait !== undefined) {
    current['dmndi:StrokeColor'] = hexToColor(style.trait);
  }
  if (style.police !== undefined) {
    current['dmndi:FontColor'] = hexToColor(style.police);
  }
  shape['di:Style'] = current;
  return true;
}

/** Le style DMNDI porté par un élément (couleurs du fichier). */
export function dmndiStyleOf(
  definitions: any, elementId: string
): Pick<UrbanDmnNodeStyle, 'fond' | 'trait' | 'police'> {
  const style = shapeOf(definitions, elementId)?.['di:Style'];
  return {
    fond: colorToHex(style?.['dmndi:FillColor']),
    trait: colorToHex(style?.['dmndi:StrokeColor']),
    police: colorToHex(style?.['dmndi:FontColor'])
  };
}

const DASHES: Record<string, string> = {
  dashed: '8 4',
  dotted: '2 3'
};

/**
 * Le texte CSS appliquant les styles de trait (hors standard DMNDI,
 * présentation seulement) aux nœuds désignés.
 */
export function strokeStylesCss(
  strokes: ReadonlyMap<string, 'dashed' | 'dotted'>
): string {
  const rules: string[] = [];
  for (const [ elementId, kind ] of strokes) {
    const selector = '.urban-dmn-container .react-flow__node[data-id="#'
      + elementId.replace(/["\\]/g, '\\$&') + '"]';
    rules.push(
      selector + ' :is(rect, path, polygon, circle) {'
      + ' stroke-dasharray: ' + DASHES[kind] + '; }');
  }
  return rules.join('\n');
}
