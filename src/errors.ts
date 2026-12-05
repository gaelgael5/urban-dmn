/**
 * Typed errors of `<urban-dmn>`.
 *
 * The CODE is the contract; the message is for humans and may change
 * in any release. A host distinguishes situations with `code` and
 * shows its own wording (Ossie-studio displays its own toasts) —
 * never by parsing `message`.
 */

/** Name of the event fired on every error (see `ErrorDetail`). */
export const ERROR_EVENT = 'urban-dmn-error';

/**
 * Stable error codes. Adding a code is a minor change; renaming or
 * removing one is a breaking change (major version).
 */
export type UrbanDmnErrorCode =
  /** `setXml` received an empty document. */
  | 'document_vide'
  /** `setXml` received something that is not a readable DMN file. */
  | 'xml_invalide'
  /** The operation needs an open model, and none is open. */
  | 'aucun_modele'
  /** The operation would modify the model, in read-only mode. */
  | 'lecture_seule'
  /** No DMN element has the given id. */
  | 'element_inconnu'
  /**
   * Only Input Data, Knowledge Sources, Decisions and BKMs carry a
   * host reference.
   */
  | 'element_non_rattachable'
  /** The property does not exist for this element nature. */
  | 'propriete_inconnue'
  /** The value is not acceptable (empty name, unknown data type…). */
  | 'valeur_invalide'
  /** The element has no shape in the diagram (nothing to style). */
  | 'element_sans_forme'
  /** The model has no decision to open. */
  | 'aucune_decision'
  /** The embedded editor did not become ready in time. */
  | 'editeur_indisponible'
  /** An internal invariant broke — a defect of the component. */
  | 'erreur_interne'
  /**
   * `exportDiagram` rejected (with an `ExportError`, export
   * standard): the standard's code is in `ErrorDetail.exportCode`.
   */
  | 'export_impossible';

/** Detail of the `urban-dmn-error` event. */
export interface ErrorDetail {
  code: UrbanDmnErrorCode;
  message: string;
  /** Public operation that failed (`setXml`, `getXml`…). */
  operation: string;
  /** For `export_impossible`: the `ExportError` code of the standard. */
  exportCode?: string;
}

/**
 * Error thrown (or rejected) by the methods of `<urban-dmn>`. Its
 * `code` is the one carried by the `urban-dmn-error` event fired
 * for the same failure.
 */
export class UrbanDmnError extends Error {
  readonly code: UrbanDmnErrorCode;
  readonly operation: string;

  constructor(code: UrbanDmnErrorCode, message: string, operation: string) {
    super(message);
    this.name = 'UrbanDmnError';
    this.code = code;
    this.operation = operation;
  }
}
