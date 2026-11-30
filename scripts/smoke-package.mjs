/**
 * Test de garde du paquet publié : le module construit
 * (dist/urban-dmn.js, celui qui part dans la roue PyPI) doit se
 * charger dans une page VIERGE — servie brute, sans bundler, sans
 * aucun script préalable — exactement comme chez un hôte qui fait
 * `urban_dmn.mount(app, "/api/dmn")`.
 *
 * Vérifie : l'élément <urban-dmn> se définit, un fichier DMN
 * s'affiche, aucune erreur console, et aucun avertissement de
 * développement de React (les dépendances tournent en production).
 *
 * Usage : node scripts/smoke-package.mjs [dist]
 */

import { chromium } from 'playwright';
import http from 'node:http';
import path from 'node:path';
import { readFileSync } from 'node:fs';

const DIST = process.argv[2] ?? 'dist';
const FIXTURE = 'site/public/remise-accordee.dmn';

const PAGE = `<!doctype html>
<html lang="fr">
<head><meta charset="utf-8"><title>page vierge</title>
<link rel="stylesheet" href="/urban-dmn.css"></head>
<body>
  <urban-dmn style="width:1000px;height:600px;display:block"></urban-dmn>
  <script type="module" src="/urban-dmn.js"></script>
</body>
</html>`;

const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
  '.map': 'application/json'
};

const server = http.createServer((request, response) => {
  const url = decodeURIComponent(request.url.split('?')[0]);
  if (url === '/') {
    response.setHeader('content-type', 'text/html');
    response.end(PAGE);
    return;
  }
  try {
    const data = readFileSync(path.join(DIST, url));
    response.setHeader('content-type',
      MIME[path.extname(url)] ?? 'application/octet-stream');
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
      viewport: { width: 1200, height: 700 }
    });
    const pageErrors = [];
    const consoleIssues = [];
    page.on('pageerror', (error) => pageErrors.push(String(error)));
    page.on('console', (message) => {
      const text = message.text();
      const url = message.location()?.url ?? '';
      // le favicon et les polices RedHat référencées par le CSS de
      // PatternFly ne sont pas dans le paquet : repli système, 404
      // attendus et sans gravité
      if (/favicon\.ico|\.(woff2?|ttf|otf)(\?|$)/.test(url + ' ' + text)) {
        return;
      }
      if (message.type() === 'error'
        || /not supported in production|development build|react.dev\/link/i
          .test(text)) {
        consoleIssues.push(text + ' [' + url + ']');
      }
    });

    await page.goto(`http://127.0.0.1:${ port }/`);
    await page.waitForTimeout(3000);

    const defined = await page.evaluate(() =>
      Boolean(customElements.get('urban-dmn')));
    check('l’élément <urban-dmn> se définit sur une page vierge', defined);

    check('aucune erreur JavaScript au chargement', pageErrors.length === 0);
    if (pageErrors.length > 0) {
      console.log('   erreurs :', pageErrors.slice(0, 3).join(' // '));
    }

    if (defined) {
      const xml = readFileSync(FIXTURE, 'utf8');
      await page.evaluate((content) => {
        document.querySelector('urban-dmn').setXml(content);
      }, xml);
      await page.waitForFunction(() =>
        (document.querySelector('urban-dmn')
          ?.shadowRoot?.textContent ?? '').includes('Remise accordée'));
      check('un fichier DMN dessiné s’affiche', true);
    } else {
      check('un fichier DMN dessiné s’affiche', false);
    }

    await page.waitForTimeout(1000);
    check('aucun avertissement de développement (React en production)',
      consoleIssues.length === 0);
    if (consoleIssues.length > 0) {
      console.log('   console :', consoleIssues.slice(0, 3).join(' // '));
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
  console.log('\nsmoke du paquet : tout passe');
});
