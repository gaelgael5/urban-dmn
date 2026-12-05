/**
 * Prévenir l'hôte quand la vue change (schéma ↔ table) : un
 * événement par changement réel, quelle que soit l'origine —
 * méthode appelée par l'hôte ou geste dans l'éditeur.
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

let element;
let vues;
let onChange;

beforeEach(async () => {
  element = document.createElement('urban-dmn');
  element.style.width = '1100px';
  element.style.height = '650px';
  document.body.appendChild(element);
  vues = [];
  element.addEventListener('urban-dmn-view',
    (event) => vues.push(event.detail));
  onChange = vi.fn();
  element.setXml(remise);
  await until(() =>
    element.shadowRoot.textContent.includes('Remise accordée'));
  element.addEventListener('urban-dmn-change', onChange);
});

afterEach(() => {
  element.remove();
});

describe('événement de changement de vue', () => {
  it('méthodes de l’hôte : un événement par changement réel', async () => {
    const id = await element.openDecisionTable();
    await until(() => vues.length === 1);
    expect(vues[0]).toEqual({ vue: 'table', decisionId: id });
    expect(element.openedDecisionId).toBe(id);

    // rouvrir la même table : pas de changement, pas d'événement
    await element.openDecisionTable(id);
    await wait(400);
    expect(vues.length).toBe(1);

    element.closeDecisionTable();
    await until(() => vues.length === 2);
    expect(vues[1]).toEqual({ vue: 'schema' });
    expect(element.openedDecisionId).toBeUndefined();

    // refermer alors que le schéma est affiché : rien
    element.closeDecisionTable();
    await wait(400);
    expect(vues.length).toBe(2);
  });

  // la table maison et son retour au schéma arrivent avec le ticket
  // 90b9d233 (epic 3cc68e1a) : test à réactiver et à adapter avec elle
  it.skip('geste dans l’éditeur : « Back to Diagram » émet le schéma', async () => {
    await element.openDecisionTable();
    await until(() => vues.length === 1);

    // le geste de l'utilisateur, pas la méthode de l'hôte
    const back = await until(() => element.shadowRoot.querySelector(
      '.kie-dmn-editor--boxed-expression-back'));
    back.click();

    await until(() => vues.length === 2);
    expect(vues[1]).toEqual({ vue: 'schema' });
    expect(element.openedDecisionId).toBeUndefined();
  });

  it('un changement de vue n’émet jamais urban-dmn-change', async () => {
    await element.openDecisionTable();
    await until(() => vues.length === 1);
    element.closeDecisionTable();
    await until(() => vues.length === 2);
    await wait(600);
    expect(onChange).not.toHaveBeenCalled();
  });
});
