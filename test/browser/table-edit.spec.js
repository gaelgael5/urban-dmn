/**
 * Éditer la table de décision (ticket 8e98b321, epic « Éditeur DMN
 * maison ») : cellules en texte libre, lignes, colonnes, politique,
 * annotations, clavier. Une modification validée = un
 * `urban-dmn-change`.
 */

import { afterEach, describe, expect, it } from 'vitest';

import '../../src/index.ts';
import remise from '../../site/public/remise-accordee.dmn?raw';

async function until(condition, { timeout = 15000, step = 50 } = {}) {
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
let changes;

afterEach(() => {
  element?.remove();
  element = undefined;
});

async function ouvrir() {
  element = document.createElement('urban-dmn');
  element.style.cssText = 'display:block;width:1300px;height:800px';
  document.body.appendChild(element);
  element.setXml(remise);
  await until(() => element.shadowRoot.querySelector('.react-flow__node'));
  await element.openDecisionTable('_remise');
  changes = 0;
  element.addEventListener('urban-dmn-change', () => changes++);
}

const sr = () => element.shadowRoot;
const cellule = (row, section, col) => sr().querySelector(
  `[data-row="${ row }"][data-section="${ section }"][data-col="${ col }"]`);
const bouton = (texte) => [ ...sr().querySelectorAll('.urban-dmn-table-toolbar button') ]
  .find((b) => b.textContent === texte);

/** Édite une cellule comme à la main : double-clic, saisie, Entrée (ou Échap). */
async function saisir(cell, texte, touche = 'Enter') {
  cell.focus();
  cell.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
  const champ = await until(() => cell.querySelector('textarea'));
  champ.value = texte;
  champ.dispatchEvent(new KeyboardEvent('keydown', { key: touche, bubbles: true }));
  await wait(100);
}

function table() {
  const doc = new DOMParser().parseFromString(element.getXml(), 'application/xml');
  return doc.querySelector('[id="_remise"] decisionTable');
}
const textes = (rule, tag) => [ ...rule.querySelectorAll(`:scope > ${ tag } > text`) ]
  .map((t) => t.textContent);
const regles = () => [ ...table().querySelectorAll(':scope > rule') ];

async function activer(cell) {
  cell.focus();
  await wait(50);
}

describe('éditer les cellules', () => {
  it('test_entree_sortie_annotation_ecrites_a_l_identique', async () => {
    await ouvrir();
    const texte = 'client fidèle « depuis » > 2 ans & <VIP> "or"\nligne 2';
    await saisir(cellule(0, 'input', 0), texte);
    await saisir(cellule(0, 'output', 0), '10 %');
    await saisir(cellule(0, 'annotation', 0), 'voir la politique');
    const r0 = regles()[0];
    expect(textes(r0, 'inputEntry')[0]).toBe(texte);
    expect(textes(r0, 'outputEntry')[0]).toBe('10 %');
    // l'annotation d'un fichier sans colonne déclarée : la colonne est
    // déclarée à la première modification, les descriptions reprises
    expect(table().querySelector(':scope > annotation').getAttribute('name')).toBe('Annotations');
    expect(textes(r0, 'annotationEntry')[0]).toBe('voir la politique');
    expect(changes).toBe(3);
  });

  it('test_echap_ou_texte_identique_aucun_change', async () => {
    await ouvrir();
    const avant = element.getXml();
    await saisir(cellule(0, 'input', 0), 'autre chose', 'Escape');
    await saisir(cellule(0, 'output', 0), cellule(0, 'output', 0).textContent);
    expect(element.getXml()).toBe(avant);
    expect(changes).toBe(0);
  });

  it('test_entetes_et_valeurs_admises', async () => {
    await ouvrir();
    await saisir(cellule(-1, 'input', 0), 'Segment du client');
    await saisir(cellule(-1, 'output', 0), 'Taux de remise');
    const input = table().querySelector(':scope > input');
    expect(input.getAttribute('label')).toBe('Segment du client');
    expect(input.querySelector('inputExpression > text').textContent).toBe('Segment du client');
    expect(table().querySelector(':scope > output').getAttribute('name')).toBe('Taux de remise');
    expect(changes).toBe(2);
  });
});

describe('lignes, colonnes, politique', () => {
  it('test_ajouter_deplacer_supprimer_une_regle', async () => {
    await ouvrir();
    const ids = () => regles().map((r) => r.getAttribute('id'));
    const depart = ids();
    await activer(cellule(1, 'input', 0));
    bouton('+ Règle').click();
    await wait(100);
    expect(ids()).toHaveLength(depart.length + 1);
    const nouvelle = ids()[2];
    expect(depart).not.toContain(nouvelle);
    await activer(cellule(2, 'input', 0));
    bouton('Monter').click();
    await wait(100);
    expect(ids()[1]).toBe(nouvelle);
    await activer(cellule(1, 'input', 0));
    bouton('Supprimer la règle').click();
    await wait(100);
    expect(ids()).toEqual(depart);
    // ids uniques
    const tous = [ ...table().querySelectorAll('[id]') ].map((e) => e.getAttribute('id'));
    expect(new Set(tous).size).toBe(tous.length);
    expect(changes).toBe(3);
  });

  it('test_colonnes_ajout_deplacement_suppression_cellules_au_bon_rang', async () => {
    await ouvrir();
    await activer(cellule(0, 'input', 0));
    bouton('Colonne entrée à droite').click();
    await wait(100);
    expect(table().querySelectorAll(':scope > input')).toHaveLength(3);
    for (const r of regles()) {
      expect(textes(r, 'inputEntry')).toHaveLength(3);
      expect(textes(r, 'inputEntry')[1]).toBe('-');
    }
    const premiere = textes(regles()[0], 'inputEntry')[0];
    await activer(cellule(0, 'input', 0));
    bouton('Déplacer →').click();
    await wait(100);
    expect(textes(regles()[0], 'inputEntry')[1]).toBe(premiere);
    await activer(cellule(0, 'input', 1));
    bouton('Supprimer la colonne').click();
    await wait(100);
    expect(table().querySelectorAll(':scope > input')).toHaveLength(2);
    expect(regles().every((r) => textes(r, 'inputEntry').length === 2)).toBe(true);

    // sorties : ajout puis suppression ; la dernière ne se supprime pas
    await activer(cellule(0, 'output', 0));
    expect(bouton('Supprimer la colonne').disabled).toBe(true);
    bouton('Colonne sortie à droite').click();
    await wait(100);
    expect(regles().every((r) => textes(r, 'outputEntry').length === 2)).toBe(true);
    await activer(cellule(0, 'output', 1));
    expect(bouton('Supprimer la colonne').disabled).toBe(false);
    bouton('Supprimer la colonne').click();
    await wait(100);
    expect(table().querySelectorAll(':scope > output')).toHaveLength(1);
    expect(changes).toBe(5);
  });

  it('test_politique_collect_somme_puis_unique', async () => {
    await ouvrir();
    const select = sr().querySelector('select[aria-label="Politique de résultat"]');
    select.value = 'COLLECT';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await wait(100);
    const agregation = await until(() => sr().querySelector('select[aria-label="Agrégation"]'));
    agregation.value = 'SUM';
    agregation.dispatchEvent(new Event('change', { bubbles: true }));
    await wait(100);
    expect(table().getAttribute('hitPolicy')).toBe('COLLECT');
    expect(table().getAttribute('aggregation')).toBe('SUM');
    expect(sr().querySelector('.urban-dmn-hit-policy').textContent).toBe('C+');
    const s2 = sr().querySelector('select[aria-label="Politique de résultat"]');
    s2.value = 'UNIQUE';
    s2.dispatchEvent(new Event('change', { bubbles: true }));
    await wait(100);
    expect(table().getAttribute('hitPolicy')).toBe('UNIQUE');
    expect(table().hasAttribute('aggregation')).toBe(false);
    expect(changes).toBe(3);
  });

  it('test_table_a_zero_regle_affichee_et_completable', async () => {
    await ouvrir();
    for (let i = 0; i < 4; i++) {
      await activer(cellule(0, 'input', 0));
      bouton('Supprimer la règle').click();
      await wait(80);
    }
    expect(regles()).toHaveLength(0);
    expect(sr().querySelector('.urban-dmn-no-rules')).not.toBeNull();
    const xml = element.getXml();
    element.setXml(xml);
    expect(element.getXml()).toBe(xml);
    await element.openDecisionTable('_remise');
    bouton('+ Règle').click();
    await wait(100);
    expect(regles()).toHaveLength(1);
  });

  it('test_rejeu_setxml_meme_table', async () => {
    await ouvrir();
    await saisir(cellule(1, 'output', 0), '0.12');
    await activer(cellule(0, 'input', 0));
    bouton('Colonne entrée à gauche').click();
    await wait(100);
    const xml = element.getXml();
    element.setXml(xml);
    expect(element.getXml()).toBe(xml);
  });
});

describe('clavier', () => {
  it('test_fleches_entree_echap', async () => {
    await ouvrir();
    cellule(0, 'input', 0).focus();
    const touche = (key) => sr().activeElement.dispatchEvent(
      new KeyboardEvent('keydown', { key, bubbles: true }));
    touche('ArrowRight');
    await wait(50);
    expect(sr().activeElement).toBe(cellule(0, 'input', 1));
    touche('ArrowDown');
    await wait(50);
    expect(sr().activeElement).toBe(cellule(1, 'input', 1));
    touche('ArrowUp');
    await wait(50);
    touche('ArrowUp');
    await wait(50);
    expect(sr().activeElement).toBe(cellule(-1, 'input', 1));
    touche('ArrowDown');
    await wait(50);
    touche('Enter');
    const champ = await until(() => cellule(0, 'input', 1).querySelector('textarea'));
    champ.value = 'saisi au clavier';
    champ.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await wait(100);
    expect(textes(regles()[0], 'inputEntry')[1]).toBe('saisi au clavier');
    // le focus revient sur la cellule
    expect(sr().activeElement).toBe(cellule(0, 'input', 1));
    expect(changes).toBe(1);
  });
});
