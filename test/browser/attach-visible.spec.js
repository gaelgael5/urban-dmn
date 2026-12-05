/**
 * La commande « Rattacher » doit être VISIBLE et cliquable à la
 * souris, au-dessus du schéma — pas seulement présente dans le DOM.
 * Bug 0.1.1 : la surface reactflow de KIE la recouvrait ; seul
 * `button.click()` (par programme) l'atteignait.
 *
 * Les clics passent par `userEvent` (Playwright) : un vrai clic de
 * souris aux coordonnées, qui touche ce qui est réellement au-dessus.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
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


let element;

afterEach(() => {
  element?.remove();
  element = undefined;
});

/** Monte l'éditeur plein cadre, comme dans une page d'hôte. */
async function monter({ width, height, hidePropertiesPanel = false }) {
  await page.viewport(width, height);
  document.body.style.margin = '0';
  element = document.createElement('urban-dmn');
  element.style.width = '100vw';
  element.style.height = '100vh';
  element.hidePropertiesPanel = hidePropertiesPanel;
  document.body.appendChild(element);
  element.setXml(remise);
  await until(() => element.shadowRoot.querySelector(
    '.react-flow__node[data-id="_client"]'));
  // le cadrage d'ouverture déplace la vue : cliquer avant qu'elle soit
  // stable ferait tomber le clic à côté du nœud (sous charge)
  // stable = inchangée sur une seconde entière (4 lectures) : deux
  // lectures égales peuvent précéder le début du cadrage, sous charge
  let previous = '';
  let same = 0;
  await until(() => {
    const current = element.shadowRoot.querySelector('.react-flow__viewport')
      ?.style.transform ?? '';
    same = current !== '' && current === previous ? same + 1 : 0;
    previous = current;
    return same >= 4;
  }, { step: 250 });
}

async function selectionnerALaSouris(nodeId) {
  const node = element.shadowRoot.querySelector(
    '.react-flow__node[data-id="' + nodeId + '"]');
  await userEvent.click(node);
  await until(() => element.selection.some((s) => s.elementId === nodeId));
}

const bouton = () =>
  element.shadowRoot.querySelector('.urban-dmn-attach-bar button');

/** Ce qui est réellement peint au centre du bouton. */
function ceQuiEstAuCentreDuBouton() {
  const box = bouton().getBoundingClientRect();
  return element.shadowRoot.elementFromPoint(
    box.x + box.width / 2, box.y + box.height / 2);
}

function dansLaFenetre(target) {
  const box = target.getBoundingClientRect();
  return box.top >= 0 && box.left >= 0
    && box.bottom <= window.innerHeight && box.right <= window.innerWidth;
}

const CAS = [
  { titre: 'Input Data, 1440 × 900', width: 1440, height: 900,
    nodeId: '_client' },
  { titre: 'Knowledge Source, 1440 × 900', width: 1440, height: 900,
    nodeId: '_politique' },
  { titre: 'panneau de propriétés caché', width: 1440, height: 900,
    nodeId: '_client', hidePropertiesPanel: true },
  { titre: 'fenêtre basse 1280 × 720', width: 1280, height: 720,
    nodeId: '_client' }
];

describe('commande « Rattacher » visible et cliquable', () => {
  for (const cas of CAS) {
    it(cas.titre + ' : au-dessus du schéma, un vrai clic appelle attach',
      async () => {
        await monter(cas);
        const attach = vi.fn(async () => null);
        element.delegates = { attach };
        await selectionnerALaSouris(cas.nodeId);
        await until(() => bouton());

        expect(dansLaFenetre(bouton())).toBe(true);
        const auCentre = ceQuiEstAuCentreDuBouton();
        expect(bouton().contains(auCentre)).toBe(true);

        await userEvent.click(bouton());
        await until(() => attach.mock.calls.length === 1);
        expect(attach.mock.calls[0][0].elementId)
          .toBe(cas.nodeId);
      });
  }

  it('décision : la commande suit la sélection ; lecture seule : elle disparaît',
    async () => {
      await monter({ width: 1440, height: 900 });
      element.delegates = { attach: async () => null };
      await selectionnerALaSouris('_client');
      await until(() => bouton());

      // une décision est rattachable depuis la 0.4.0 (ticket b8842c99)
      await selectionnerALaSouris('_remise');
      await until(() => bouton()?.textContent.includes('Remise accordée'));

      await selectionnerALaSouris('_client');
      await until(() => bouton());
      element.readOnly = true;
      await until(() => !bouton());
    });
});
