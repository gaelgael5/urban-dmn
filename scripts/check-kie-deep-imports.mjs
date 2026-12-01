#!/usr/bin/env node
/**
 * Sentinelle KIE côté Node : chaque import profond (`dist/…`) listé
 * dans src/web-component/kie-coupling.ts se résout encore.
 *
 * Pourquoi hors du navigateur : un chemin qui ne se résout plus
 * empêche la suite navigateur de seulement charger le fichier de
 * sentinelles (erreur Vite générique) — c'est ici qu'on peut dire
 * QUEL chemin a cassé et quoi réparer. Les paquets KIE n'ont pas de
 * carte `exports` : ces chemins sont de la disposition de fichiers,
 * pas une API.
 *
 * La liste est lue dans le source TypeScript (et non recopiée ici)
 * pour qu'il n'existe qu'une seule liste à tenir.
 */

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = new URL('..', import.meta.url);
const couplingFile = new URL('src/web-component/kie-coupling.ts', root);
const source = readFileSync(couplingFile, 'utf8');

const block = source.match(/KIE_DEEP_IMPORTS = \{([\s\S]*?)\} as const/);
if (!block) {
  console.error('SENTINELLE KIE — KIE_DEEP_IMPORTS introuvable dans '
    + 'kie-coupling.ts : ce script ne sait plus quoi vérifier.');
  process.exit(1);
}
const paths = [ ...block[1].matchAll(/'(@kie-tools\/[^']+)'\s*:/g) ]
  .map((m) => m[1]);
if (paths.length === 0) {
  console.error('SENTINELLE KIE — KIE_DEEP_IMPORTS ne liste aucun chemin.');
  process.exit(1);
}

const require = createRequire(fileURLToPath(new URL('package.json', root)));
let broken = 0;
for (const path of paths) {
  try {
    require.resolve(path);
    console.log('ok   ' + path);
  } catch {
    broken += 1;
    console.error('SENTINELLE KIE — l\'import profond `' + path
      + '` ne se résout plus (KIE a déplacé ou renommé le fichier).\n'
      + 'À réparer : retrouver le module dans le nouveau KIE, corriger '
      + 'l\'import de UrbanDmnElement.tsx et KIE_DEEP_IMPORTS '
      + '(kie-coupling.ts).');
  }
}
process.exit(broken === 0 ? 0 : 1);
