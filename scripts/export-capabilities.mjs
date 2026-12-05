/**
 * The `static/export-capabilities.json` file of the Python package
 * (export standard, globals b86658f8, §1.1): a server announces the
 * formats without a browser. Built from the SAME source as
 * `getExportCapabilities()` (src/export/capabilities.json + package
 * name and version) so the two cannot drift; the equality is
 * checked by test/browser/export.spec.js.
 *
 * Pure function (no fs) so the browser test can import it.
 */
export function exportCapabilitiesFile(source, pkg) {
  return {
    standard: source.standard,
    component: { name: pkg.name, version: pkg.version },
    formats: source.formats
  };
}
