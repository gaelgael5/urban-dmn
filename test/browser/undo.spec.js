/**
 * Annuler et rétablir (ticket 0d758aa9, epic « Éditeur DMN maison ») :
 * chaque modification du modèle — geste du schéma, de la table, ou
 * méthode de l'hôte — est une étape ; setXml vide l'historique.
 */

import { afterEach, describe, expect, it } from 'vitest';

import '../../src/index.ts';
import remise from '../../site/public/remise-accordee.dmn?raw';
import proprietes from '../fixtures/properties.dmn?raw';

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

async function monter(xml, { readOnly = false } = {}) {
  element = document.createElement('urban-dmn');
  element.style.cssText = 'display:block;width:1200px;height:750px';
  element.readOnly = readOnly;
  document.body.appendChild(element);
  element.setXml(xml);
  await until(() => element.shadowRoot.querySelector('.react-flow__node'));
  await wait(300);
  changes = 0;
  element.addEventListener('urban-dmn-change', () => changes++);
}

const sr = () => element.shadowRoot;
const noeud = (id) => sr().querySelector(`.react-flow__node[data-id="${ id }"]`);
/** Un raccourci clavier tapé depuis un élément du composant. */
function raccourci(key, { shift = false, cible = noeud('_remise') } = {}) {
  cible.dispatchEvent(new KeyboardEvent('keydown', { key, ctrlKey: true, shiftKey: shift,
    bubbles: true, composed: true }));
}
const annuler = () => sr().querySelector('.urban-dmn-undo');
const retablir = () => sr().querySelector('.urban-dmn-redo');

async function renommer(id, texte) {
  noeud(id).querySelector('svg').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
  const champ = await until(() => noeud(id).querySelector('textarea'));
  champ.value = texte;
  champ.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await wait(150);
}

describe('annuler / rétablir', () => {
  it('test_gestes_du_schema_annules_puis_retablis_exactement', async () => {
    await monter(proprietes);
    const etats = [ element.getXml() ];
    sr().querySelector('.urban-dmn-palette-decision').click();   // poser
    await wait(150);
    etats.push(element.getXml());
    await renommer('_montant', 'Montant TTC');                       // renommer
    etats.push(element.getXml());
    element.setNodeStyle('_remise', { fond: '#fef3c7' });            // API de l'hôte
    etats.push(element.getXml());
    const cible = noeud('_bareme');
    cible.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await wait(100);
    cible.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    await wait(150);                                                 // supprimer
    etats.push(element.getXml());
    expect(changes).toBe(4);

    for (let i = etats.length - 2; i >= 0; i--) {
      raccourci('z');
      await wait(100);
      expect(element.getXml()).toBe(etats[i]);
    }
    expect(annuler().disabled).toBe(true);
    for (let i = 1; i < etats.length; i++) {
      raccourci('y');
      await wait(100);
      expect(element.getXml()).toBe(etats[i]);
    }
    expect(retablir().disabled).toBe(true);
    // une annulation ou un rétablissement = un urban-dmn-change
    expect(changes).toBe(4 + 4 + 4);
  });

  it('test_gestes_de_la_table_annules', async () => {
    await monter(remise);
    await element.openDecisionTable('_remise');
    const avant = element.getXml();
    const cell = sr().querySelector('[data-row="0"][data-section="output"][data-col="0"]');
    cell.focus();
    cell.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    const champ = await until(() => cell.querySelector('textarea'));
    champ.value = '0.99';
    champ.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await wait(150);
    const select = sr().querySelector('select[aria-label="Politique de résultat"]');
    select.value = 'FIRST';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await wait(150);
    expect(element.getXml()).toContain('0.99');
    annuler().click();
    await wait(100);
    annuler().click();
    await wait(100);
    expect(element.getXml()).toBe(avant);
  });

  it('test_modification_apres_annulation_efface_le_retablissement', async () => {
    await monter(proprietes);
    element.setNodeStyle('_remise', { fond: '#fef3c7' });
    raccourci('z');
    await wait(100);
    expect(retablir().disabled).toBe(false);
    element.setNodeStyle('_remise', { fond: '#dbeafe' });
    await wait(50);
    expect(retablir().disabled).toBe(true);
  });

  it('test_addreferencednode_puis_ctrl_z_le_noeud_disparait', async () => {
    await monter(proprietes);
    const id = element.addReferencedNode({ cle: 'OBJ-U', nom: 'Hôte' });
    expect(element.references().map((r) => r.elementId)).toContain(id);
    raccourci('z');
    await wait(100);
    expect(element.references()).toEqual([]);
    expect(element.getXml()).not.toContain(id);
  });

  it('test_setxml_vide_l_historique', async () => {
    await monter(proprietes);
    element.setNodeStyle('_remise', { fond: '#fef3c7' });
    element.setXml(proprietes);
    await until(() => noeud('_remise'));
    await wait(100);
    changes = 0;
    expect(annuler().disabled).toBe(true);
    raccourci('z');
    await wait(100);
    expect(changes).toBe(0);
  });

  it('test_saisie_en_cours_ctrl_z_reste_au_champ', async () => {
    await monter(proprietes);
    element.setNodeStyle('_remise', { fond: '#fef3c7' });
    const avant = element.getXml();
    noeud('_montant').querySelector('svg').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    const champ = await until(() => noeud('_montant').querySelector('textarea'));
    raccourci('z', { cible: champ });
    await wait(100);
    expect(element.getXml()).toBe(avant);
  });

  it('test_lecture_seule_ni_commandes_ni_raccourcis', async () => {
    await monter(proprietes, { readOnly: true });
    expect(annuler()).toBeNull();
    raccourci('z');
    await wait(100);
    expect(changes).toBe(0);
  });

  it('test_historique_borne_a_100_etapes_sans_erreur', async () => {
    await monter(proprietes);
    for (let i = 0; i < 120; i++) {
      element.setElementProperties('_remise', { description: 'version ' + i });
    }
    await wait(100); // l'état des boutons suit le rendu (asynchrone)
    let n = 0;
    while (!annuler().disabled && n < 200) {
      annuler().click();
      n++;
      await wait(20);
    }
    expect(n).toBe(100);
    expect(element.getElementProperties('_remise').description).toBe('version 19');
  });
});
