/**
 * Sentinelles KIE — depuis l'éditeur maison (epic 3cc68e1a), le
 * composant ne dépend plus que du MARSHALLER de KIE (lecture et
 * écriture du XML DMN), par un import profond (`dist/…`, pas d'API
 * promise). Ce fichier garde cet import : une montée de version qui le
 * casse fait échouer la sentinelle avec un message qui dit quoi
 * réparer.
 */

import { describe, expect, it } from 'vitest';
import * as normalizeModule
  from '@kie-tools/dmn-marshaller/dist/normalization/normalize';

import { KIE_DEEP_IMPORTS } from '../../src/web-component/kie-coupling.ts';
import componentSource
  from '../../src/web-component/UrbanDmnElement.tsx?raw';
import propertiesSource from '../../src/properties.ts?raw';
import exportSource from '../../src/export/export.ts?raw';

/** Échoue avec un message qui nomme la casse et le remède. */
function sentinel(ok, quoi, reparer) {
  if (!ok) {
    throw new Error('SENTINELLE KIE — ' + quoi + '\nÀ réparer : ' + reparer);
  }
}

const IMPORTED = {
  '@kie-tools/dmn-marshaller/dist/normalization/normalize': normalizeModule
};

describe('sentinelles KIE', () => {
  it('imports profonds : chaque nom utilisé existe encore', () => {
    for (const [ path, names ] of Object.entries(KIE_DEEP_IMPORTS)) {
      for (const name of names) {
        sentinel(IMPORTED[path] && name in IMPORTED[path],
          `\`${ name }\` n'est plus exporté par \`${ path }\`.`,
          `retrouver \`${ name }\` dans le nouveau KIE, corriger l'import `
          + 'dans UrbanDmnElement.tsx et KIE_DEEP_IMPORTS (kie-coupling.ts).');
      }
    }
  });

  it('imports profonds : la liste gardée couvre tout le composant', () => {
    const used = [ ...(componentSource + propertiesSource + exportSource).matchAll(
      /from '(@kie-tools\/[^']+\/dist\/[^']+)'/g) ].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(0);
    for (const path of used) {
      sentinel(path in KIE_DEEP_IMPORTS && path in IMPORTED,
        `UrbanDmnElement.tsx importe \`${ path }\`, qui n'est pas gardé.`,
        'l\'ajouter à KIE_DEEP_IMPORTS (kie-coupling.ts) et à IMPORTED '
        + 'dans ce fichier.');
    }
  });
});
