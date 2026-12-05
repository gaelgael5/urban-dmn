/**
 * The <urban-dmn> element mounts Apache KIE's DMN editor, opens a
 * file, survives bad input, and re-exports XML.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../../src/index.ts';
import loanApproval from '../fixtures/loan-approval.dmn?raw';
import camundaDish from '../fixtures/camunda-dish.dmn?raw';

/** Waits until `condition` returns a truthy value. */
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

beforeEach(() => {
  element = document.createElement('urban-dmn');
  element.style.width = '1000px';
  element.style.height = '600px';
  document.body.appendChild(element);
});

afterEach(() => {
  element.remove();
});

describe('<urban-dmn>', () => {
  it('is registered as a custom element', () => {
    expect(customElements.get('urban-dmn')).toBeDefined();
  });

  it('opens the sample file and displays the DRD', async () => {
    element.setXml(loanApproval);
    expect(element.lastError).toBeUndefined();
    expect(element.originalVersion).toBe('1.5');

    // the four DRG elements appear as nodes of the diagram
    await until(() => element.shadowRoot.textContent.includes('Loan approval'));
    await until(() => element.shadowRoot.textContent.includes('Applicant age'));
    await until(() => element.shadowRoot.textContent.includes('Monthly income'));
    await until(() => element.shadowRoot.textContent.includes('Credit policy'));
  });

  it('opens a DMN 1.3 file produced by Camunda Modeler', async () => {
    element.setXml(camundaDish);
    expect(element.lastError).toBeUndefined();
    expect(element.originalVersion).toBe('1.3');

    await until(() => element.shadowRoot.textContent.includes('Dish'));
    await until(() => element.shadowRoot.textContent.includes('Season'));
  });

  it('re-exports the model as valid DMN XML', async () => {
    element.setXml(loanApproval);
    await until(() => element.shadowRoot.textContent.includes('Loan approval'));

    const xml = element.getXml();
    const domdoc = new DOMParser().parseFromString(xml, 'application/xml');
    expect(domdoc.querySelector('parsererror')).toBeNull();
    expect(xml).toContain('decisionTable');
    expect(xml).toContain('DMNDiagram');
  });

  it('shows an error message on an empty file instead of crashing', async () => {
    element.setXml('');
    await until(() => element.shadowRoot.querySelector('.urban-dmn-error'));
    expect(element.lastError).toBeDefined();
    expect(() => element.getXml()).toThrow();
  });

  it('shows an error message on invalid XML instead of crashing', async () => {
    element.setXml('this is <not> dmn </at all>');
    await until(() => element.shadowRoot.querySelector('.urban-dmn-error'));
    expect(element.lastError).toBeDefined();
  });

  it('recovers after an error: a valid file opens again', async () => {
    element.setXml('');
    await until(() => element.shadowRoot.querySelector('.urban-dmn-error'));

    element.setXml(loanApproval);
    expect(element.lastError).toBeUndefined();
    await until(() => element.shadowRoot.textContent.includes('Loan approval'));
  });

  // l'édition à la souris arrive avec le ticket 7709ca24 « Éditer le
  // schéma » (epic 3cc68e1a) : test à réactiver et à adapter avec lui
  it.skip('fires a change event when the model is edited', async () => {
    element.setXml(loanApproval);
    await until(() => element.shadowRoot.textContent.includes('Loan approval'));

    const onChange = vi.fn();
    element.addEventListener('urban-dmn-change', onChange);

    // the editor reports model changes through onModelChange, which
    // the element re-emits; dragging a node is the lightest real
    // edit we can automate here (d3-drag needs `view`, coordinates,
    // and mousemove/mouseup on the window).
    const node = await until(() =>
      [ ...element.shadowRoot.querySelectorAll('.react-flow__node') ].find(
        (n) => n.textContent.includes('Loan approval')));
    const box = node.getBoundingClientRect();
    const mouse = (type, x, y) => new MouseEvent(type, {
      bubbles: true, view: window, button: 0,
      clientX: x, clientY: y
    });
    const [ x, y ] = [ box.x + box.width / 2, box.y + box.height / 2 ];
    node.dispatchEvent(mouse('mousedown', x, y));
    for (let step = 1; step <= 5; step += 1) {
      window.dispatchEvent(mouse('mousemove', x + step * 10, y));
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    window.dispatchEvent(mouse('mouseup', x + 50, y));

    await until(() => onChange.mock.calls.length > 0);
  });
});
