/**
 * Essai du plan B (ticket « Rapport de faisabilité ») :
 * `@kie-tools/boxed-expression-component` monté SEUL — sans
 * DmnEditor, sans reactflow — avec la table de décision du fichier
 * d'exemple. Objectif : savoir si la table tient debout hors de
 * l'éditeur complet, et à quel prix.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import {
  BoxedExpressionEditor
} from '@kie-tools/boxed-expression-component/dist/BoxedExpressionEditor';
import { getMarshaller } from '@kie-tools/dmn-marshaller';
import {
  normalize
} from '@kie-tools/dmn-marshaller/dist/normalization/normalize';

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

/** Hôte React minimal autour du composant de table seul. */
function StandaloneTable({ decision, onExpressionChange }) {
  const scrollableRef = React.useRef(null);
  const [ widthsById, onWidthsChange ] = React.useState(new Map());

  return React.createElement(
    'div',
    { ref: scrollableRef, style: { width: '1100px', height: '500px', overflow: 'auto' } },
    React.createElement(BoxedExpressionEditor, {
      expressionHolderId: decision['@_id'],
      expressionHolderName: decision['@_name'],
      expressionHolderTypeRef: decision.variable?.['@_typeRef'],
      expression: decision.expression,
      onExpressionChange,
      widthsById,
      onWidthsChange,
      dataTypes: [],
      scrollableParentRef: scrollableRef,
      locale: 'en'
    }));
}

let container;
let root;

afterEach(() => {
  root?.unmount();
  container?.remove();
});

describe('plan B : boxed-expression-component seul', () => {
  it('rend la table de décision sans le reste de l’éditeur', async () => {
    const model = normalize(
      getMarshaller(remise, { upgradeTo: 'latest' }).parser.parse());
    const decision = model.definitions.drgElement.find(
      (e) => e.__$$element === 'decision'
        && e.expression?.__$$element === 'decisionTable');

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    const onExpressionChange = vi.fn();
    root.render(React.createElement(StandaloneTable, {
      decision, onExpressionChange
    }));

    // les entêtes et les règles de la table sont rendues
    await until(() => container.textContent.includes('Montant commande'));
    expect(container.textContent).toContain('Catégorie client');
    expect(container.textContent).toContain('"Partenaire"');
    expect(container.textContent).toContain('>= 1000');
    expect(container.textContent).toContain('0.08');

    // la politique de résultat (hit policy) de la table est affichée
    expect(container.textContent).toContain('U');
  });
});
