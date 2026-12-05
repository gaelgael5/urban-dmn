/**
 * Assembles the Python package: builds the JS and CSS, emits the
 * TypeScript declarations, copies everything under
 * python/urban_dmn/static and aligns the Python version on
 * package.json.
 *
 * Usage: node scripts/build-python-package.mjs
 */

import { execSync } from 'node:child_process';
import {
  cpSync, mkdirSync, readFileSync, rmSync, writeFileSync
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { exportCapabilitiesFile } from './export-capabilities.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const run = (command) =>
  execSync(command, { cwd: ROOT, stdio: 'inherit' });

run('npx vite build');
run('npx tsc -p tsconfig.build.json');

const staticDir = join(ROOT, 'python/urban_dmn/static');
rmSync(staticDir, { recursive: true, force: true });
mkdirSync(staticDir, { recursive: true });

// built JS (+ sourcemap) and CSS
cpSync(join(ROOT, 'dist/urban-dmn.js'), join(staticDir, 'urban-dmn.js'));
try {
  cpSync(
    join(ROOT, 'dist/urban-dmn.js.map'),
    join(staticDir, 'urban-dmn.js.map'));
} catch {
  // sourcemap optional
}
cpSync(join(ROOT, 'dist/urban-dmn.css'), join(staticDir, 'urban-dmn.css'));

// TypeScript types of the contract, for the host front
cpSync(join(ROOT, 'dist/types'), join(staticDir, 'types'), { recursive: true });

// export standard: the capabilities, readable without a browser
writeFileSync(join(staticDir, 'export-capabilities.json'), JSON.stringify(
  exportCapabilitiesFile(
    JSON.parse(readFileSync(join(ROOT, 'src/export/capabilities.json'), 'utf8')),
    JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))),
  null, 2) + '\n');

// align the Python version on package.json
const version = JSON.parse(
  readFileSync(join(ROOT, 'package.json'), 'utf8')).version;

const initFile = join(ROOT, 'python/urban_dmn/__init__.py');
const init = readFileSync(initFile, 'utf8')
  .replace(/__version__ = "[^"]+"/, `__version__ = "${ version }"`);
writeFileSync(initFile, init);

console.log(`paquet python assemblé (version ${ version })`);
