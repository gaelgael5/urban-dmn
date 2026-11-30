/**
 * Extension points: host toolbox + delegate + references
 * (urban:reference, same convention as urban-bpmn), name refresh at
 * open, and preservation of foreign extensions.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../../src/index.ts';
import referenced from '../fixtures/referenced.dmn?raw';
import loanApproval from '../fixtures/loan-approval.dmn?raw';

const URBAN_NS = 'https://github.com/gaelgael5/urban-bpmn/schema/1.0';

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

describe('references (urban:reference)', () => {
  it('reads the references carried by a file', async () => {
    element.setXml(referenced);
    expect(element.lastError).toBeUndefined();

    const refs = element.references();
    expect(refs).toHaveLength(2);
    expect(refs).toContainEqual({
      cle: 'OBJ-42', type: 'business-object',
      elementId: expect.any(String), nom: 'stale name'
    });
    expect(refs).toContainEqual({
      cle: 'CONSTRAINT-7', type: 'constraint',
      elementId: expect.any(String), nom: 'old constraint name'
    });
  });

  it('refreshes the displayed names from the host list at open', async () => {
    element.setXml(referenced, {
      referencedObjects: [
        { cle: 'OBJ-42', nom: 'Client risk score' },
        { cle: 'CONSTRAINT-7', nom: 'Solvency policy' }
      ]
    });

    const names = element.references().map((r) => r.nom);
    expect(names).toContain('Client risk score');
    expect(names).toContain('Solvency policy');

    // the DRD shows the fresh names
    await until(() =>
      element.shadowRoot.textContent.includes('Client risk score'));
    await until(() =>
      element.shadowRoot.textContent.includes('Solvency policy'));

    // and the refreshed names are saved
    const xml = element.getXml();
    expect(xml).toContain('Client risk score');
    expect(xml).not.toContain('stale name');
  });

  it('preserves a foreign extension from another tool on save', async () => {
    element.setXml(referenced);
    const xml = element.getXml();
    expect(xml).toContain('other:marker');
    expect(xml).toContain('from another tool');
    expect(xml).toContain('urban:reference');
  });

  it('creates a referenced Input Data through the host toolbox flow', async () => {
    element.setXml(loanApproval);
    await until(() =>
      element.shadowRoot.textContent.includes('Loan approval'));

    // the host provides the name through a delegate
    const resolveObjectName = vi.fn(() => 'Customer segment');
    element.delegates = { resolveObjectName };
    const onChange = vi.fn();
    element.addEventListener('urban-dmn-change', onChange);

    const id = element.addReferencedNode({
      cle: 'OBJ-99', type: 'business-object',
      position: { x: 640, y: 260 }
    });

    expect(resolveObjectName).toHaveBeenCalledWith({
      cle: 'OBJ-99', type: 'business-object'
    });
    expect(onChange).toHaveBeenCalled();

    // the node appears on the DRD with the delegate's name
    await until(() =>
      element.shadowRoot.textContent.includes('Customer segment'));

    // the reference is in the XML, with the urban-bpmn tag and
    // namespace, and a DMNDI shape exists for the new node
    const xml = element.getXml();
    expect(xml).toContain(URBAN_NS);
    expect(xml).toMatch(/<urban:reference[^>]*cle="OBJ-99"/);
    expect(xml).toContain('dmnElementRef="' + id + '"');

    // the key survives save then reopen
    element.setXml(xml);
    expect(element.references()).toContainEqual({
      cle: 'OBJ-99', type: 'business-object',
      elementId: id, nom: 'Customer segment'
    });
  });

  it('creates a referenced Knowledge Source too', async () => {
    element.setXml(loanApproval);
    await until(() =>
      element.shadowRoot.textContent.includes('Loan approval'));

    element.addReferencedNode({
      kind: 'knowledgeSource',
      cle: 'CONSTRAINT-3', nom: 'Age policy',
      position: { x: 640, y: 60 }
    });

    await until(() =>
      element.shadowRoot.textContent.includes('Age policy'));
    const reopened = element.getXml();
    element.setXml(reopened);
    const refs = element.references();
    expect(refs.map((r) => r.cle)).toContain('CONSTRAINT-3');
  });

  it('declares the urban namespace when the file had none', async () => {
    element.setXml(loanApproval);
    await until(() =>
      element.shadowRoot.textContent.includes('Loan approval'));
    expect(loanApproval).not.toContain(URBAN_NS);

    element.addReferencedNode({ cle: 'OBJ-1', nom: 'X' });
    expect(element.getXml()).toContain('xmlns:urban="' + URBAN_NS + '"');
  });
});
