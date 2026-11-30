import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// Le module construit doit se charger dans une page vierge, sans
// bundler ni déclaration préalable (cas d'un hôte qui sert le paquet
// via urban_dmn.mount) : `process.env.NODE_ENV` est remplacé à la
// compilation (dépendances en mode production), et les références
// résiduelles à `process` (monaco, sax…) sont neutralisées par une
// constante DE PORTÉE MODULE — l'espace global de l'hôte n'est
// jamais touché. Gardé par scripts/smoke-package.mjs.
const PROCESS_SHIM =
  'const process = globalThis.process ?? '
  + '{ env: {}, versions: {}, platform: "browser", arch: "", '
  + 'cwd: () => "/" };';

export default defineConfig({
  define: {
    'process.env.NODE_ENV': JSON.stringify('production')
  },
  build: {
    lib: {
      entry: resolve(import.meta.dirname, 'src/index.ts'),
      name: 'UrbanDmn',
      fileName: 'urban-dmn',
      cssFileName: 'urban-dmn',
      formats: [ 'es' ]
    },
    rolldownOptions: {
      output: {
        banner: PROCESS_SHIM
      }
    },
    sourcemap: true
  }
});
