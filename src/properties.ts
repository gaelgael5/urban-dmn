/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * The property API for the host (ticket « API de propriétés pour
 * l'hôte », epic « Retours d'intégration Ossie ») : read and write the
 * properties of a diagram element and of the model, so that the host
 * (Ossie-studio) can replace the editor's properties panel by its own
 * property grid.
 *
 * Pure functions on the marshaller's `definitions`. The element calls
 * `diff…` on its current model (validation, and « does anything
 * change? »), then `apply…` on a clone inside its mutation — so a
 * refused write never touches the model.
 */

import { renameDrgElement } from '@kie-tools/dmn-editor/dist/mutations/renameNode';

import type {
  ElementProperties,
  ElementPropertiesPatch,
  ElementPropertyName,
  ModelProperties,
  ModelPropertiesPatch,
  PropertyChoices
} from './contract/types.ts';
import { referenceOf } from './references.ts';

export type PropertyErrorCode =
  'element_inconnu' | 'propriete_inconnue' | 'valeur_invalide';

export class PropertyError extends Error {
  constructor(readonly code: PropertyErrorCode, message: string) {
    super(message);
  }
}

/**
 * FEEL built-in types (DMN 1.6, the list KIE's type selector offers).
 * Written here rather than deep-imported from KIE: it is the norm's
 * list, not KIE's, and does not move with KIE versions.
 */
const FEEL_TYPES = [
  'Any', 'boolean', 'context', 'date', 'date and time',
  'days and time duration', 'number', 'string', 'time',
  'years and months duration'
];

/** The URIs a host writes (DMN 1.6, the version the model is saved in). */
const LANGUAGES = [
  { libelle: 'FEEL', uri: 'https://www.omg.org/spec/DMN/20240513/FEEL/' },
  { libelle: 'B-FEEL', uri: 'https://www.omg.org/spec/DMN/20240513/B-FEEL/' }
];

/**
 * Readable label of an expression language URI. Any DMN version's
 * FEEL / B-FEEL URI reads as « FEEL » / « B-FEEL » (a file from an
 * older tool keeps its URI, but reads lisibly); an unknown URI reads
 * as itself — never silently as FEEL.
 */
export function languageLabel(uri: string | undefined): string {
  if (!uri) {
    return 'FEEL';
  }
  if (/\/spec\/DMN\/\d{8}\/B-FEEL\/?$/i.test(uri)) {
    return 'B-FEEL';
  }
  if (/\/spec\/DMN\/\d{8}\/FEEL\/?$/i.test(uri)) {
    return 'FEEL';
  }
  return uri;
}

/** The properties of each nature, in display order. */
const FIELDS: Record<string, ElementPropertyName[]> = {
  inputData: [ 'nom', 'description', 'typeDonnee' ],
  decision: [ 'nom', 'description', 'typeDonnee', 'question', 'reponsesAdmises' ],
  businessKnowledgeModel: [ 'nom', 'description', 'typeDonnee' ],
  knowledgeSource: [ 'nom', 'description', 'typeSource', 'emplacement' ],
  decisionService: [ 'nom', 'description', 'typeDonnee' ],
  textAnnotation: [ 'description', 'texte' ],
  group: [ 'nom', 'description' ]
};

interface Located {
  pool: 'drgElement' | 'artifact';
  index: number;
  element: any;
}

function locate(definitions: any, elementId: string): Located {
  for (const pool of [ 'drgElement', 'artifact' ] as const) {
    const index = (definitions[pool] ?? []).findIndex(
      (e: any) => e['@_id'] === elementId);
    if (index >= 0 && FIELDS[definitions[pool][index].__$$element]) {
      return { pool, index, element: definitions[pool][index] };
    }
  }
  throw new PropertyError('element_inconnu',
    'No diagram element with id ' + elementId + '.');
}

const text = (node: any): string => String(node?.__$$text ?? '');

function readField(element: any, field: ElementPropertyName): string {
  switch (field) {
  case 'nom': return String(element['@_name'] ?? '');
  case 'description': return text(element.description);
  case 'typeDonnee': return String(element.variable?.['@_typeRef'] ?? '');
  case 'question': return text(element.question);
  case 'reponsesAdmises': return text(element.allowedAnswers);
  case 'typeSource': return text(element.type);
  case 'emplacement': return String(element['@_locationURI'] ?? '');
  case 'texte': return text(element.text);
  }
}

export function readElement(definitions: any, elementId: string): ElementProperties {
  const { element } = locate(definitions, elementId);
  const champs = FIELDS[element.__$$element];
  const out: ElementProperties = {
    elementId,
    nature: String(element.__$$element),
    champs: [ ...champs ]
  };
  for (const field of champs) {
    out[field] = readField(element, field);
  }
  const reference = referenceOf(definitions, element);
  if (reference) {
    out.reference = reference;
  }
  return out;
}

export function choices(definitions: any): PropertyChoices {
  const own = (definitions.itemDefinition ?? [])
    .map((d: any) => String(d['@_name'] ?? ''))
    .filter((name: string) => name !== '');
  return {
    typesDeDonnee: [
      ...FEEL_TYPES.map((id) => ({ id, libelle: id, origine: 'feel' as const })),
      ...own.map((id: string) => ({ id, libelle: id, origine: 'modele' as const }))
    ],
    langagesExpression: LANGUAGES.map((l) => ({ ...l }))
  };
}

const invalid = (message: string) => new PropertyError('valeur_invalide', message);

/**
 * Validates `patch` against the element and returns the changes that
 * actually differ from the current values ([] when nothing changes).
 * Throws without side effect on the first refused property.
 */
export function diffElement(definitions: any, elementId: string,
  patch: ElementPropertiesPatch): Array<[ElementPropertyName, string]> {
  const { element } = locate(definitions, elementId);
  const champs = FIELDS[element.__$$element];
  const changes: Array<[ElementPropertyName, string]> = [];
  for (const [ field, raw ] of Object.entries(patch ?? {})) {
    if (!champs.includes(field as ElementPropertyName)) {
      throw new PropertyError('propriete_inconnue',
        `${ element.__$$element } has no property « ${ field } » `
        + `(it has: ${ champs.join(', ') }).`);
    }
    if (typeof raw !== 'string') {
      throw invalid(`« ${ field } » must be a string.`);
    }
    let value = raw;
    if (field === 'nom') {
      value = raw.trim();
      if (value === '') {
        throw invalid('The name cannot be empty.');
      }
    }
    if (field === 'typeDonnee' && value !== ''
      && !choices(definitions).typesDeDonnee.some((t) => t.id === value)) {
      throw invalid(`Unknown data type « ${ value } ».`);
    }
    if (readField(element, field as ElementPropertyName) !== value) {
      changes.push([ field as ElementPropertyName, value ]);
    }
  }
  return changes;
}

/** `{ __$$text }` child, removed when empty (no empty element in the file). */
function setText(target: any, key: string, value: string): void {
  if (value === '') {
    delete target[key];
  } else {
    target[key] = { __$$text: value };
  }
}

function newId(): string {
  return '_' + crypto.randomUUID().toUpperCase();
}

/** Applies changes computed by `diffElement` (on a clone of the model). */
export function applyElement(definitions: any, elementId: string,
  changes: Array<[ElementPropertyName, string]>): void {
  const { pool, index, element } = locate(definitions, elementId);
  for (const [ field, value ] of changes) {
    switch (field) {
    case 'nom':
      if (pool === 'drgElement') {
        // la mutation du renommage À LA MAIN de KIE : variable,
        // libellé de l'expression, et les expressions FEEL qui citent
        // l'élément — sinon un renommage par l'hôte les casserait
        renameDrgElement({
          definitions,
          newName: value,
          index,
          externalDmnModelsByNamespaceMap: new Map(),
          shouldRenameReferencedExpressions: true
        });
      } else {
        element['@_name'] = value;
      }
      break;
    case 'description': setText(element, 'description', value); break;
    case 'typeDonnee':
      element.variable ??= { '@_id': newId(), '@_name': element['@_name'] };
      if (value === '') {
        delete element.variable['@_typeRef'];
      } else {
        element.variable['@_typeRef'] = value;
      }
      break;
    case 'question': setText(element, 'question', value); break;
    case 'reponsesAdmises': setText(element, 'allowedAnswers', value); break;
    case 'typeSource': setText(element, 'type', value); break;
    case 'emplacement':
      if (value === '') {
        delete element['@_locationURI'];
      } else {
        element['@_locationURI'] = value;
      }
      break;
    case 'texte': setText(element, 'text', value); break;
    }
  }
}

export function readModel(definitions: any): ModelProperties {
  const uri = definitions['@_expressionLanguage'] || undefined;
  return {
    nom: String(definitions['@_name'] ?? ''),
    description: text(definitions.description),
    ...(uri ? { langageExpression: String(uri) } : {}),
    langageExpressionLibelle: languageLabel(uri),
    espaceDeNoms: String(definitions['@_namespace'] ?? '')
  };
}

const MODEL_FIELDS = [ 'nom', 'description', 'langageExpression', 'espaceDeNoms' ];

export function diffModel(definitions: any, patch: ModelPropertiesPatch):
Array<[keyof ModelPropertiesPatch, string]> {
  const current = readModel(definitions);
  const changes: Array<[keyof ModelPropertiesPatch, string]> = [];
  for (const [ field, raw ] of Object.entries(patch ?? {})) {
    if (!MODEL_FIELDS.includes(field)) {
      throw new PropertyError('propriete_inconnue',
        `The model has no property « ${ field } » (it has: ${ MODEL_FIELDS.join(', ') }).`);
    }
    if (typeof raw !== 'string') {
      throw invalid(`« ${ field } » must be a string.`);
    }
    let value = raw;
    if (field === 'nom' || field === 'espaceDeNoms') {
      value = raw.trim();
      if (value === '') {
        throw invalid(`« ${ field } » cannot be empty.`);
      }
    }
    if (field === 'langageExpression' && value !== '') {
      // le fichier ne porte qu'une URI (norme DMN) : un libellé
      // « FEEL » écrit tel quel rendrait le fichier non conforme
      try {
        new URL(value);
      } catch {
        throw invalid(`The expression language must be a URI, not « ${ value } » `
          + '(see getPropertyChoices().langagesExpression).');
      }
    }
    const before = field === 'langageExpression'
      ? current.langageExpression ?? ''
      : String(current[field as keyof ModelProperties] ?? '');
    if (before !== value) {
      changes.push([ field as keyof ModelPropertiesPatch, value ]);
    }
  }
  return changes;
}

export function applyModel(definitions: any,
  changes: Array<[keyof ModelPropertiesPatch, string]>): void {
  for (const [ field, value ] of changes) {
    switch (field) {
    case 'nom': definitions['@_name'] = value; break;
    case 'description': setText(definitions, 'description', value); break;
    case 'langageExpression':
      if (value === '') {
        delete definitions['@_expressionLanguage'];
      } else {
        definitions['@_expressionLanguage'] = value;
      }
      break;
    case 'espaceDeNoms': definitions['@_namespace'] = value; break;
    }
  }
}
