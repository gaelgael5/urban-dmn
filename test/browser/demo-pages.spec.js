import { describe, expect, it } from 'vitest';
import demoJs from '../../site/demo.js?raw';
import sitePage from '../../site/index.html?raw';
import pythonDemoPage from '../../demo/index.html?raw';

// Deux pages câblent le même site/demo.js : la démo GitHub Pages
// (site/index.html) et la démo Python livrée sur machine de test
// (demo/index.html). Les tests navigateur ne chargent que la première ;
// sans ce garde-fou, un id ajouté à une seule page casse l'autre en
// silence (cas réel 1.0.0 : #selection-proprietes absent de la démo
// Python → TypeError au chargement, schéma jamais affiché).
const idsUsed = [...demoJs.matchAll(/getElementById\('([^']+)'\)/g)].map((m) => m[1]);

describe('pages de démonstration', () => {
  it('test_ids_lus_par_demo_js_presents_dans_les_deux_pages', () => {
    expect(idsUsed.length).toBeGreaterThan(0);
    for (const [name, page] of [['site/index.html', sitePage], ['demo/index.html', pythonDemoPage]]) {
      const missing = idsUsed.filter((id) => !page.includes(`id="${id}"`));
      expect(missing, name).toEqual([]);
    }
  });
});
