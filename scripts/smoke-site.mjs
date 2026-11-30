/**
 * Test de fumée du site de démonstration construit (dist-site) :
 * sert le dossier en HTTP, ouvre la page en Chromium headless et
 * vérifie le contenu de démonstration — fichiers d'exemple, trois
 * vues, deux thèmes, boîte à outils de l'hôte, panneau XML.
 *
 * Usage : node scripts/smoke-site.mjs [dist-site]
 */

import { chromium } from 'playwright';
import http from 'node:http';
import path from 'node:path';
import { readFileSync } from 'node:fs';

const ROOT = process.argv[2] ?? 'dist-site';
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.dmn': 'application/xml', '.map': 'application/json'
};

const server = http.createServer((request, response) => {
  let relative = decodeURIComponent(request.url.split('?')[0]);
  if (relative.endsWith('/')) {
    relative += 'index.html';
  }
  try {
    const data = readFileSync(path.join(ROOT, relative));
    response.setHeader('content-type',
      MIME[path.extname(relative)] ?? 'application/octet-stream');
    response.end(data);
  } catch {
    response.statusCode = 404;
    response.end('not found');
  }
});

const failures = [];
const check = (label, ok) => {
  console.log((ok ? 'ok  ' : 'FAIL') + ' — ' + label);
  if (!ok) {
    failures.push(label);
  }
};

server.listen(0, async () => {
  const port = server.address().port;
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || undefined,
    args: [ '--no-sandbox' ]
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 800 }
    });
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(String(error)));

    const mainText = () => page.evaluate(() =>
      document.getElementById('editeur-principal')
        ?.shadowRoot?.textContent ?? '');
    const xmlText = () => page.evaluate(() =>
      document.getElementById('xml-courant')?.textContent ?? '');

    await page.goto(`http://127.0.0.1:${ port }/`);
    await page.waitForFunction(() =>
      (document.getElementById('editeur-principal')
        ?.shadowRoot?.textContent ?? '').includes('Remise accordée'));

    check('le DRD affiche la décision et sa source d’autorité',
      (await mainText()).includes('Politique commerciale'));
    check('le panneau XML est rempli',
      (await xmlText()).includes('decisionTable'));

    // vue « table »
    await page.click('[data-vue="table"]');
    await page.waitForTimeout(2500);
    check('vue table : les règles de la table sont visibles',
      (await mainText()).includes('Partenaire'));

    // vue « côte à côte » : seconde instance synchronisée
    await page.click('[data-vue="cote-a-cote"]');
    await page.waitForTimeout(3500);
    const second = await page.evaluate(() => {
      const frame = document.getElementById('cadre-table');
      const editor = document.getElementById('editeur-table');
      return {
        visible: !frame.hidden,
        text: editor?.shadowRoot?.textContent ?? ''
      };
    });
    check('vue côte à côte : le second cadre est visible', second.visible);
    check('vue côte à côte : la table est ouverte dans la seconde instance',
      second.text.includes('Partenaire'));

    // retour au schéma
    await page.click('[data-vue="schema"]');
    await page.waitForTimeout(1500);
    check('retour au schéma : le DRD est de nouveau visible',
      await page.evaluate(() => Boolean(
        document.getElementById('editeur-principal')
          ?.shadowRoot?.querySelector('.react-flow'))));

    // thème Ossie
    await page.click('[data-theme="ossie"]');
    await page.waitForTimeout(500);
    check('thème Ossie : le fond du composant change',
      await page.evaluate(() => {
        const container = document.getElementById('editeur-principal')
          ?.shadowRoot?.querySelector('.urban-dmn-container');
        return getComputedStyle(container).backgroundColor
          === 'rgb(238, 243, 244)';
      }));

    // boîte à outils de l'hôte : poser « Client »
    await page.click('.objet-hote');
    await page.waitForTimeout(1500);
    check('boîte à outils : la clé OBJ-CLIENT est dans le XML affiché',
      (await xmlText()).includes('OBJ-CLIENT'));

    // fichier Camunda
    await page.click('#exemple-camunda');
    await page.waitForTimeout(2500);
    check('le fichier Camunda s’ouvre',
      (await mainText()).includes('Dish'));

    check('aucune erreur JavaScript sur la page', pageErrors.length === 0);
    if (pageErrors.length > 0) {
      console.log('   erreurs :', pageErrors.slice(0, 3).join(' // '));
    }
  } catch (error) {
    failures.push('exception : ' + error);
    console.error(error);
  } finally {
    await browser.close();
    server.close();
  }

  if (failures.length > 0) {
    console.error(`\n${ failures.length } échec(s)`);
    process.exit(1);
  }
  console.log('\nsmoke du site : tout passe');
});
