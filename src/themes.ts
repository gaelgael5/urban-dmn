/**
 * Themes are plain sets of `--urban-dmn-*` CSS variables, set on the
 * `<urban-dmn>` element (custom properties inherit into the shadow
 * tree). Any variable left unset falls back to the component's
 * neutral look.
 */

export type UrbanDmnTheme = Readonly<Record<string, string>>;

/**
 * The component's default appearance (no variable set). The name is
 * kept from the KIE era for compatibility.
 */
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
 * Set on the element only: everything the component draws lives in
 * its shadow root (no panel portaled to `document`), so each element
 * can carry its own theme.
 */
export function applyTheme(element: HTMLElement, theme: UrbanDmnTheme): void {
  for (const name of KNOWN_VARIABLES) {
    element.style.removeProperty(name);
  }
  for (const [ name, value ] of Object.entries(theme)) {
    element.style.setProperty(name, value);
  }
}
