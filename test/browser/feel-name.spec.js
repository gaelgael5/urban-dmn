/**
 * Noms venus de l'hôte rendus valides en FEEL (ticket a88e9170) : par
 * tous les chemins qui écrivent le nom d'un objet de l'hôte sur un
 * élément (addReferencedNode, resolveObjectName, setElementReference
 * et le délégué attach, setXml avec referencedObjects,
 * refreshReferencedNames).
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { CHANGE_EVENT, toFeelName } from '../../src/index.ts';
import referenced from '../fixtures/referenced.dmn?raw';
import remise from '../../site/public/remise-accordee.dmn?raw';

const PAM = '(PAM) Plateforme de gestion d\'accès à privilège';
const PAM_FEEL = 'PAM Plateforme de gestion d\'accès à privilège';

const created = [];
afterEach(() => {
  for (const el of created.splice(0)) {
    el.remove();
  }
});

function editor(xml = referenced, options) {
  const el = document.createElement('urban-dmn');
  created.push(el);
  el.setXml(xml, options);
  return el;
}

/** Le nom écrit dans le fichier, et celui de la variable s'il y en a une. */
function namesOf(el, id) {
  const doc = new DOMParser().parseFromString(el.getXml(), 'application/xml');
  const node = [ ...doc.getElementsByTagName('*') ]
    .find((n) => n.getAttribute('id') === id);
  const variable = [ ...node.children ].find((c) => c.localName === 'variable');
  return { name: node.getAttribute('name'), variable: variable?.getAttribute('name') };
}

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

describe('toFeelName : la règle', () => {
  it('critère 1 : les parenthèses partent, le nom reste lisible', () => {
    expect(toFeelName(PAM)).toBe(PAM_FEEL);
  });

  it('critère 2 : un nom valide ne change pas (accents, espaces, apostrophes)', () => {
    for (const name of [ 'Montant demandé', 'Niveau de risque', PAM_FEEL,
      'Taux 2024', 'Prix H.T.', 'Entrée/Sortie', 'Client’s score', '_interne',
      '?question', 'a-b+c*d' ]) {
      expect(toFeelName(name)).toBe(name);
    }
  });

  it('est idempotente, et ses remplacements sont stables', () => {
    for (const name of [ PAM, '  CRM : client ', 'R&D, "labo"', '- tiret', '1001 CRM',
      'a\nb', 'x (y) [z] {w}' ]) {
      expect(toFeelName(toFeelName(name))).toBe(toFeelName(name));
    }
    expect(toFeelName('  CRM : client ')).toBe('CRM client');
    expect(toFeelName('R&D, "labo"')).toBe('R D labo');
    expect(toFeelName('- tiret')).toBe('tiret');
    // le chiffre de tête est gardé derrière un « _ »
    expect(toFeelName('1001 CRM')).toBe('_1001 CRM');
  });

  it('critère 4 : un nom vidé prend le repli (la clé), sinon « _ »', () => {
    expect(toFeelName('( )', 'OBJ-42')).toBe('OBJ-42');
    expect(toFeelName('( )', '1001')).toBe('_1001');
    expect(toFeelName('( )', '()')).toBe('_');
    expect(toFeelName('')).toBe('_');
  });
});

describe('les chemins qui écrivent un nom (critère 3)', () => {
  it('addReferencedNode : nom transmis, resolveObjectName, ou la clé', () => {
    const el = editor();
    const direct = el.addReferencedNode({ cle: 'PAM', type: 'application', nom: PAM });
    expect(namesOf(el, direct)).toEqual({ name: PAM_FEEL, variable: PAM_FEEL });

    el.delegates = { resolveObjectName: () => '[CRM] Relation client' };
    const resolved = el.addReferencedNode({ cle: 'CRM', type: 'application' });
    expect(namesOf(el, resolved).name).toBe('CRM Relation client');

    el.delegates = {};
    const byKey = el.addReferencedNode({ cle: '1001', type: 'acteur' });
    expect(namesOf(el, byKey).name).toBe('_1001');

    const emptied = el.addReferencedNode({ cle: 'VIDE', type: 'acteur', nom: '( )' });
    expect(namesOf(el, emptied).name).toBe('VIDE');
  });

  it('setElementReference', () => {
    const el = editor();
    el.setElementReference('_ref-ks', { cle: 'PAM', type: 'application', nom: PAM });
    expect(namesOf(el, '_ref-ks').name).toBe(PAM_FEEL);
    // sans nom : rien n'est renommé
    el.setElementReference('_ref-input', { cle: 'X', type: 'y' });
    expect(namesOf(el, '_ref-input').name).toBe('stale name');
  });

  it('le délégué attach', async () => {
    const el = document.createElement('urban-dmn');
    created.push(el);
    el.style.width = '1100px';
    el.style.height = '650px';
    document.body.appendChild(el);
    el.setXml(remise);
    const node = await until(() => el.shadowRoot.querySelector(
      '.react-flow__node[data-id="_montant"]'));
    await new Promise((resolve) => setTimeout(resolve, 400));
    el.delegates = { attach: vi.fn(async () => ({ cle: 'PAM', type: 'application', nom: PAM })) };
    const box = node.getBoundingClientRect();
    const at = { bubbles: true, view: window, button: 0,
      clientX: box.x + box.width / 2, clientY: box.y + box.height / 2 };
    for (const type of [ 'mousedown', 'mouseup', 'click' ]) {
      node.dispatchEvent(new MouseEvent(type, at));
    }
    const button = await until(() =>
      el.shadowRoot.querySelector('.urban-dmn-attach-bar button'));
    button.click();
    await until(() => namesOf(el, '_montant').name === PAM_FEEL);
  });

  it('setXml avec referencedObjects, puis refreshReferencedNames', () => {
    const objects = [ { cle: 'OBJ-42', type: 'business-object', nom: PAM },
      { cle: 'CONSTRAINT-7', type: 'constraint', nom: '( )' } ];
    const el = editor(referenced, { referencedObjects: objects });
    expect(namesOf(el, '_ref-input')).toEqual({ name: PAM_FEEL, variable: PAM_FEEL });
    // critère 4 : nom vidé → la clé
    expect(namesOf(el, '_ref-ks').name).toBe('CONSTRAINT-7');

    // les noms d'origine redonnés : le nom corrigé est déjà en place,
    // rien n'est réécrit et le modèle n'est pas marqué modifié
    const changes = vi.fn();
    el.addEventListener(CHANGE_EVENT, changes);
    expect(el.refreshReferencedNames(objects)).toBe(0);
    expect(changes).not.toHaveBeenCalled();
    expect(namesOf(el, '_ref-input').name).toBe(PAM_FEEL);

    // un vrai changement de nom côté hôte passe, corrigé
    expect(el.refreshReferencedNames([ { cle: 'OBJ-42', type: 'business-object',
      nom: 'PAM (v2)' } ])).toBe(1);
    expect(changes).toHaveBeenCalledTimes(1);
    expect(namesOf(el, '_ref-input').name).toBe('PAM v2');
  });

  it('rouvrir un fichier déjà corrigé avec les noms d’origine : aucun changement', () => {
    const objects = [ { cle: 'OBJ-42', type: 'business-object', nom: PAM } ];
    const first = editor(referenced, { referencedObjects: objects });
    const saved = first.getXml();
    const again = editor(saved, { referencedObjects: objects });
    expect(again.getXml()).toBe(saved);
  });
});

describe('critère 5 : deux objets aux noms corrigés identiques', () => {
  it('restent distincts par leur référence', async () => {
    const el = editor();
    const a = el.addReferencedNode({ cle: 'A', type: 'application', nom: '(CRM)' });
    const b = el.addReferencedNode({ cle: 'B', type: 'application', nom: '[CRM]' });
    expect(namesOf(el, a).name).toBe('CRM');
    expect(namesOf(el, b).name).toBe('CRM');
    const found = await el.search('CRM');
    expect(found.map((m) => m.id).sort()).toEqual([ 'application/A', 'application/B' ]);
    expect(el.select('application/B')).toBe(true);
  });
});
