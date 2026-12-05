/**
 * Langage d'expression dans le panneau de propriétés de KIE (bug
 * « Langage d'expression : la modification n'est pas enregistrée »,
 * epic « Retours d'intégration Ossie »).
 *
 * Cause : le menu PatternFly se fermait sur le clic de l'option, pris
 * pour un clic extérieur (Shadow DOM) — le choix était perdu. Les
 * clics passent par `userEvent` : de vrais clics, comme à la main.
 */

import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';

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

const FEEL = 'https://www.omg.org/spec/DMN/20240513/FEEL/';
const BFEEL = 'https://www.omg.org/spec/DMN/20240513/B-FEEL/';
const AUTRE = 'https://langages.example/mon-langage/2.0';

let element;
let changes;

afterEach(() => {
  element?.remove();
  element = undefined;
});

async function monter(xml) {
  await page.viewport(1300, 900);
  element = document.createElement('urban-dmn');
  element.style.cssText = 'display:block;width:1250px;height:850px';
  document.body.appendChild(element);
  element.setXml(xml);
  await until(() => element.shadowRoot.querySelector(
    '.kie-dmn-editor--properties-panel-toggle-button'));
  await wait(1200);
  changes = 0;
  element.addEventListener('urban-dmn-change', () => changes++);
  if (!element.shadowRoot.querySelector('[aria-label="Expression language"]')) {
    await userEvent.click(element.shadowRoot.querySelector(
      '.kie-dmn-editor--properties-panel-toggle-button'));
  }
  await until(() => element.shadowRoot.querySelector(
    '.pf-v5-c-select [aria-label="Expression language"], .pf-v5-c-select__toggle'));
}

const langage = () =>
  (element.getXml().match(/expressionLanguage="([^"]*)"/) ?? [])[1];

const champ = () => element.shadowRoot.querySelector('.pf-v5-c-select input');

/** Ouvre le menu et clique l'option `uri`, à la souris. */
async function choisir(uri) {
  await userEvent.click(element.shadowRoot.querySelector('.pf-v5-c-select__toggle-button')
    ?? element.shadowRoot.querySelector('.pf-v5-c-select__toggle'));
  const option = await until(() => [ ...element.shadowRoot.querySelectorAll(
    '.pf-v5-c-select__menu-item') ].find((o) => o.textContent.trim() === uri));
  await userEvent.click(option);
  // le modèle remonte de KIE après son délai (debounce)
  await wait(900);
}

describe('langage d’expression', () => {
  it('test_choisir_bfeel_enregistre_l_uri_et_emet_un_change', async () => {
    await monter(remise);
    expect(langage()).toBeUndefined();
    await choisir(BFEEL);
    expect(langage()).toBe(BFEEL);
    expect(changes).toBe(1);
    expect(champ().value).toBe(BFEEL);
    // relu : la valeur est conservée et affichée
    const xml = element.getXml();
    element.remove();
    await monter(xml);
    expect(langage()).toBe(BFEEL);
    expect(champ().value).toBe(BFEEL);
  });

  it('test_revenir_a_feel_enregistre_l_uri_feel', async () => {
    await monter(remise);
    await choisir(BFEEL);
    await choisir(FEEL);
    expect(langage()).toBe(FEEL);
    expect(changes).toBe(2);
  });

  it('test_uri_inconnue_conservee_et_affichee_telle_quelle', async () => {
    const xml = remise.replace('<definitions ',
      `<definitions expressionLanguage="${ AUTRE }" `);
    await monter(xml);
    expect(langage()).toBe(AUTRE);
    expect(champ().value).toBe(AUTRE);
    // un autre geste ne la remplace pas en silence
    element.setNodeStyle('_remise', { fond: '#fef3c7' });
    expect(element.getXml()).toContain('FillColor');
    expect(langage()).toBe(AUTRE);
  });

  it('test_choisir_la_valeur_deja_en_place_aucun_change', async () => {
    await monter(remise);
    await choisir(BFEEL);
    expect(changes).toBe(1);
    await choisir(BFEEL);
    expect(changes).toBe(1);
  });
});
