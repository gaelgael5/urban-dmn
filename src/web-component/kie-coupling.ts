/**
 * Every place where the component leans on Apache KIE INTERNALS —
 * things KIE does not promise to keep across versions. They are
 * gathered here so that `test/browser/kie-sentinels.spec.js` can
 * guard each of them by name: a KIE upgrade that breaks one makes a
 * sentinel fail with a message saying what to repair, instead of the
 * component degrading silently.
 *
 * Adding a new dependency on a KIE internal? Put it here AND give it
 * a sentinel.
 */

/**
 * KIE exposes no "back to diagram" API: `closeDecisionTable` clicks
 * the editor's own « Back to Diagram » control, found by this class
 * (see docs/faisabilite.md).
 */
export const BACK_TO_DIAGRAM_SELECTOR =
  '.kie-dmn-editor--boxed-expression-back';

/**
 * The diagram selection is read on the reactflow nodes (`selected`
 * class, `data-id="#<element id>"`): the only stable observation
 * point without modifying KIE.
 */
export const SELECTED_NODE_SELECTOR = '.react-flow__node.selected';

/**
 * The visible area of the DRD, read on reactflow's DOM: the pane
 * (its size is the visible area) and the viewport, whose inline
 * `transform: translate(Xpx, Ypx) scale(Z)` maps DRD coordinates to
 * the pane. Used to place a node created without a position in the
 * view (`addReferencedNode`): KIE exposes no viewport API.
 */
export const PANE_SELECTOR = '.react-flow__pane';
export const VIEWPORT_SELECTOR = '.react-flow__viewport';
export const VIEWPORT_TRANSFORM =
  /translate\((-?[\d.]+)px,\s*(-?[\d.]+)px\)\s*scale\((-?[\d.]+)\)/;

/**
 * reactflow's « fit view » control, which KIE configures with its own
 * fit options (maxZoom 1, minZoom 0.1). Clicked by the component to
 * frame the drawing after `setXml`: KIE exposes no fit-view API.
 */
export const FIT_VIEW_SELECTOR = '.react-flow__controls-fitview';

/** A node of the DRD as rendered by reactflow. */
export const NODE_SELECTOR = '.react-flow__node';

/**
 * PatternFly (deprecated) Select menus rendered INSIDE the shadow
 * root (KIE's expression-language field, font options…). Their
 * « click outside » detection listens on `document`, where a click
 * in the shadow tree is retargeted to the host: an option click
 * looked like an outside click and closed the menu before the option
 * got it. The component keeps clicks made in these menus from
 * reaching `document` (see `#keepMenuClickInside`).
 */
export const SHADOW_MENU_SELECTOR = '.pf-v5-c-select__menu';

/**
 * The editor's tabs (PatternFly Tabs, `kie-dmn-editor--tabs`), in
 * KIE's fixed order: Editor, Data types, Included models. KIE has no
 * prop to hide a tab: `hide-data-types` hides the second one by CSS,
 * and leaves it (back to the first) if it is the current one.
 */
export const EDITOR_TAB_SELECTOR =
  '.kie-dmn-editor--tabs > .pf-v5-c-tabs__list > .pf-v5-c-tabs__item:nth-child(1)';
export const DATA_TYPES_TAB_SELECTOR =
  '.kie-dmn-editor--tabs > .pf-v5-c-tabs__list > .pf-v5-c-tabs__item:nth-child(2)';
/** PatternFly's class of the current tab. */
export const CURRENT_TAB_CLASS = 'pf-m-current';

/**
 * `hide-properties-panel` hides these two pieces of the editor (the
 * toggle button and the drawer panel).
 */
export const PROPERTIES_PANEL_SELECTORS = [
  '.kie-dmn-editor--properties-panel-toggle-button',
  '.pf-v5-c-drawer__panel'
] as const;

/**
 * PatternFly floating elements portaled to `document.body`, outside
 * the shadow root: they are styled and themed by a document-level
 * sheet keyed on these classes (styles.ts). PatternFly's major
 * version is IN the class name — a PatternFly 6 KIE renames them all.
 */
export const PORTAL_ROOT_CLASSES = [
  'pf-v5-c-popover',
  'pf-v5-c-tooltip',
  'pf-v5-c-menu',
  'pf-v5-c-backdrop',
  'pf-v5-c-dropdown__menu'
] as const;

/**
 * Deep imports (`dist/…`): KIE packages publish no `exports` map, so
 * these paths are file layout, not API. The component imports them
 * statically; the sentinel re-imports each one and checks the names
 * the component uses.
 */
export const KIE_DEEP_IMPORTS = {
  '@kie-tools/dmn-editor/dist/DmnEditor': [ 'DmnEditor' ],
  '@kie-tools/dmn-editor/dist/mutations/addStandaloneNode':
    [ 'addStandaloneNode' ],
  '@kie-tools/dmn-editor/dist/diagram/nodes/NodeTypes': [ 'NODE_TYPES' ],
  '@kie-tools/dmn-editor/dist/mutations/renameNode': [ 'renameDrgElement' ],
  '@kie-tools/dmn-marshaller/dist/normalization/normalize': [ 'normalize' ]
} as const;
