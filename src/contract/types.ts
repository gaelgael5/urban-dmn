/**
 * Contract between the host page and the `<urban-dmn>` element.
 */

/**
 * Host delegates — the extension points (reference resolution, cell
 * rendering…) arrive with a later ticket; the shape is reserved here
 * so hosts can already type their integration.
 */
export interface UrbanDmnDelegates {
  [key: string]: unknown;
}

/** Name of the event fired after each (debounced) model edit. */
export const CHANGE_EVENT = 'urban-dmn-change';

/** Public surface of the `<urban-dmn>` element. */
export interface UrbanDmnApi {
  /**
   * Opens a DMN file. Any DMN 1.0 → 1.6 XML is accepted and upgraded
   * in memory to the latest version. An empty or invalid document
   * does not throw: the element renders an error message instead.
   */
  setXml(xml: string): void;

  /**
   * Serializes the current model back to DMN XML (latest version,
   * diagram interchange included). Throws if no model is open.
   */
  getXml(): string;

  /** The DMN version of the file passed to `setXml`, if open. */
  readonly originalVersion: string | undefined;

  /** The parse error message, if the last `setXml` failed. */
  readonly lastError: string | undefined;
}
