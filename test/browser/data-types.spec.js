/**
 * Option pour masquer l'onglet « Data types » (ticket 3b84bfef, epic
 * « Retours d'intégration Ossie ») : Ossie-studio porte déjà la
 * modélisation des données (ses datasets).
 */

import { afterEach, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import '../../src/index.ts';
import xml from '../fixtures/properties.dmn?raw';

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

afterEach(() => {
  element?.remove();
  element = undefined;
});

async function monter({ attribut = false } = {}) {
  element = document.createElement('urban-dmn');
  element.style.cssText = 'display:block;width:1100px;height:650px';
  if (attribut) {
    element.setAttribute('hide-data-types', '');
  }
  document.body.appendChild(element);
  element.setXml(xml);
  await until(() => element.shadowRoot.querySelector('.kie-dmn-editor--tabs .pf-v5-c-tabs__item'));
  // KIE complète le fichier juste après l'ouverture (extension de
  // largeurs…) et l'émet après son délai : attendre ce premier
  // urban-dmn-change, qui n'a rien à voir avec l'option testée
  await wait(1200);
}

/** Les onglets visibles, par leur libellé. */
const onglets = () => [ ...element.shadowRoot.querySelectorAll(
  '.kie-dmn-editor--tabs > .pf-v5-c-tabs__list > .pf-v5-c-tabs__item') ]
  .filter((li) => li.getBoundingClientRect().width > 0)
  .map((li) => li.textContent.replace(/\s+/g, ' ').trim().replace(/ \d+$/, ''));

const courant = () => element.shadowRoot.querySelector(
  '.kie-dmn-editor--tabs > .pf-v5-c-tabs__list > .pf-m-current')?.textContent ?? '';

describe('masquer l’onglet « Data types »', () => {
  it('test_option_par_propriete_onglet_cache_les_autres_visibles', async () => {
    await monter();
    element.hideDataTypes = true;
    expect(onglets()).toEqual([ 'Editor', 'Included models' ]);
  });

  it('test_option_par_attribut', async () => {
    await monter({ attribut: true });
    expect(element.hideDataTypes).toBe(true);
    expect(onglets()).toEqual([ 'Editor', 'Included models' ]);
    element.removeAttribute('hide-data-types');
    expect(onglets()).toEqual([ 'Editor', 'Data types', 'Included models' ]);
  });

  it('test_sans_option_rien_ne_change', async () => {
    await monter();
    expect(element.hideDataTypes).toBe(false);
    expect(onglets()).toEqual([ 'Editor', 'Data types', 'Included models' ]);
  });

  it('test_onglet_cache_non_atteignable_au_clavier', async () => {
    await monter();
    element.hideDataTypes = true;
    const bouton = element.shadowRoot.querySelector(
      '.kie-dmn-editor--tabs > .pf-v5-c-tabs__list > .pf-v5-c-tabs__item:nth-child(2) button');
    const editeur = element.shadowRoot.querySelector(
      '.kie-dmn-editor--tabs > .pf-v5-c-tabs__list > .pf-v5-c-tabs__item:nth-child(1) button');
    editeur.focus();
    await userEvent.tab();
    expect(element.shadowRoot.activeElement).not.toBe(bouton);
    bouton.focus();
    expect(element.shadowRoot.activeElement).not.toBe(bouton);
  });

  it('test_bascule_a_chaud_depuis_data_types_revient_au_schema', async () => {
    await monter();
    let changes = 0;
    element.addEventListener('urban-dmn-change', () => changes++);
    element.shadowRoot.querySelector(
      '.kie-dmn-editor--tabs > .pf-v5-c-tabs__list > .pf-v5-c-tabs__item:nth-child(2) button').click();
    await until(() => courant().startsWith('Data types'));
    element.hideDataTypes = true;
    await until(() => courant().startsWith('Editor'));
    await until(() => element.shadowRoot.querySelector('.react-flow__node'));
    await wait(700);
    expect(changes).toBe(0);
  });

  it('test_modele_intact_types_conserves_et_utilisables', async () => {
    await monter();
    const avant = element.getXml();
    element.hideDataTypes = true;
    await wait(700);
    expect(element.getXml()).toBe(avant);
    expect(avant).toContain('tMontant');
    expect(element.getPropertyChoices().typesDeDonnee.map((t) => t.id)).toContain('tMontant');
    element.setElementProperties('_montant', { typeDonnee: 'tMontant' });
    expect(element.getElementProperties('_montant').typeDonnee).toBe('tMontant');
  });
});
