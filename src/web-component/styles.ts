/**
 * Stylesheets adopted by the shadow root of `<urban-dmn>`.
 *
 * The editor's CSS (PatternFly, reactflow, KIE) is extracted by the
 * build into `urban-dmn.css`, served next to `urban-dmn.js`. Every
 * shadow root adopts one shared constructed stylesheet, which is
 * filled asynchronously; `:root` (and `body`) selectors are
 * rewritten to `:host`, because PatternFly declares all its design
 * tokens on `:root`, which never matches inside a shadow tree.
 */

import {
  DATA_TYPES_TAB_SELECTOR, PORTAL_ROOT_CLASSES, PROPERTIES_PANEL_SELECTORS
} from './kie-coupling.ts';

/** Rewrites document-level selectors to shadow-level ones. */
export function scopeToShadow(css: string): string {
  return css
    .replaceAll(':root', ':host')
    .replace(/(^|[\s,}])body\b/g, '$1:host');
}

/**
 * Some PatternFly floating elements (the Overlays panel popover,
 * tooltips, menus, modals) are PORTALED to `document.body`, outside
 * the shadow root, where the editor's stylesheet cannot reach them.
 *
 * They are styled by a second, document-level sheet built by
 * filtering the editor's CSS through the CSSOM: only rules whose
 * every selector starts with a namespaced class (`.pf-`, `.kie-`,
 * `.react-flow`, `.monaco`…) are kept — the host page uses none of
 * them — and the `:root` design-token rules are re-emitted onto the
 * portal roots. Global resets (`body`, `*`, element selectors) are
 * dropped, so nothing applies to the host page's own content.
 */
const PORTAL_ROOTS =
  PORTAL_ROOT_CLASSES.map((name) => '.' + name).join(', ');

const SAFE_PREFIX = /^\s*\.(pf-|kie-|react-flow|monaco|xterm|feel-)/;

export function buildPortalCss(rawCss: string): string {
  const probe = new CSSStyleSheet();
  probe.replaceSync(rawCss);
  const out: string[] = [];

  const emitStyleRule = (rule: CSSStyleRule): string | null => {
    const selectors = rule.selectorText.split(',');
    if (selectors.some((s) => s.includes(':root'))) {
      // design tokens: re-declare them on the portal roots
      return ':is(' + PORTAL_ROOTS + ') { '
        + rule.style.cssText + ' }';
    }
    if (selectors.every((s) => SAFE_PREFIX.test(s))) {
      return rule.cssText;
    }
    return null;
  };

  const walk = (rules: CSSRuleList, sink: string[]) => {
    for (const rule of rules) {
      if (rule instanceof CSSStyleRule) {
        const text = emitStyleRule(rule);
        if (text) {
          sink.push(text);
        }
      } else if (
        rule instanceof CSSMediaRule || rule instanceof CSSSupportsRule
      ) {
        const inner: string[] = [];
        walk(rule.cssRules, inner);
        if (inner.length > 0) {
          const prelude = rule instanceof CSSMediaRule
            ? '@media ' + rule.conditionText
            : '@supports ' + rule.conditionText;
          sink.push(prelude + ' { ' + inner.join('\n') + ' }');
        }
      } else if (
        rule instanceof CSSFontFaceRule || rule instanceof CSSKeyframesRule
      ) {
        sink.push(rule.cssText);
      }
      // anything else (page-level rules…) is dropped
    }
  };

  walk(probe.cssRules, out);
  return out.join('\n');
}

/**
 * Theme mapping for the portaled elements: they are not descendants
 * of `<urban-dmn>`, so the `--urban-dmn-*` variables set on the
 * element do not reach them. `applyTheme` therefore also sets the
 * variables on `document.documentElement`, and this rule maps them
 * onto the PatternFly tokens of the portal roots.
 */
const PORTAL_THEME_CSS = `
:is(${ PORTAL_ROOTS }) {
  --pf-v5-global--FontFamily--text:
    var(--urban-dmn-font-family,
      "RedHatText", "Overpass", overpass, helvetica, arial, sans-serif);
  --pf-v5-global--primary-color--100: var(--urban-dmn-accent, #0066cc);
  --pf-v5-global--active-color--100: var(--urban-dmn-accent, #0066cc);
  --pf-v5-global--link--Color: var(--urban-dmn-accent, #0066cc);
  --pf-v5-global--BackgroundColor--100: var(--urban-dmn-surface, #ffffff);
  --pf-v5-global--Color--100: var(--urban-dmn-text, #151515);
  --pf-v5-global--BorderColor--100: var(--urban-dmn-border, #d2d2d2);
  font-family: var(--pf-v5-global--FontFamily--text);
}

/* A host page rule like \`* { font-family: serif !important }\`
 * reaches the portaled panels (they live in document.body, outside
 * the shadow root). The font is forced back — still through the
 * theme variable — so the panels stay legible; colors are left to
 * the normal cascade. */
:is(${ PORTAL_ROOTS }),
:is(${ PORTAL_ROOTS }) * {
  font-family: var(--pf-v5-global--FontFamily--text) !important;
}
`;

let editorSheet: CSSStyleSheet | null = null;
let portalSheet: CSSStyleSheet | null = null;

function adoptPortalSheet(css: string): void {
  if (!portalSheet) {
    portalSheet = new CSSStyleSheet();
    document.adoptedStyleSheets =
      [ ...document.adoptedStyleSheets, portalSheet ];
  }
  portalSheet.replaceSync(buildPortalCss(css) + '\n' + PORTAL_THEME_CSS);
}

let editorSheetFillStarted = false;

async function fetchBuiltCss(): Promise<string | null> {
  try {
    const url = new URL('urban-dmn.css', import.meta.url);
    const response = await fetch(url);
    const type = response.headers.get('content-type') ?? '';
    if (!response.ok || !type.includes('css')) {
      return null;
    }
    return await response.text();
  } catch {
    return null;
  }
}

/**
 * Development fallback: Vite injects each imported stylesheet as a
 * `<style data-vite-dev-id>` tag in the document head. Only those
 * tags are collected — never the host page's own styles.
 */
function collectViteDevCss(): string {
  return [ ...document.querySelectorAll('style[data-vite-dev-id]') ]
    .map((tag) => tag.textContent ?? '')
    .join('\n');
}

/**
 * The editor's stylesheet, shared by every `<urban-dmn>` instance.
 * Returned (and adopted) synchronously, filled asynchronously: a
 * constructed CSSStyleSheet is live, so already-attached shadow
 * roots pick the styles up as soon as they load.
 */
export function editorStyleSheet(): CSSStyleSheet {
  if (!editorSheet) {
    editorSheet = new CSSStyleSheet();
  }
  if (!editorSheetFillStarted) {
    editorSheetFillStarted = true;
    void (async () => {
      const css = (await fetchBuiltCss()) ?? collectViteDevCss();
      if (css) {
        editorSheet?.replaceSync(scopeToShadow(css));
        adoptPortalSheet(css);
      }
    })();
  }
  return editorSheet;
}

/**
 * Hands the editor's CSS to the component explicitly, instead of
 * letting it fetch `urban-dmn.css` from next to its own module. For
 * hosts that serve the stylesheet elsewhere (hashed filenames,
 * separate CDN, CSS inlined in a bundle). Replaces the shared
 * sheet's contents: existing elements restyle immediately.
 */
export function provideEditorCss(css: string): void {
  if (!editorSheet) {
    editorSheet = new CSSStyleSheet();
  }
  editorSheetFillStarted = true;
  editorSheet.replaceSync(scopeToShadow(css));
  adoptPortalSheet(css);
}

/**
 * Theme and layout of the component itself. Adopted AFTER the
 * editor's sheet so its `:host` declarations win the cascade: the
 * PatternFly tokens are re-declared from the `--urban-dmn-*`
 * variables, with PatternFly 5's stock values as fallbacks — so
 * without any variable set, the editor keeps its default KIE look.
 */
const THEME_CSS = `
:host {
  display: block;
  height: 100%;
  min-height: 400px;
  position: relative;

  --pf-v5-global--FontFamily--text:
    var(--urban-dmn-font-family,
      "RedHatText", "Overpass", overpass, helvetica, arial, sans-serif);
  --pf-v5-global--FontFamily--heading:
    var(--urban-dmn-font-family,
      "RedHatDisplay", "Overpass", overpass, helvetica, arial, sans-serif);
  --pf-v5-global--FontFamily--monospace:
    var(--urban-dmn-font-family-mono,
      "Liberation Mono", consolas, "SFMono-Regular", menlo, monaco,
      "Courier New", monospace);
  --pf-v5-global--primary-color--100: var(--urban-dmn-accent, #0066cc);
  --pf-v5-global--primary-color--200: var(--urban-dmn-accent, #004080);
  --pf-v5-global--active-color--100: var(--urban-dmn-accent, #0066cc);
  --pf-v5-global--link--Color: var(--urban-dmn-accent, #0066cc);
  --pf-v5-global--link--Color--hover: var(--urban-dmn-accent, #004080);
  --pf-v5-global--BackgroundColor--100: var(--urban-dmn-surface, #ffffff);
  --pf-v5-global--BackgroundColor--200: var(--urban-dmn-background, #f0f0f0);
  --pf-v5-global--Color--100: var(--urban-dmn-text, #151515);
  --pf-v5-global--BorderColor--100: var(--urban-dmn-border, #d2d2d2);

  font-family: var(--pf-v5-global--FontFamily--text);
  color: var(--pf-v5-global--Color--100);
  background: var(--urban-dmn-background, #ffffff);
}

/* The DRD surface. */
.urban-dmn-container,
.urban-dmn-container .react-flow,
.urban-dmn-container .react-flow__pane {
  background: var(--urban-dmn-background, #ffffff);
}

.urban-dmn-container {
  width: 100%;
  height: 100%;
  /* re-set inherited properties: the host page's own rules (even
   * \`* { ... !important }\`) apply to the <urban-dmn> element and
   * would otherwise inherit into the shadow tree */
  font-family: var(--pf-v5-global--FontFamily--text);
  color: var(--pf-v5-global--Color--100);
  font-size: 16px;
  line-height: 1.5;
}

/* L'hôte gère sa propre property grid : sur demande, le panneau de
 * propriétés interne de l'éditeur disparaît (bouton et tiroir). */
${ PROPERTIES_PANEL_SELECTORS
    .map((selector) => '.urban-dmn-no-properties ' + selector)
    .join(',\n') } {
  display: none;
}

/* L'hôte porte la modélisation des données (Ossie-studio : ses
 * datasets) : sur demande, l'onglet « Data types » disparaît. Les
 * types du modèle restent intacts et utilisables. display: none le
 * retire aussi de l'ordre de tabulation (pas atteignable au clavier). */
.urban-dmn-no-data-types ${ DATA_TYPES_TAB_SELECTOR } {
  display: none;
}

/* Couche de l'éditeur KIE : un contexte d'empilement à z-index 0,
 * pour que rien de ce que KIE empile (tiroir PatternFly à 100…) ne
 * recouvre les commandes du composant, posées au-dessus. */
.urban-dmn-editor-layer {
  position: relative;
  z-index: 0;
  width: 100%;
  height: 100%;
}

/* La commande « Rattacher » (délégué attach de l'hôte) : visible
 * dès qu'une Input Data ou une Knowledge Source est sélectionnée,
 * sans menu caché, insensible au pan/zoom du schéma. Au-dessus de
 * la couche de l'éditeur (z-index 1 > 0), quelle que soit la façon
 * dont KIE empile ses propres éléments. */
.urban-dmn-attach-bar {
  position: absolute;
  left: 12px;
  bottom: 12px;
  z-index: 1;
}

.urban-dmn-attach-bar button {
  font: 13px/1.4 var(--pf-v5-global--FontFamily--text);
  padding: 6px 12px;
  border: 1px solid var(--urban-dmn-accent, #0066cc);
  border-radius: 4px;
  background: var(--urban-dmn-surface, #ffffff);
  color: var(--urban-dmn-accent, #0066cc);
  cursor: pointer;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.15);
}

.urban-dmn-attach-bar button:hover {
  background: var(--urban-dmn-accent, #0066cc);
  color: var(--urban-dmn-surface, #ffffff);
}

.urban-dmn-message {
  font-family: inherit;
  padding: 1rem;
  color: var(--urban-dmn-text, #6a6e73);
}

.urban-dmn-error {
  font-family: inherit;
  padding: 1rem;
  color: #c9190b;
  border: 1px solid #c9190b;
  border-radius: 4px;
  margin: 1rem;
}
`;

let themeSheet: CSSStyleSheet | null = null;

/** The component's own sheet (layout, theme mapping), shared. */
export function componentStyleSheet(): CSSStyleSheet {
  if (!themeSheet) {
    themeSheet = new CSSStyleSheet();
    themeSheet.replaceSync(THEME_CSS);
  }
  return themeSheet;
}
