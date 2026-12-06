/**
 * The component's only dependency on Apache KIE INTERNALS: the DMN
 * marshaller (XML read / write), imported by a deep path (`dist/…`,
 * file layout rather than promised API). It is listed here so that
 * `test/browser/kie-sentinels.spec.js` and
 * `scripts/check-kie-deep-imports.mjs` can guard it: a KIE upgrade
 * that moves it fails with a message saying what to repair.
 *
 * Adding a new dependency on a KIE internal? Put it here AND give it
 * a sentinel.
 */

/**
 * Deep imports (`dist/…`): KIE packages publish no `exports` map, so
 * these paths are file layout, not API. The component imports them
 * statically; the sentinel re-imports each one and checks the names
 * the component uses.
 */
export const KIE_DEEP_IMPORTS = {
  // le marshaller seul (lecture / écriture du XML) : l'éditeur KIE
  // n'est plus importé depuis l'éditeur maison (epic 3cc68e1a)
  '@kie-tools/dmn-marshaller/dist/normalization/normalize': [ 'normalize' ]
} as const;
