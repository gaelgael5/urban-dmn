/**
 * Mode lecture seule : le même éditeur, verrouillé — on navigue, on
 * ouvre la table, on sélectionne ; rien ne se modifie, les API de
 * modification refusent, aucun urban-dmn-change n'est émis.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../../src/index.ts';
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

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// le contrat porte sur le CODE de l'erreur, jamais sur son libellé
function codeOf(action) {
  try {
    action();
  } catch (error) {
    return error.code;
  }
  return 'aucune erreur';
}

let element;
let onChange;

beforeEach(async () => {
  element = document.createElement('urban-dmn');
  element.style.width = '1100px';
  element.style.height = '650px';
  element.readOnly = true;
  document.body.appendChild(element);
  onChange = vi.fn();
  element.addEventListener('urban-dmn-change', onChange);
  element.setXml(remise);
  await until(() =>
    element.shadowRoot.querySelector(
      '.react-flow__node[data-id="_remise"]'));
  await wait(600);
});

afterEach(() => {
  element.remove();
});

const nodeOf = (id) =>
  element.shadowRoot.querySelector(
    '.react-flow__node[data-id="' + id + '"]');

describe('lecture seule', () => {
  it('le schéma s’affiche, glisser un nœud ne le déplace pas', async () => {
    const node = nodeOf('_remise');
    const before = node.style.transform || node.getAttribute('style');

    const box = node.getBoundingClientRect();
    const mouse = (type, x, y) => new MouseEvent(type, {
      bubbles: true, view: window, button: 0, clientX: x, clientY: y
    });
    const [ x, y ] = [ box.x + box.width / 2, box.y + box.height / 2 ];
    node.dispatchEvent(mouse('mousedown', x, y));
    for (let step = 1; step <= 5; step += 1) {
      window.dispatchEvent(mouse('mousemove', x + step * 12, y));
      await wait(20);
    }
    window.dispatchEvent(mouse('mouseup', x + 60, y));
    await wait(500);

    const after = node.style.transform || node.getAttribute('style');
    expect(after).toBe(before);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('la touche Suppr ne supprime rien ; le XML reste équivalent', async () => {
    const baseline = element.getXml();

    const node = nodeOf('_client');
    const box = node.getBoundingClientRect();
    const mouse = (type) => new MouseEvent(type, {
      bubbles: true, view: window, button: 0,
      clientX: box.x + 10, clientY: box.y + 10
    });
    node.dispatchEvent(mouse('mousedown'));
    node.dispatchEvent(mouse('mouseup'));
    node.dispatchEvent(mouse('click'));
    node.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Delete', bubbles: true }));
    await wait(500);

    expect(nodeOf('_client')).not.toBeNull();
    expect(element.getXml()).toBe(baseline);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('la table s’ouvre et se referme, sans édition possible', async () => {
    await element.openDecisionTable();
    await until(() =>
      element.shadowRoot.textContent.includes('Partenaire'));
    // ni cellule éditable, ni commande de table
    expect(element.shadowRoot.querySelector(
      '.urban-dmn-table [contenteditable="true"], .urban-dmn-table textarea, .urban-dmn-table input'))
      .toBeNull();

    element.closeDecisionTable();
    await until(() =>
      element.shadowRoot.querySelector('.react-flow'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('les API de modification refusent par une erreur nommée', () => {
    const baseline = element.getXml();
    expect(codeOf(() => element.addReferencedNode({ cle: 'OBJ-X' })))
      .toBe('lecture_seule');
    expect(codeOf(() => element.refreshReferencedNames([
      { cle: 'OBJ-42', nom: 'X' } ]))).toBe('lecture_seule');
    expect(codeOf(() => element.setNodeStyle('_remise', { fond: '#ffffff' })))
      .toBe('lecture_seule');
    expect(element.getXml()).toBe(baseline);
    expect(element.references()).toEqual([]);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('la bascule est réversible à chaud', async () => {
    element.readOnly = false;
    element.delegates = { resolveObjectName: () => 'Client bis' };
    const id = element.addReferencedNode({
      cle: 'OBJ-CLIENT-2', position: { x: 700, y: 430 } });
    await until(() =>
      element.shadowRoot.textContent.includes('Client bis'));
    expect(element.references().map((r) => r.elementId)).toContain(id);

    element.readOnly = true;
    expect(codeOf(() => element.addReferencedNode({ cle: 'OBJ-Y' })))
      .toBe('lecture_seule');
  });

  it('fichier invalide en lecture seule : même message qu’en édition', async () => {
    element.setXml('pas du <xml');
    await until(() =>
      element.shadowRoot.querySelector('.urban-dmn-error'));
    expect(element.lastError).toBeDefined();
  });

  it('l’attribut readonly pilote la propriété', () => {
    const autre = document.createElement('urban-dmn');
    autre.setAttribute('readonly', '');
    document.body.appendChild(autre);
    expect(autre.readOnly).toBe(true);
    autre.removeAttribute('readonly');
    expect(autre.readOnly).toBe(false);
    autre.remove();
  });
});

describe('lecture seule de l’éditeur maison', () => {
  it('test_ni_palette_ni_point_de_liaison_ni_commande_supprimer', async () => {
    const sr = element.shadowRoot;
    expect(sr.querySelector('.urban-dmn-palette')).toBeNull();
    expect(sr.querySelector('.urban-dmn-handle-source')).toBeNull();
    const node = sr.querySelector('.react-flow__node[data-id="_remise"]');
    node.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await wait(200);
    expect([ ...sr.querySelectorAll('.urban-dmn-commands button') ].map((b) => b.textContent))
      .toEqual([ 'Ouvrir la table' ]);
    // double-clic : pas de champ de renommage
    node.querySelector('svg').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await wait(100);
    expect(node.querySelector('textarea')).toBeNull();
  });

  it('test_table_verrouillee_ni_edition_ni_commandes', async () => {
    await element.openDecisionTable('_remise');
    const sr = element.shadowRoot;
    expect(sr.querySelector('.urban-dmn-table-toolbar')).toBeNull();
    const cell = sr.querySelector('.urban-dmn-cell-input');
    cell.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    cell.focus();
    cell.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await wait(100);
    expect(sr.querySelector('.urban-dmn-table textarea')).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('test_bascule_a_chaud_garde_la_vue_et_la_selection', async () => {
    const sr = element.shadowRoot;
    const node = sr.querySelector('.react-flow__node[data-id="_remise"]');
    const r = node.getBoundingClientRect();
    const opts = { bubbles: true, composed: true, view: window, button: 0,
      clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
    for (const t of [ 'mousedown', 'mouseup', 'click' ]) {
      node.dispatchEvent(new MouseEvent(t, opts));
    }
    await until(() => element.selection.length === 1);
    const vue = sr.querySelector('.react-flow__viewport').style.transform;
    element.readOnly = false;
    await until(() => sr.querySelector('.urban-dmn-palette'));
    expect(sr.querySelector('.react-flow__viewport').style.transform).toBe(vue);
    expect(element.selection.map((s) => s.elementId)).toEqual([ '_remise' ]);
    element.readOnly = true;
    await until(() => !sr.querySelector('.urban-dmn-palette'));
    expect(element.selection.map((s) => s.elementId)).toEqual([ '_remise' ]);
  });
});
