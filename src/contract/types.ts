/**
 * Contract between the host page and the `<urban-dmn>` element.
 */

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
}

/** Options of `UrbanDmnApi.addReferencedNode`. */
export interface AddReferencedNodeOptions extends HostObjectRef {
  /** DMN element to create. Default: 'inputData'. */
  kind?: 'inputData' | 'knowledgeSource';
  /** Display name; defaults to the delegate, then to the key. */
  nom?: string;
  /** Position of the node on the diagram, in DRD coordinates. */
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
   * does not throw: the element renders an error message instead.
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
}
