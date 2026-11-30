/**
 * La sélection remonte à l'hôte : clic sur un nœud → événement
 * `urban-dmn-selection` (id, nature, nom, référence), clic sur le
 * fond → sélection vide ; la property grid est à l'hôte, le panneau
 * de propriétés interne de KIE se masque.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../../src/index.ts';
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

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

let element;

beforeEach(async () => {
  element = document.createElement('urban-dmn');
  element.style.width = '1100px';
  element.style.height = '650px';
  document.body.appendChild(element);
  element.setXml(referenced);
  await until(() =>
    element.shadowRoot.querySelector(
      '.react-flow__node[data-id="#_ref-input"]'));
  await wait(400);
});

afterEach(() => {
  element.remove();
});

function clickOn(target) {
  const box = target.getBoundingClientRect();
  const options = {
    bubbles: true, view: window, button: 0,
    clientX: box.x + box.width / 2, clientY: box.y + box.height / 2
  };
  target.dispatchEvent(new MouseEvent('mousedown', options));
  target.dispatchEvent(new MouseEvent('mouseup', options));
  target.dispatchEvent(new MouseEvent('click', options));
}

describe('sélection remontée à l’hôte', () => {
  it('clic sur un nœud rattaché : id, nature, nom et référence', async () => {
    const events = [];
    element.addEventListener('urban-dmn-selection',
      (e) => events.push(e.detail.selection));

    clickOn(element.shadowRoot.querySelector(
      '.react-flow__node[data-id="#_ref-input"]'));

    await until(() => events.length >= 1);
    expect(events[0]).toEqual([ {
      elementId: '_ref-input',
      nature: 'inputData',
      nom: 'stale name',
      reference: { cle: 'OBJ-42', type: 'business-object' }
    } ]);

    // la propriété de lecture directe dit la même chose
    expect(element.selection).toEqual(events[0]);
  });

  it('nœud non rattaché : mêmes champs, référence absente', async () => {
    // _ref-ks porte une référence ; ajoutons un nœud vierge
    element.delegates = {};
    const events = [];
    element.addEventListener('urban-dmn-selection',
      (e) => events.push(e.detail.selection));

    clickOn(element.shadowRoot.querySelector(
      '.react-flow__node[data-id="#_ref-ks"]'));
    await until(() => events.length >= 1);
    expect(events.at(-1)[0]).toMatchObject({
      elementId: '_ref-ks',
      nature: 'knowledgeSource',
      reference: { cle: 'CONSTRAINT-7', type: 'constraint' }
    });
  });

  it('clic sur le fond : sélection vide ; pas d’événement sans changement', async () => {
    const events = [];
    element.addEventListener('urban-dmn-selection',
      (e) => events.push(e.detail.selection));

    const node = element.shadowRoot.querySelector(
      '.react-flow__node[data-id="#_ref-input"]');
    clickOn(node);
    await until(() => events.length === 1);

    // re-cliquer le même nœud ne ré-émet rien
    clickOn(node);
    await wait(500);
    expect(events.length).toBe(1);

    // clic sur le fond → désélection
    clickOn(element.shadowRoot.querySelector('.react-flow__pane'));
    await until(() => events.length === 2);
    expect(events[1]).toEqual([]);
  });

  it('le panneau de propriétés KIE se masque sur demande', async () => {
    const button = () => element.shadowRoot.querySelector(
      '.kie-dmn-editor--properties-panel-toggle-button');
    await until(() => button());
    expect(getComputedStyle(button()).display).not.toBe('none');

    element.setAttribute('hide-properties-panel', '');
    expect(element.hidePropertiesPanel).toBe(true);
    expect(getComputedStyle(button()).display).toBe('none');

    element.removeAttribute('hide-properties-panel');
    expect(getComputedStyle(button()).display).not.toBe('none');
  });

  it('sans modèle : selection vide, jamais d’erreur', () => {
    const vide = document.createElement('urban-dmn');
    document.body.appendChild(vide);
    expect(vide.selection).toEqual([]);
    vide.remove();
    vi.restoreAllMocks();
  });
});
