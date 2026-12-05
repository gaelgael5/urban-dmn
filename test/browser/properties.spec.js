/**
 * API de propriétés pour l'hôte (ticket « API de propriétés pour
 * l'hôte », epic « Retours d'intégration Ossie ») : la grille de
 * propriétés d'Ossie-studio lit et écrit par elle.
 */

import { afterEach, describe, expect, it } from 'vitest';

import '../../src/index.ts';
import xml from '../fixtures/properties.dmn?raw';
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

const BFEEL = 'https://www.omg.org/spec/DMN/20240513/B-FEEL/';

let element;
let changes;

afterEach(() => {
  element?.remove();
  element = undefined;
});

async function monter({ readOnly = false } = {}) {
  element = document.createElement('urban-dmn');
  element.style.cssText = 'display:block;width:1100px;height:650px';
  element.readOnly = readOnly;
  document.body.appendChild(element);
  element.setXml(xml);
  await until(() => element.shadowRoot.querySelector(
    '.react-flow__node[data-id="_remise"]'));
  changes = 0;
  element.addEventListener('urban-dmn-change', () => changes++);
}

const doc = () => new DOMParser().parseFromString(element.getXml(), 'application/xml');
const byId = (id) => doc().querySelector(`[id="${ id }"]`);
const codeOf = (fn) => {
  try {
    fn();
  } catch (error) {
    return error.code;
  }
  return 'aucune erreur';
};

describe('lire les propriétés', () => {
  it('test_decision_rend_nom_description_type_question_reponses', async () => {
    await monter();
    expect(element.getElementProperties('_remise')).toEqual({
      elementId: '_remise',
      nature: 'decision',
      champs: [ 'nom', 'description', 'typeDonnee', 'question', 'reponsesAdmises' ],
      nom: 'Remise',
      description: 'La remise accordée',
      typeDonnee: 'number',
      question: 'Quelle remise ?',
      reponsesAdmises: '0 à 20 %'
    });
  });

  it('test_chaque_nature_rend_ses_champs', async () => {
    await monter();
    expect(element.getElementProperties('_montant')).toMatchObject({
      nature: 'inputData', champs: [ 'nom', 'description', 'typeDonnee' ],
      typeDonnee: 'number', description: '' });
    expect(element.getElementProperties('_bareme')).toMatchObject({
      nature: 'businessKnowledgeModel', typeDonnee: '' });
    expect(element.getElementProperties('_politique')).toMatchObject({
      nature: 'knowledgeSource',
      champs: [ 'nom', 'description', 'typeSource', 'emplacement' ],
      typeSource: 'Note de service',
      emplacement: 'https://intranet.example/politique' });
    expect(element.getElementProperties('_note')).toMatchObject({
      nature: 'textAnnotation', champs: [ 'description', 'texte' ], texte: 'À revoir' });
  });

  it('test_element_rattache_rend_sa_reference', async () => {
    await monter();
    element.setElementReference('_montant', { cle: 'OBJ-1', type: 'Data' });
    expect(element.getElementProperties('_montant').reference)
      .toEqual({ cle: 'OBJ-1', type: 'Data' });
  });

  it('test_proprietes_du_modele_et_valeurs_proposables', async () => {
    await monter();
    expect(element.getModelProperties()).toEqual({
      nom: 'Remises',
      description: 'Calcul des remises',
      langageExpressionLibelle: 'FEEL',
      espaceDeNoms: 'https://urban-dmn.example/remises'
    });
    const choix = element.getPropertyChoices();
    expect(choix.langagesExpression.map((l) => l.libelle)).toEqual([ 'FEEL', 'B-FEEL' ]);
    expect(choix.typesDeDonnee).toContainEqual({ id: 'number', libelle: 'number', origine: 'feel' });
    expect(choix.typesDeDonnee).toContainEqual({ id: 'tMontant', libelle: 'tMontant', origine: 'modele' });
  });
});

describe('écrire les propriétés', () => {
  it('test_renommer_une_decision_renomme_le_noeud_et_le_fichier', async () => {
    await monter();
    expect(element.setElementProperties('_remise', { nom: 'Éligibilité' })).toBe(true);
    expect(changes).toBe(1);
    expect(byId('_remise').getAttribute('name')).toBe('Éligibilité');
    await until(() => element.shadowRoot.querySelector(
      '.react-flow__node[data-id="_remise"]')?.textContent.includes('Éligibilité'));
  });

  it('test_renommer_une_input_data_ne_reecrit_pas_le_texte_libre', async () => {
    // depuis l'éditeur maison, les expressions sont du texte libre qui
    // décrit (rien n'est exécuté) : on ne les réécrit pas
    await monter();
    element.setElementProperties('_montant', { nom: 'Total' });
    expect(byId('_remise-expr').textContent.trim()).toBe('Montant * 0.1');
  });

  it('test_renommer_une_input_data_renomme_les_colonnes_qui_la_designent', async () => {
    element = document.createElement('urban-dmn');
    document.body.appendChild(element);
    element.setXml(remise);
    element.setElementProperties('_montant', { nom: 'Total de la commande' });
    // la colonne dont l'expression d'entrée EST l'ancien nom suit
    expect(byId('_remise-in-montant-expr').textContent.trim()).toBe('Total de la commande');
    expect(byId('_remise-in-categorie-expr').textContent.trim()).toBe('Catégorie client');
  });

  it('test_ecriture_partielle_ne_touche_que_la_propriete_nommee', async () => {
    await monter();
    element.setElementProperties('_remise', { question: 'Combien ?' });
    expect(element.getElementProperties('_remise')).toMatchObject({
      nom: 'Remise', description: 'La remise accordée', question: 'Combien ?' });
  });

  it('test_chaque_propriete_ecrite_est_relue_apres_setxml', async () => {
    await monter();
    element.setElementProperties('_remise', { typeDonnee: 'tMontant',
      reponsesAdmises: 'oui, non', description: '' });
    element.setElementProperties('_politique', { typeSource: 'Loi',
      emplacement: 'https://loi.example/1' });
    element.setElementProperties('_note', { texte: 'Validé' });
    element.setElementProperties('_bareme', { typeDonnee: 'string' });
    element.setXml(element.getXml());
    expect(element.getElementProperties('_remise')).toMatchObject({
      typeDonnee: 'tMontant', reponsesAdmises: 'oui, non', description: '' });
    expect(element.getElementProperties('_politique')).toMatchObject({
      typeSource: 'Loi', emplacement: 'https://loi.example/1' });
    expect(element.getElementProperties('_note').texte).toBe('Validé');
    expect(element.getElementProperties('_bareme').typeDonnee).toBe('string');
    // une description vidée ne laisse pas d'élément vide dans le fichier
    expect(byId('_remise').querySelector('description')).toBeNull();
  });

  it('test_langage_d_expression_bfeel_ecrit_l_uri_et_se_relit', async () => {
    await monter();
    expect(element.setModelProperties({ langageExpression: BFEEL })).toBe(true);
    expect(changes).toBe(1);
    expect(doc().documentElement.getAttribute('expressionLanguage')).toBe(BFEEL);
    element.setXml(element.getXml());
    expect(element.getModelProperties()).toMatchObject({
      langageExpression: BFEEL, langageExpressionLibelle: 'B-FEEL' });
  });

  it('test_nom_et_espace_de_noms_du_modele', async () => {
    await monter();
    element.setModelProperties({ nom: 'Tarifs', espaceDeNoms: 'https://x.example/t',
      description: 'Autre' });
    expect(element.getModelProperties()).toMatchObject({
      nom: 'Tarifs', espaceDeNoms: 'https://x.example/t', description: 'Autre' });
    expect(changes).toBe(1);
  });

  it('test_valeur_identique_aucun_change', async () => {
    await monter();
    expect(element.setElementProperties('_remise', { nom: 'Remise', question: 'Quelle remise ?' }))
      .toBe(false);
    expect(element.setModelProperties({ nom: 'Remises' })).toBe(false);
    expect(element.setElementProperties('_remise', {})).toBe(false);
    expect(changes).toBe(0);
  });

  it('test_caracteres_speciaux_ecrits_et_relus_a_l_identique', async () => {
    await monter();
    const nom = 'Remise « spéciale » <A&B> "x"';
    element.setElementProperties('_remise', { nom, description: 'a < b && c > "d"' });
    expect(byId('_remise').getAttribute('name')).toBe(nom);
    element.setXml(element.getXml());
    expect(element.lastErrorCode).toBeUndefined();
    expect(element.getElementProperties('_remise')).toMatchObject({
      nom, description: 'a < b && c > "d"' });
  });
});

describe('refus', () => {
  it('test_element_inconnu_propriete_inconnue_valeur_invalide', async () => {
    await monter();
    const avant = element.getXml();
    const erreurs = [];
    element.addEventListener('urban-dmn-error', (e) => erreurs.push(e.detail.code));
    expect(codeOf(() => element.getElementProperties('_absent'))).toBe('element_inconnu');
    expect(codeOf(() => element.setElementProperties('_absent', { nom: 'X' })))
      .toBe('element_inconnu');
    expect(codeOf(() => element.setElementProperties('_montant', { question: 'Q' })))
      .toBe('propriete_inconnue');
    expect(codeOf(() => element.setElementProperties('_remise', { typeDonnee: 'tInconnu' })))
      .toBe('valeur_invalide');
    expect(codeOf(() => element.setElementProperties('_remise', { nom: '   ' })))
      .toBe('valeur_invalide');
    expect(codeOf(() => element.setElementProperties('_remise', { nom: 42 })))
      .toBe('valeur_invalide');
    expect(codeOf(() => element.setModelProperties({ langageExpression: 'FEEL' })))
      .toBe('valeur_invalide');
    expect(codeOf(() => element.setModelProperties({ couleur: 'x' })))
      .toBe('propriete_inconnue');
    // un patch dont UNE propriété est refusée n'écrit rien
    expect(codeOf(() => element.setElementProperties('_remise',
      { question: 'Q', typeDonnee: 'tInconnu' }))).toBe('valeur_invalide');
    expect(element.getXml()).toBe(avant);
    expect(changes).toBe(0);
    expect(erreurs).toHaveLength(9);
  });

  it('test_lecture_seule_lectures_permises_ecritures_refusees', async () => {
    await monter({ readOnly: true });
    expect(element.getElementProperties('_remise').nom).toBe('Remise');
    expect(element.getModelProperties().nom).toBe('Remises');
    expect(codeOf(() => element.setElementProperties('_remise', { nom: 'X' })))
      .toBe('lecture_seule');
    expect(codeOf(() => element.setModelProperties({ nom: 'X' }))).toBe('lecture_seule');
    expect(element.getElementProperties('_remise').nom).toBe('Remise');
  });

  it('test_sans_modele_aucun_modele', async () => {
    element = document.createElement('urban-dmn');
    document.body.appendChild(element);
    expect(codeOf(() => element.getModelProperties())).toBe('aucun_modele');
    expect(codeOf(() => element.getPropertyChoices())).toBe('aucun_modele');
  });
});
