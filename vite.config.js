import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  build: {
    lib: {
      entry: resolve(import.meta.dirname, 'src/index.ts'),
      name: 'UrbanDmn',
      fileName: 'urban-dmn',
      cssFileName: 'urban-dmn',
      formats: [ 'es' ]
    },
    sourcemap: true
  }
});
