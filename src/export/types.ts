/**
 * Export of `<urban-dmn>`, per the transverse standard « STANDARD —
 * Export des composants web urban-* » (docflow `globals`,
 * b86658f8, standard version 1). The shapes below are the
 * standard's, verbatim: a host that knows the standard drives every
 * urban-* component with the same code. Do not rename a field here
 * without a new version of the standard.
 */

/** What the component can export (`getExportCapabilities`). */
export interface ExportCapabilities {
  /** Major version of the standard implemented. */
  standard: '1';
  /** Package name and version. */
  component: { name: string; version: string };
  /** Presentation order; the first one is the default. */
  formats: ExportFormat[];
}

/** One exportable format. */
export interface ExportFormat {
  id: string;
  label: string;
  mediaType: string;
  extension: string;
  output: 'text' | 'binary';
  genres: { id: string; label: string }[];
  versions: { id: string; label: string }[];
  scope: 'view' | 'document';
  options: ExportOptionSpec[];
}

/** An option of a format, described so a host can display it. */
export interface ExportOptionSpec {
  id: string;
  label: string;
  type: 'boolean' | 'number' | 'string' | 'enum';
  default: boolean | number | string;
  values?: { id: string; label: string }[];
  min?: number;
  max?: number;
}

/** What to export (`exportDiagram`). */
export interface ExportRequest {
  format: string;
  /** Absent: first genre of the format. */
  genre?: string;
  /** Absent: first version of the format. */
  version?: string;
  /** Formats of scope 'view' only — ignored here (scope 'document'). */
  view?: string;
  /** An absent option takes its default. */
  options?: Record<string, boolean | number | string>;
}

/** The export produced. */
export interface ExportResult {
  format: string;
  genre: string;
  version: string;
  mediaType: string;
  /** Proposed file name: `[a-z0-9-]` base, extension included. */
  filename: string;
  /** string for a 'text' format, Uint8Array for a 'binary' one. */
  content: string | Uint8Array;
  view?: { id: string; label: string };
  views?: { id: string; label: string }[];
  /** What was exported and what was not, by category. */
  counts: {
    exported: Record<string, number>;
    skipped: Record<string, number>;
  };
  /** Losses and approximations; hosts rely on `code`. */
  warnings: ExportWarning[];
}

/** A loss or approximation reported with an export. */
export interface ExportWarning {
  code: string;
  message: string;
  itemId?: string;
}

/** Codes of `ExportError` (standard, §1.3). */
export type ExportErrorCode =
  | 'EXPORT_FORMAT_UNKNOWN'
  | 'EXPORT_GENRE_UNKNOWN'
  | 'EXPORT_VERSION_UNKNOWN'
  | 'EXPORT_OPTION_INVALID'
  | 'EXPORT_VIEW_UNKNOWN'
  | 'EXPORT_NO_DOCUMENT'
  | 'EXPORT_FAILED';

/**
 * Rejection of `exportDiagram`. Hosts test `name === 'ExportError'`
 * or `code`, never `instanceof` (the standard allows the class to
 * come from another package).
 */
export class ExportError extends Error {
  override readonly name = 'ExportError' as const;
  readonly code: ExportErrorCode;
  readonly detail?: { requested?: string; accepted?: string[] };

  constructor(
    code: ExportErrorCode,
    message: string,
    detail?: { requested?: string; accepted?: string[] },
    options?: { cause?: unknown }
  ) {
    super(message, options);
    this.code = code;
    this.detail = detail;
  }
}
