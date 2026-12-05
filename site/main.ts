/**
 * Entrée de la livraison STATIQUE (GitHub Pages) : le composant
 * construit est embarqué dans le bundle du site. Ses styles sont dans
 * son shadow root — rien n'est injecté dans le document, la page garde
 * ses propres styles.
 *
 * La livraison FastAPI (demo/index.html) charge au contraire le
 * module servi par `urban_dmn.mount` : c'est le chemin d'intégration
 * réel d'un hôte.
 */

// @ts-expect-error — artefact construit par `npm run build`, requis
// avant le build du site (le script build:site enchaîne les deux)
import * as mod from '../dist/urban-dmn.js';
// @ts-expect-error — module JS sans types, logique partagée du site
import { wire } from './demo.js';

wire(mod, { fixturesBase: import.meta.env.BASE_URL });
