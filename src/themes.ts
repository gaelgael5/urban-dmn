/**
 * Themes are plain sets of `--urban-dmn-*` CSS variables, set on the
 * `<urban-dmn>` element (custom properties inherit into the shadow
 * tree). Any variable left unset falls back to the stock KIE /
 * PatternFly look.
 */

export type UrbanDmnTheme = Readonly<Record<string, string>>;

/** The editor's stock appearance (no variable set). */
export const KIE_THEME: UrbanDmnTheme = {};

/** A theme close to Ossie-studio's visual language. */
export const OSSIE_THEME: UrbanDmnTheme = {
  '--urban-dmn-font-family':
    "'IBM Plex Sans', system-ui, sans-serif",
  '--urban-dmn-font-family-mono':
    "'IBM Plex Mono', ui-monospace, monospace",
  '--urban-dmn-accent': '#0f5c55',
  '--urban-dmn-background': '#eef3f4',
  '--urban-dmn-surface': '#ffffff',
  '--urban-dmn-text': '#13232e',
  '--urban-dmn-border': '#c3d2d5'
};

const KNOWN_VARIABLES = [
  '--urban-dmn-font-family',
  '--urban-dmn-font-family-mono',
  '--urban-dmn-accent',
  '--urban-dmn-background',
  '--urban-dmn-surface',
  '--urban-dmn-text',
  '--urban-dmn-border'
];

/**
 * Applies a theme to an `<urban-dmn>` element, replacing any theme
 * variables previously set this way. Takes effect without reloading
 * the document.
 *
 * The variables are also set on `document.documentElement`: the
 * editor's floating panels (popovers, tooltips, menus) are portaled
 * to `document.body`, outside the element, and would otherwise not
 * see them. One theme per document, in other words.
 */
export function applyTheme(element: HTMLElement, theme: UrbanDmnTheme): void {
  for (const target of [ element, document.documentElement ]) {
    for (const name of KNOWN_VARIABLES) {
      target.style.removeProperty(name);
    }
    for (const [ name, value ] of Object.entries(theme)) {
      target.style.setProperty(name, value);
    }
  }
}
