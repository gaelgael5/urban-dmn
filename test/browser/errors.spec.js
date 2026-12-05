/**
 * Erreurs typées : chaque situation d'erreur émet `urban-dmn-error`
 * avec un code stable, et les méthodes lèvent une `UrbanDmnError`
 * portant le même code. L'hôte distingue les cas sans jamais lire
 * le message.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  ERROR_EVENT, UrbanDmnElement, UrbanDmnError
} from '../../src/index.ts';
import proprietes from '../fixtures/properties.dmn?raw';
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

let element;
let events;

beforeEach(() => {
  element = document.createElement('urban-dmn');
  element.style.width = '1000px';
  element.style.height = '600px';
  document.body.appendChild(element);
  events = [];
  element.addEventListener(ERROR_EVENT, (event) => events.push(event.detail));
});

afterEach(() => {
  element.remove();
});

/** Lance l'action, rend l'erreur levée (ou échoue s'il n'y en a pas). */
function errorOf(action) {
  try {
    action();
  } catch (error) {
    return error;
  }
  throw new Error('aucune erreur levée');
}

async function rejectionOf(promise) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('aucun rejet');
}

async function openRemise() {
  element.setXml(remise);
  await until(() =>
    element.shadowRoot.querySelector('.react-flow__node[data-id="#_remise"]'));
}

describe('erreurs typées', () => {
  it('le nom de l’événement est figé', () => {
    expect(ERROR_EVENT).toBe('urban-dmn-error');
  });

  it('setXml d’un document vide : document_vide, sans lever', () => {
    expect(() => element.setXml('   ')).not.toThrow();
    expect(events).toEqual([ expect.objectContaining({
      code: 'document_vide', operation: 'setXml' }) ]);
    expect(element.lastErrorCode).toBe('document_vide');
    expect(element.lastError).toBeTruthy();
  });

  it('setXml d’un XML illisible : xml_invalide, message affiché', async () => {
    element.setXml('pas du <xml');
    expect(events.map((e) => e.code)).toEqual([ 'xml_invalide' ]);
    expect(element.lastErrorCode).toBe('xml_invalide');
    await until(() => element.shadowRoot.querySelector('.urban-dmn-error'));
  });

  it('un setXml réussi efface le code d’erreur précédent', async () => {
    element.setXml('');
    await openRemise();
    expect(element.lastErrorCode).toBeUndefined();
    expect(events).toHaveLength(1);
  });

  it('sans modèle ouvert : aucun_modele, levée ET événement', async () => {
    const error = errorOf(() => element.getXml());
    expect(error).toBeInstanceOf(UrbanDmnError);
    expect(error.code).toBe('aucun_modele');
    expect(error.operation).toBe('getXml');

    expect(errorOf(() => element.getSummary()).code).toBe('aucun_modele');
    expect(errorOf(() => element.references()).code).toBe('aucun_modele');
    expect(errorOf(() => element.getNodeStyle('_x')).code)
      .toBe('aucun_modele');
    expect((await rejectionOf(element.openDecisionTable())).code)
      .toBe('aucun_modele');
    expect((await rejectionOf(element.getDiagramSvg())).code)
      .toBe('aucun_modele');

    expect(events.map((e) => e.operation)).toEqual([
      'getXml', 'getSummary', 'references', 'getNodeStyle',
      'openDecisionTable', 'getDiagramSvg'
    ]);
    expect(events.every((e) => e.code === 'aucun_modele')).toBe(true);
  });

  it('l’événement part même quand l’appelant avale l’erreur', () => {
    try {
      element.getXml();
    } catch {
      // l'hôte ignore l'exception : ses toasts viennent de l'événement
    }
    expect(events).toHaveLength(1);
  });

  it('lecture seule : lecture_seule, et le modèle reste intact', async () => {
    await openRemise();
    element.readOnly = true;
    const before = element.getXml();
    expect(errorOf(() => element.addReferencedNode({ cle: 'OBJ-1' })).code)
      .toBe('lecture_seule');
    expect(errorOf(() =>
      element.setElementReference('_client', { cle: 'OBJ-1' })).code)
      .toBe('lecture_seule');
    expect(events.map((e) => [ e.code, e.operation ])).toEqual([
      [ 'lecture_seule', 'addReferencedNode' ],
      [ 'lecture_seule', 'setElementReference' ]
    ]);
    expect(element.getXml()).toBe(before);
  });

  it('rattacher un id inconnu : element_inconnu', async () => {
    await openRemise();
    expect(errorOf(() =>
      element.setElementReference('_nexiste-pas', { cle: 'OBJ-1' })).code)
      .toBe('element_inconnu');
  });

  it('rattacher une annotation : element_non_rattachable', async () => {
    element.setXml(proprietes);
    expect(errorOf(() =>
      element.setElementReference('_note', { cle: 'OBJ-1' })).code)
      .toBe('element_non_rattachable');
  });

  it('styler : id inconnu ≠ élément sans forme', async () => {
    await openRemise();
    expect(errorOf(() =>
      element.setNodeStyle('_nexiste-pas', { fond: '#ffffff' })).code)
      .toBe('element_inconnu');

    // un élément du modèle retiré du diagramme : connu, mais sans shape
    const xml = element.getXml().replace(
      /<dmndi:DMNShape[^>]*dmnElementRef="_client"[\s\S]*?<\/dmndi:DMNShape>/,
      '');
    element.setXml(xml);
    expect(element.lastErrorCode).toBeUndefined();
    expect(errorOf(() => element.getNodeStyle('_client')).code)
      .toBe('element_sans_forme');
  });

  it('ouvrir la table d’un modèle sans décision : aucune_decision', async () => {
    element.setXml(UrbanDmnElement.emptyXml());
    expect((await rejectionOf(element.openDecisionTable())).code)
      .toBe('aucune_decision');
    expect(events.map((e) => e.code)).toEqual([ 'aucune_decision' ]);
  });
});
