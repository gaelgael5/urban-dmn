/**
 * Page servie hors contexte sécurisé (http:// sur une IP, cas de la
 * démo sur machine de test) : le navigateur n'y expose pas
 * crypto.randomUUID. Les tests tournent sur localhost, contexte
 * sécurisé, et n'auraient jamais vu le défaut sans le simuler.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import '../../src/index.ts';
import { addNode } from '../../src/drd/mutations.ts';
import { applyTableEdit, createTable } from '../../src/table/table.ts';
import fixture from '../fixtures/properties.dmn?raw';

let element;

beforeEach(() => {
  // masque la méthode du prototype comme le fait un contexte non sécurisé
  Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
  element = document.createElement('urban-dmn');
  element.style.width = '1000px';
  element.style.height = '600px';
  document.body.appendChild(element);
});

afterEach(() => {
  element.remove();
  delete crypto.randomUUID;
});

describe('contexte non sécurisé (crypto.randomUUID absent)', () => {
  it('test_creation_d_elements_sans_randomUUID_ids_valides_et_distincts', () => {
    expect(typeof crypto.randomUUID).toBe('undefined');
    element.setXml(fixture);
    // clic sur un objet de la boîte à outils de l'hôte
    const a = element.addReferencedNode({ kind: 'decision', cle: 'R-1', nom: 'Une' });
    const b = element.addReferencedNode({ kind: 'inputData', cle: 'O-1', nom: 'Deux' });
    expect(a).toMatch(/^_[0-9A-F-]{36}$/);
    expect(b).toMatch(/^_[0-9A-F-]{36}$/);
    expect(a).not.toBe(b);
    // style d'hôte (fabrique ses propres ids DMNDI)
    element.setNodeStyle(a, { fond: '#ffeeaa' });
    expect(element.getXml()).toContain('R-1');
  });

  it('test_palette_et_table_sans_randomUUID_ne_levent_pas', () => {
    const definitions = { drgElement: [] };
    const id = addNode(definitions, 'decision', { x: 0, y: 0, width: 160, height: 80 });
    expect(id).toMatch(/^_[0-9A-F-]{36}$/);
    createTable(definitions, id);
    applyTableEdit(definitions, id, { op: 'addRule', at: 0 });
  });

  it('test_fichier_vide_sans_randomUUID_espace_de_noms_unique', () => {
    const one = element.constructor.emptyXml();
    const two = element.constructor.emptyXml();
    expect(one).not.toBe(two);
    // les ids portent un UUID, pas le texte d'une fonction ni « undefined »
    expect(one).toMatch(/ id="_[0-9a-f-]{36}" /);
    expect(one).toMatch(/DMNDiagram id="_[0-9a-f-]{36}-drd"/);
  });
});
