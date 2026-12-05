/**
 * Rattacher après coup : la commande « Rattacher » apparaît sur une
 * Input Data ou une Knowledge Source sélectionnée quand l'hôte a
 * fourni le délégué attach ; l'hôte choisit l'objet, le composant
 * pose la référence et le nom.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../../src/index.ts';
import remise from '../../site/public/remise-accordee.dmn?raw';
import referenced from '../fixtures/referenced.dmn?raw';
import proprietes from '../fixtures/properties.dmn?raw';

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

beforeEach(async () => {
  element = document.createElement('urban-dmn');
  element.style.width = '1100px';
  element.style.height = '650px';
  document.body.appendChild(element);
});

afterEach(() => {
  element.remove();
});

async function ouvrir(xml, nodeId) {
  element.setXml(xml);
  await until(() => element.shadowRoot.querySelector(
    '.react-flow__node[data-id="#' + nodeId + '"]'));
  await wait(400);
}

function selectionner(nodeId) {
  const node = element.shadowRoot.querySelector(
    '.react-flow__node[data-id="#' + nodeId + '"]');
  const box = node.getBoundingClientRect();
  const options = {
    bubbles: true, view: window, button: 0,
    clientX: box.x + box.width / 2, clientY: box.y + box.height / 2
  };
  node.dispatchEvent(new MouseEvent('mousedown', options));
  node.dispatchEvent(new MouseEvent('mouseup', options));
  node.dispatchEvent(new MouseEvent('click', options));
}

const barre = () =>
  element.shadowRoot.querySelector('.urban-dmn-attach-bar button');

describe('rattacher après coup (délégué attach)', () => {
  it('Input Data non rattachée : la commande appelle le délégué, qui rattache', async () => {
    const attach = vi.fn(async () => ({
      cle: 'OBJ-CLIENT', type: 'document-metier', nom: 'Client'
    }));
    const onChange = vi.fn();
    await ouvrir(remise, '_montant');
    element.delegates = { attach };
    element.addEventListener('urban-dmn-change', onChange);

    selectionner('_montant');
    const bouton = await until(barre);
    expect(bouton.textContent).toContain('Montant commande');

    bouton.click();
    await until(() => onChange.mock.calls.length > 0);

    expect(attach).toHaveBeenCalledWith({
      elementId: '_montant', kind: 'inputData', reference: undefined
    });
    const xml = element.getXml();
    expect(xml).toMatch(/<urban:reference[^>]*cle="OBJ-CLIENT"/);
    expect(element.references()).toContainEqual({
      cle: 'OBJ-CLIENT', type: 'document-metier',
      elementId: '_montant', nom: 'Client'
    });
  });

  it('élément déjà rattaché : le délégué reçoit la référence, qui se remplace', async () => {
    const attach = vi.fn(async () => ({
      cle: 'OBJ-NOUVEAU', type: 'business-object', nom: 'Nouveau client'
    }));
    await ouvrir(referenced, '_ref-input');
    element.delegates = { attach };

    selectionner('_ref-input');
    (await until(barre)).click();
    await until(() => element.references().some(
      (r) => r.cle === 'OBJ-NOUVEAU'));

    expect(attach).toHaveBeenCalledWith({
      elementId: '_ref-input', kind: 'inputData',
      reference: { cle: 'OBJ-42', type: 'business-object' }
    });
    // une seule référence : l'ancienne a disparu
    const xml = element.getXml();
    expect(xml).not.toContain('OBJ-42');
    expect((xml.match(/<urban:reference/g) ?? []).length
      - (xml.match(/CONSTRAINT-7/g) ?? []).length).toBe(1);
  });

  it('délégué rendant null, ou promesse qui échoue : rien ne change', async () => {
    await ouvrir(remise, '_montant');
    const onChange = vi.fn();
    element.addEventListener('urban-dmn-change', onChange);

    element.delegates = { attach: async () => null };
    selectionner('_montant');
    (await until(barre)).click();
    await wait(500);
    expect(onChange).not.toHaveBeenCalled();

    element.delegates = {
      attach: async () => { throw new Error('annulé'); } };
    (await until(barre)).click();
    await wait(500);
    expect(onChange).not.toHaveBeenCalled();
    expect(element.references()).toEqual([]);
  });

  it('sans délégué : pas de commande ; sur une annotation ou un service : pas de commande', async () => {
    await ouvrir(proprietes, '_montant');
    selectionner('_montant');
    await wait(500);
    expect(barre()).toBeNull();

    element.delegates = { attach: async () => null };
    for (const id of [ '_note', '_service' ]) {
      selectionner(id);
      await until(() => element.selection.some((s) => s.elementId === id));
      await wait(300);
      expect(barre()).toBeNull();
    }
  });

  it('en lecture seule : pas de commande', async () => {
    await ouvrir(remise, '_montant');
    element.delegates = { attach: async () => null };
    element.readOnly = true;
    selectionner('_montant');
    await wait(500);
    expect(barre()).toBeNull();
  });

  it('rouvert, l’élément rattaché se comporte comme un élément posé', async () => {
    await ouvrir(remise, '_montant');
    element.delegates = {
      attach: async () => ({ cle: 'OBJ-X', nom: 'Objet X' }) };
    selectionner('_montant');
    (await until(barre)).click();
    await until(() => element.references().length === 1);

    element.setXml(element.getXml());
    await until(() => element.shadowRoot.textContent.includes('Objet X'));
    expect(element.references()[0].cle).toBe('OBJ-X');
    expect(element.refreshReferencedNames([
      { cle: 'OBJ-X', nom: 'Objet X renommé' } ])).toBe(1);
  });

  it('setElementReference refuse une annotation et un service de décision', async () => {
    await ouvrir(proprietes, '_remise');
    for (const id of [ '_note', '_service' ]) {
      expect(() => element.setElementReference(id, { cle: 'OBJ-Z' }))
        .toThrow(/Input Data, Knowledge Sources, Decisions and BKMs/);
    }
  });
});
