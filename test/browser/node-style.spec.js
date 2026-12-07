/**
 * Coloration sémantique des nœuds : les couleurs passent par le
 * style DMNDI de la shape (elles voyagent dans le fichier), le
 * style de trait est une présentation locale (stroke-dasharray).
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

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

let element;

beforeEach(async () => {
  element = document.createElement('urban-dmn');
  element.style.width = '1100px';
  element.style.height = '650px';
  document.body.appendChild(element);
  element.setXml(remise);
  await until(() =>
    element.shadowRoot.textContent.includes('Remise accordée'));
});

afterEach(() => {
  element.remove();
});

const nodeOf = (id) =>
  element.shadowRoot.querySelector(
    '.react-flow__node[data-id="' + id + '"]');

describe('styles de nœud (DMNDI)', () => {
  it('pose fond, trait et police, et le rendu suit', async () => {
    element.setNodeStyle('_remise', {
      fond: '#0f5c55', trait: '#0a3c37', police: '#ffffff'
    });

    await until(() =>
      nodeOf('_remise')?.innerHTML.includes('fill="#0f5c55"'));
    expect(nodeOf('_remise').innerHTML).toContain('stroke="#0a3c37"');
    expect(nodeOf('_remise').innerHTML).toContain('fill="#ffffff"');

    expect(element.getNodeStyle('_remise')).toMatchObject({
      fond: '#0f5c55', trait: '#0a3c37', police: '#ffffff'
    });
  });

  it('le style voyage dans le fichier : survit à getXml puis setXml', async () => {
    element.setNodeStyle('_politique', { fond: '#f5e6c8' });
    const xml = element.getXml();
    expect(xml).toContain('DMNStyle');
    expect(xml).toContain('FillColor');

    element.setXml(xml);
    await until(() =>
      element.shadowRoot.textContent.includes('Remise accordée'));
    expect(element.getNodeStyle('_politique').fond).toBe('#f5e6c8');
  });

  it('un style partiel ne touche que ce qu’il nomme', () => {
    element.setNodeStyle('_montant', { fond: '#ffe8d1' });
    element.setNodeStyle('_montant', { trait: '#c76b1d' });

    const style = element.getNodeStyle('_montant');
    expect(style.fond).toBe('#ffe8d1');
    expect(style.trait).toBe('#c76b1d');
  });

  it('élément inconnu : erreur claire, modèle intact', () => {
    const before = element.getXml();
    expect(() =>
      element.setNodeStyle('_nexiste-pas', { fond: '#ffffff' })
    ).toThrow(expect.objectContaining({ code: 'element_inconnu' }));
    expect(element.getXml()).toBe(before);
  });

  it('le délégué resolveNodeStyle colore les nœuds posés', async () => {
    element.delegates = {
      resolveObjectName: () => 'Commande',
      resolveNodeStyle: ({ kind }) =>
        kind === 'inputData' ? { fond: '#dbe7f6', trait: '#2d5f9e' } : undefined
    };
    const id = element.addReferencedNode({
      cle: 'OBJ-COMMANDE', type: 'business-object',
      position: { x: 700, y: 400 }
    });

    expect(element.getNodeStyle(id).fond).toBe('#dbe7f6');
    expect(element.getXml()).toContain('FillColor');
    await until(() =>
      nodeOf(id)?.innerHTML.includes('fill="#dbe7f6"'));
  });

  it('traitStyle pointillé : appliqué au rendu, absent du fichier', async () => {
    element.setNodeStyle('_montant', { traitStyle: 'dotted' });

    await until(() => {
      const target = nodeOf('_montant')?.querySelector('rect, path');
      return target
        && getComputedStyle(target).strokeDasharray !== 'none';
    });
    expect(element.getNodeStyle('_montant').traitStyle).toBe('dotted');
    // hors standard : rien dans le XML
    expect(element.getXml()).not.toContain('dasharray');

    // retour au plein
    element.setNodeStyle('_montant', { traitStyle: 'solid' });
    expect(element.getNodeStyle('_montant').traitStyle).toBeUndefined();
  });

  it('test_lecture_seule_traitstyle_seul_applique_sans_modification', async () => {
    // ticket 2e789648 : le motif de trait est de la présentation
    let changes = 0;
    element.addEventListener('urban-dmn-change', () => changes++);
    element.readOnly = true;
    const xml = element.getXml();
    element.setNodeStyle('_montant', { traitStyle: 'dashed' });
    expect(element.getNodeStyle('_montant').traitStyle).toBe('dashed');
    await until(() => {
      const target = nodeOf('_montant')?.querySelector('rect, path');
      return target && getComputedStyle(target).strokeDasharray !== 'none';
    });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(changes).toBe(0);
    expect(element.getXml()).toBe(xml);
  });

  it('test_lecture_seule_couleur_refusee_rien_applique', () => {
    element.readOnly = true;
    const xml = element.getXml();
    for (const style of [ { fond: '#ff0000' }, { traitStyle: 'dotted', trait: '#00ff00' } ]) {
      let code = null;
      try {
        element.setNodeStyle('_montant', style);
      } catch (e) {
        code = e.code;
      }
      expect(code).toBe('lecture_seule');
    }
    expect(element.getXml()).toBe(xml);
    expect(element.getNodeStyle('_montant').traitStyle).toBeUndefined();
  });

  it('test_hors_lecture_seule_couleurs_et_trait_inchanges', () => {
    let changes = 0;
    element.addEventListener('urban-dmn-change', () => changes++);
    element.setNodeStyle('_montant', { fond: '#ff0000', traitStyle: 'dotted' });
    expect(element.getNodeStyle('_montant')).toMatchObject({ fond: '#ff0000', traitStyle: 'dotted' });
    expect(changes).toBe(1);
  });
});
