/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * The reference extension: attaches a DMN element (Input Data,
 * Knowledge Source…) to a host object.
 *
 * Same convention as urban-bpmn: an
 * `<urban:reference cle="…" type="…" />` element inside
 * `extensionElements`, under the namespace
 * `https://github.com/gaelgael5/urban-bpmn/schema/1.0`. A DMN tool
 * that does not know the extension ignores it without breaking the
 * file. One reference at most per element.
 *
 * In the marshaller's JSON, `extensionElements` is a plain object
 * keyed by qualified tag name:
 * `{ "urban:reference": { "@_cle": "…", "@_type": "…" } }`.
 * Unknown elements and their attributes survive parse → build (the
 * text content of unknown elements does not, but the reference only
 * uses attributes).
 */

import type { HostObjectRef, ObjectId } from './contract/types.ts';
import { toFeelName } from './feel-name.ts';

/**
 * Identifier of the host object a reference designates: `type/CLÉ`
 * (e.g. `application/ACME`), or the key alone when the reference
 * carries no type. Same convention as urban-bpmn 0.5.0: the host may
 * have two objects with the same key and different types.
 */
export function referenceId(ref: HostObjectRef): ObjectId {
  return ref.type ? `${ ref.type }/${ ref.cle }` : ref.cle;
}

/**
 * Finds the host object a reference designates among `objects`: the
 * one of the same type and key; failing that (no type on one side, a
 * type renamed by the host…), the one of the same key — provided the
 * key designates only one of them, as in 3.0.x where the key alone
 * matched. Never a guess between two objects of the same key.
 */
export function findReferenced<T extends HostObjectRef>(
  objects: ReadonlyArray<T>, ref: HostObjectRef
): T | undefined {
  const sameKey = objects.filter((o) => o && o.cle === ref.cle);
  if (ref.type) {
    const exact = sameKey.find((o) => o.type === ref.type);
    if (exact) {
      return exact;
    }
  }
  return sameKey.length === 1 ? sameKey[0] : undefined;
}

export const URBAN_NAMESPACE =
  'https://github.com/gaelgael5/urban-bpmn/schema/1.0';

const DEFAULT_PREFIX = 'urban';
const LOCAL_NAME = 'reference';

/** The prefix bound to the urban namespace in this document. */
function urbanPrefix(definitions: any): string | null {
  for (const [ key, value ] of Object.entries(definitions)) {
    if (key.startsWith('@_xmlns:') && value === URBAN_NAMESPACE) {
      return key.slice('@_xmlns:'.length);
    }
  }
  return null;
}

/**
 * Declares the urban namespace on `definitions` if absent; returns
 * the prefix to use for reference elements.
 */
export function ensureUrbanNamespace(definitions: any): string {
  const existing = urbanPrefix(definitions);
  if (existing) {
    return existing;
  }
  definitions['@_xmlns:' + DEFAULT_PREFIX] = URBAN_NAMESPACE;
  return DEFAULT_PREFIX;
}

function referenceKey(definitions: any): string | null {
  const prefix = urbanPrefix(definitions);
  return prefix ? prefix + ':' + LOCAL_NAME : null;
}

/** The reference carried by a DRG element, if any. */
export function referenceOf(
  definitions: any, element: any
): HostObjectRef | null {
  const key = referenceKey(definitions);
  if (!key || !element.extensionElements) {
    return null;
  }
  let node = element.extensionElements[key];
  if (Array.isArray(node)) {
    node = node[0];
  }
  if (!node || node['@_cle'] === undefined) {
    return null;
  }
  return {
    cle: String(node['@_cle']),
    type: node['@_type'] !== undefined ? String(node['@_type']) : undefined
  };
}

/** Sets (or replaces) the reference on a DRG element, in place. */
export function setReferenceOn(
  definitions: any, element: any, ref: HostObjectRef
): void {
  const prefix = ensureUrbanNamespace(definitions);
  element.extensionElements = {
    ...(element.extensionElements ?? {}),
    [prefix + ':' + LOCAL_NAME]: {
      '@_cle': ref.cle,
      ...(ref.type !== undefined ? { '@_type': ref.type } : {})
    }
  };
}

/** Every reference in the model, with its carrying element. */
export function listReferences(
  definitions: any
): Array<{ element: any; ref: HostObjectRef }> {
  const out: Array<{ element: any; ref: HostObjectRef }> = [];
  for (const element of definitions.drgElement ?? []) {
    const ref = referenceOf(definitions, element);
    if (ref) {
      out.push({ element, ref });
    }
  }
  return out;
}

/**
 * Renames the elements attached to the given host objects (matched
 * by type and key, see {@link findReferenced}): the host is the
 * source of truth for names. Returns the number of elements renamed.
 */
export function refreshNames(
  definitions: any,
  objects: ReadonlyArray<{ cle: string; type?: string; nom: string }>
): number {
  let renamed = 0;
  for (const { element, ref } of listReferences(definitions)) {
    const given = findReferenced(objects, ref)?.nom;
    // le nom de l'hôte rendu valide en FEEL, comme à la pose : le nom
    // corrigé déjà en place ne compte pas comme un renommage
    const name = given === undefined ? undefined : toFeelName(given, ref.cle);
    if (name !== undefined && element['@_name'] !== name) {
      element['@_name'] = name;
      if (element.variable) {
        element.variable['@_name'] = name;
      }
      // une décision ou un BKM rattaché (depuis l'éditeur maison) : le
      // libellé de son expression suit, comme au renommage à la main
      for (const logic of [ element.expression, element.encapsulatedLogic ]) {
        if (logic && '@_label' in logic) {
          logic['@_label'] = name;
        }
      }
      renamed += 1;
    }
  }
  return renamed;
}
