/**
 * Contract between the host page and the `<urban-dmn>` element.
 * The frozen v1 surface is described in docs/contrat.md.
 */

import type { UrbanDmnErrorCode } from '../errors.ts';
import type {
  ExportCapabilities, ExportRequest, ExportResult
} from '../export/types.ts';

/** Functional key of a host object. */
export type ObjectKey = string;

/** A host object designated by its key (and optional type). */
export interface HostObjectRef {
  cle: ObjectKey;
  type?: string;
}

/** A host object with its display name. */
export interface HostObject extends HostObjectRef {
  nom: string;
}

/**
 * Per-node style. Colors travel IN THE DMN FILE (standard DMNDI
 * shape style) and survive save/reopen in any compliant tool. The
 * stroke style (`traitStyle`) is NOT part of the DMN standard: it
 * is presentation-only, applied by the component and reset when a
 * new file is opened.
 */
export interface UrbanDmnNodeStyle {
  /** Fill color, `#rrggbb`. */
  fond?: string;
  /** Stroke color, `#rrggbb`. */
  trait?: string;
  /** Font color, `#rrggbb`. */
  police?: string;
  /** Stroke pattern — presentation only, not saved in the file. */
  traitStyle?: 'solid' | 'dashed' | 'dotted';
}

/**
 * Host delegates: functions the editor calls back into the host
 * page. Same philosophy as urban-bpmn — the editor knows nothing of
 * the host's catalog; the host provides it.
 */
export interface UrbanDmnDelegates {
  /**
   * Called when a referenced node is created without an explicit
   * name: returns the display name of the host object. Returning
   * undefined falls back to the object key.
   */
  resolveObjectName?(ref: HostObjectRef): string | undefined;

  /**
   * Called when a referenced node is created: returns the style the
   * node is born with, by host semantics (object type…). Returning
   * undefined leaves the stock appearance.
   */
  resolveNodeStyle?(
    ref: HostObjectRef & { kind: 'inputData' | 'knowledgeSource' }
  ): UrbanDmnNodeStyle | undefined;

  /**
   * Attach-after-the-fact (same philosophy as urban-bpmn): called
   * when the user activates the « Rattacher » command on a selected
   * Input Data or Knowledge Source. The host opens its own object
   * chooser and resolves with the chosen object, or null to change
   * nothing. The component then sets (or replaces) the element's
   * reference and renames it. The command only exists when this
   * delegate is provided, and never in read-only mode.
   */
  attach?(context: AttachContext): Promise<HostObject | null>
    | HostObject | null;
}

/** What the `attach` delegate receives. */
export interface AttachContext {
  elementId: string;
  kind: 'inputData' | 'knowledgeSource';
  /** The element's current reference, if it already has one. */
  reference?: HostObjectRef;
}

/** Options of `UrbanDmnApi.addReferencedNode`. */
export interface AddReferencedNodeOptions extends HostObjectRef {
  /** DMN element to create. Default: 'inputData'. */
  kind?: 'inputData' | 'knowledgeSource';
  /** Display name; defaults to the delegate, then to the key. */
  nom?: string;
  /**
   * Position of the node (top-left corner) on the diagram, in DRD
   * coordinates. Default: centred in the visible part of the
   * diagram — (80, 80) when the diagram is not displayed.
   */
  position?: { x: number; y: number };
  /**
   * Style the node is born with; defaults to the
   * `resolveNodeStyle` delegate, then to the stock appearance.
   */
  style?: UrbanDmnNodeStyle;
}

/** Summary of the open model (`UrbanDmnApi.getSummary`). */
export interface UrbanDmnSummary {
  decisions: number;
  donneesEntree: number;
  sourcesAutorite: number;
  bkm: number;
  references: ReferenceEntry[];
}

/** A reference as reported by `UrbanDmnApi.references`. */
export interface ReferenceEntry extends HostObjectRef {
  /** Id of the DMN element carrying the reference. */
  elementId: string;
  /** Current display name of that element. */
  nom: string;
}

/** Name of the event fired after each (debounced) model edit. */
export const CHANGE_EVENT = 'urban-dmn-change';

/**
 * Name of the event fired when the diagram selection changes. Its
 * detail is `{ selection: SelectedElement[] }`; an empty list is a
 * deselection. The host feeds its own property grid from it.
 */
export const SELECTION_EVENT = 'urban-dmn-selection';

/**
 * Name of the event fired whenever the displayed view changes —
 * whatever the origin (host method, or a gesture inside the editor
 * such as « Back to Diagram »). Its detail is a `ViewDetail`. View
 * changes never emit `urban-dmn-change`, which stays reserved for
 * model modifications.
 */
export const VIEW_EVENT = 'urban-dmn-view';

/** Detail of the `urban-dmn-view` event. */
export type ViewDetail =
  | { vue: 'schema' }
  | { vue: 'table'; decisionId: string };

/** One selected diagram element, as reported to the host. */
export interface SelectedElement {
  elementId: string;
  /** DMN nature: decision, inputData, knowledgeSource, bkm… */
  nature: string;
  nom: string;
  /** The host reference carried by the element, if any. */
  reference?: HostObjectRef;
}

/** Options of `UrbanDmnApi.setXml`. */
export interface SetXmlOptions {
  /**
   * Host objects already referenced by the file: their names
   * replace the displayed names of the attached elements (the host
   * is the source of truth for names).
   */
  referencedObjects?: ReadonlyArray<HostObject>;
}

/** Public surface of the `<urban-dmn>` element. */
export interface UrbanDmnApi {
  /**
   * Opens a DMN file. Any DMN 1.0 → 1.6 XML is accepted and upgraded
   * in memory to the latest version. An empty or invalid document
   * does not throw: the element renders an error message instead,
   * fires `urban-dmn-error` (`document_vide` / `xml_invalide`) and
   * exposes the failure in `lastError` / `lastErrorCode`.
   */
  setXml(xml: string, options?: SetXmlOptions): void;

  /** Host delegates (see `UrbanDmnDelegates`). */
  delegates: UrbanDmnDelegates;

  /** The diagram elements currently selected. */
  readonly selection: SelectedElement[];

  /**
   * Hides the editor's own properties panel (button and drawer):
   * the host's property grid is then the only one. Also settable
   * with the `hide-properties-panel` attribute.
   */
  hidePropertiesPanel: boolean;

  /**
   * Read-only mode: the same editor, locked. Navigation, zoom,
   * selection and opening the decision table keep working; nothing
   * can be modified, the mutation APIs refuse with a clear error,
   * and no `urban-dmn-change` is emitted. Also settable with the
   * `readonly` attribute; the toggle takes effect immediately.
   */
  readOnly: boolean;

  /**
   * Creates an Input Data (or Knowledge Source) attached to a host
   * object: the element carries the object's key as an
   * `<urban:reference>` extension, which survives save and reopen.
   * Returns the id of the created DMN element.
   */
  addReferencedNode(options: AddReferencedNodeOptions): string;

  /** Every host reference carried by the open model. */
  references(): ReferenceEntry[];

  /**
   * Sets (or replaces) the host reference of an EXISTING Input Data
   * or Knowledge Source — the programmatic face of the « Rattacher »
   * command. Renames the element when `nom` is given. One reference
   * at most per element.
   */
  setElementReference(
    elementId: string, objet: HostObjectRef & { nom?: string }): void;

  /**
   * The current diagram as an SVG image (the gallery thumbnail),
   * produced by the embedded editor. Rejects when no model is open.
   */
  getDiagramSvg(): Promise<string>;

  /**
   * A light summary of the open model, for gallery cards — the host
   * never parses DMN itself. Throws when no model is open.
   */
  getSummary(): UrbanDmnSummary;

  /**
   * What the component can export, per the urban-* export standard
   * (svg and png of the DRD, dmn XML). Static: answers before any
   * `setXml`, even on an element never attached to the page.
   */
  getExportCapabilities(): Promise<ExportCapabilities>;

  /**
   * Produces an export from the MODEL (not from the displayed
   * editor): works on a hidden, off-screen or never-attached
   * element. Rejects with an `ExportError` (standard codes) and
   * fires `urban-dmn-error` with code `export_impossible`.
   */
  exportDiagram(request: ExportRequest): Promise<ExportResult>;

  /**
   * Renames the elements attached to the given host objects —
   * same effect as the `referencedObjects` option of `setXml`,
   * for later updates. Returns the number of elements renamed.
   */
  refreshReferencedNames(objects: ReadonlyArray<HostObject>): number;

  /**
   * Serializes the current model back to DMN XML (latest version,
   * diagram interchange included). Throws if no model is open.
   */
  getXml(): string;

  /**
   * Sets (merges) the style of a diagram node. Colors are written
   * into the DMNDI style of the node's shape — they travel in the
   * file; `traitStyle` is presentation-only. A partial style only
   * touches what it names. Throws if the element has no shape in
   * the diagram.
   */
  setNodeStyle(elementId: string, style: UrbanDmnNodeStyle): void;

  /** The current style of a diagram node. */
  getNodeStyle(elementId: string): UrbanDmnNodeStyle;

  /**
   * Opens the boxed expression (decision table…) of a decision —
   * defaults to the model's first decision. Resolves with the id of
   * the opened node.
   */
  openDecisionTable(nodeId?: string): Promise<string>;

  /** Returns to the diagram view. */
  closeDecisionTable(): void;

  /** Id of the decision whose boxed expression is open, if any. */
  readonly openedDecisionId: string | undefined;

  /** The DMN version of the file passed to `setXml`, if open. */
  readonly originalVersion: string | undefined;

  /** The parse error message, if the last `setXml` failed. */
  readonly lastError: string | undefined;

  /** The error code, if the last `setXml` failed. */
  readonly lastErrorCode: UrbanDmnErrorCode | undefined;
}
