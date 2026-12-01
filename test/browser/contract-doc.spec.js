/**
 * Le contrat écrit (docs/contrat.md) ne doit pas dériver du code :
 * tout ce que le module exporte, tout code d'erreur, et tout ce que
 * la démonstration utilise doit y figurer. Un ajout à la surface
 * sans mise à jour du contrat fait échouer ce test.
 */

import { describe, expect, it } from 'vitest';

import * as publicModule from '../../src/index.ts';
import { UrbanDmnElement } from '../../src/index.ts';
import contrat from '../../docs/contrat.md?raw';
import errorsSource from '../../src/errors.ts?raw';
import typesSource from '../../src/contract/types.ts?raw';
import demoSource from '../../site/demo.js?raw';

const documented = (name) => contrat.includes('`' + name)
  || contrat.includes(name + '`') || contrat.includes(' ' + name + '(');

describe('contrat écrit', () => {
  it('chaque export du module est documenté', () => {
    const missing = Object.keys(publicModule).filter((n) => !documented(n));
    expect(missing).toEqual([]);
  });

  it('chaque type exporté du contrat est documenté', () => {
    const names = [ ...(typesSource + errorsSource).matchAll(
      /export (?:interface|type) (\w+)/g) ].map((m) => m[1]);
    expect(names.length).toBeGreaterThan(10);
    expect(names.filter((n) => !documented(n))).toEqual([]);
  });

  it('chaque code d’erreur est documenté', () => {
    const codes = [ ...errorsSource.matchAll(/\| '(\w+)'/g) ]
      .map((m) => m[1]);
    expect(codes.length).toBeGreaterThanOrEqual(10);
    expect(codes.filter((c) => !contrat.includes('`' + c + '`')))
      .toEqual([]);
  });

  it('chaque membre public de l’élément est documenté', () => {
    const members = Object.getOwnPropertyNames(UrbanDmnElement.prototype)
      .filter((n) => n !== 'constructor'
        // rappels du cycle de vie des custom elements, pas une API
        && !n.endsWith('Callback'));
    expect(members.filter((n) => !documented(n))).toEqual([]);
  });

  it('tout ce que la démonstration utilise est documenté', () => {
    const used = new Set([
      ...[ ...demoSource.matchAll(
        /(?:principal|secondaire|cible|source)\.(\w+)/g) ].map((m) => m[1]),
      ...[ ...demoSource.matchAll(/mod\.(\w+)/g) ].map((m) => m[1]),
      ...[ ...demoSource.matchAll(/'(urban-dmn-[a-z]+)'/g) ].map((m) => m[1]),
      ...[ ...demoSource.matchAll(/(\w+): (?:async )?\(\{/g) ]
        .map((m) => m[1])
    ]);
    // propriétés DOM standard de HTMLElement, pas de la surface urban-dmn
    for (const dom of [ 'hidden', 'addEventListener' ]) {
      used.delete(dom);
    }
    expect([ ...used ].filter((n) => !documented(n))).toEqual([]);
  });
});
