/**
 * The `<urban-dmn>` element used from a React 18 application, the
 * same way a framework-free page uses it (criterion: both hosts).
 */

import { afterEach, describe, expect, it } from 'vitest';
import * as React from 'react';
import { createRoot } from 'react-dom/client';

import '../../src/index.ts';
import loanApproval from '../fixtures/loan-approval.dmn?raw';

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

function DmnPanel({ xml, onEditorChange }) {
  const ref = React.useRef(null);

  React.useEffect(() => {
    const editor = ref.current;
    editor.setXml(xml);
    editor.addEventListener('urban-dmn-change', onEditorChange);
    return () =>
      editor.removeEventListener('urban-dmn-change', onEditorChange);
  }, [ xml, onEditorChange ]);

  return React.createElement('div', { className: 'panel' },
    React.createElement('h1', null, 'React host application'),
    React.createElement('urban-dmn', {
      ref, style: { width: '1000px', height: '600px', display: 'block' }
    }));
}

let container;
let root;

afterEach(() => {
  root?.unmount();
  container?.remove();
});

describe('<urban-dmn> inside a React application', () => {
  it('mounts, opens a file and exposes its API through a ref', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);

    const changes = [];
    root = createRoot(container);
    root.render(React.createElement(DmnPanel, {
      xml: loanApproval,
      onEditorChange: () => changes.push('change')
    }));

    const editor = await until(() =>
      container.querySelector('urban-dmn'));
    await until(() =>
      editor.shadowRoot.textContent.includes('Loan approval'));

    expect(editor.originalVersion).toBe('1.5');
    expect(editor.getXml()).toContain('decisionTable');

    // React re-renders do not break the editor
    root.render(React.createElement(DmnPanel, {
      xml: loanApproval,
      onEditorChange: () => changes.push('change')
    }));
    await until(() =>
      editor.shadowRoot.textContent.includes('Loan approval'));
  });
});
