/**
 * Contract between the host page and the `<urban-dmn>` element.
 * The frozen v1 surface is described in docs/contrat.md.
 */

import type { UrbanDmnErrorCode } from '../errors.ts';
import type {
  ExportCapabilities, ExportRequest, ExportResult
} from '../export/types.ts';

/** Functional key of a host object, unique for its type. */
export type ObjectKey = string;

/**
 * Identifier of a host object, as the component designates it
 * (since 3.1.0, same convention as urban-bpmn 0.5.0): `type/CLÉ`
 * (e.g. `application/ACME`) when the reference carries a type — two
 * objects of the same key and different types (`application/ACME`,
 * `processus/ACME`) stay two objects —, the key alone when it carries
 * none. For an element that is not attached, the DMN element id.
 * `referenceId({ cle, type })` builds it.
 */
export type ObjectId = string;

/** A host object designated by its key (and optional type). */
export interface HostObjectRef {
  cle: ObjectKey;
  type?: string;
}

/**
 * DMN natures that can carry a host reference: Input Data, Knowledge
 * Source, Decision and Business Knowledge Model (`bkm`). Decision
 * services and text annotations cannot.
 */
export type ReferencedKind = 'inputData' | 'knowledgeSource' | 'decision' | 'bkm';

/** A host object with its display name. */
export interface HostObject extends HostObjectRef {
  nom: string;
  /**
   * The host's own properties of the object (responsible, status…),
   * opaque to the component. Kept as given to `setXml`
   * (`referencedObjects`) or `refreshReferencedNames`, and handed back
   * to the `search` delegate (`SearchCandidate.objet`).
   */
  proprietes?: Record<string, unknown>;
}

/**
 * An object as the component knows it: its key, its type, its name and
 * the host's properties, when the host gave them. Same shape as in the
 * other urban-* components. For an element that is not attached
 * (`SearchCandidate.rattache` false), `cle` is the DMN element id, and
 * there is no `type` nor `proprietes`.
 */
export interface CartographyObject extends HostObjectRef {
  nom?: string;
  proprietes?: Record<string, unknown>;
  /**
   * Source and target of a relation. Never set by urban-dmn: the DMN
   * requirements (links) are not cartography objects and are not
   * candidates; kept for the shared shape.
   */
  source?: ObjectKey;
  cible?: ObjectKey;
}

/** An object found by `UrbanDmnApi.search`. */
export interface ObjectMatch {
  /**
   * Key of the cartography object the element is attached to
   * (`urban:reference`), otherwise the id of the DMN element (same
   * rule as urban-bpmn). Accepted as is by `select`. Two objects of
   * the same key and different types have the same `cle`: tell them
   * apart by `id`.
   */
  cle: ObjectKey;
  /**
   * Identifier of the object (since 3.1.0, see {@link ObjectId}):
   * `type/CLÉ` for an element attached to a typed reference, the key
   * alone for a reference without type, the DMN element id for an
   * element that is not attached. One result per `id`. Accepted as is
   * by `select` and by the answer of the `search` delegate.
   */
  id: ObjectId;
  /** Its drawn name, or the key when the element has no name. */
  libelle: string;
}

/** An object offered to the `search` delegate. */
export interface SearchCandidate extends ObjectMatch {
  /** Verdict of the component's own search: its label contains the text. */
  trouve: boolean;
  /**
   * True when the element carries an `urban:reference`: `cle` is then
   * the key of a cartography object; false when `cle` is the DMN
   * element id. Says it explicitly: neither the shape of the key nor
   * the absence of `objet.type` (optional for an attached element)
   * tells it.
   */
  rattache: boolean;
  /**
   * Live data of the object: the reference read from the file, plus
   * what the host gave last for it (`referencedObjects` of `setXml`,
   * `refreshReferencedNames`). For an unattached element, only its id
   * (`cle`) and name. A copy: changing it changes nothing.
   */
  objet: CartographyObject;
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
    ref: HostObjectRef & { kind: ReferencedKind }
  ): UrbanDmnNodeStyle | undefined;

  /**
   * Attach-after-the-fact (same philosophy as urban-bpmn): called
   * when the user activates the « Rattacher » command on a selected
   * Input Data, Knowledge Source, Decision or BKM. The host opens its own object
   * chooser and resolves with the chosen object, or null to change
   * nothing. The component then sets (or replaces) the element's
   * reference and renames it. The command only exists when this
   * delegate is provided, and never in read-only mode.
   */
  attach?(context: AttachContext): Promise<HostObject | null>
    | HostObject | null;

  /**
   * Takes over `search(texte)`, to filter on what the component does
   * not know (host properties, linked objects…). Called once per
   * search with EVERY searched element, attached or not (see
   * `SearchCandidate.rattache`): first those the component found
   * (`trouve: true`), in the order it would return them, then the
   * others by label then key. Returns the objects to keep, in the
   * wanted order: identifiers as in `id` (since 3.1.0), or keys as in
   * `cle` — a key alone keeps every candidate of that key, whatever
   * its type; unknown keys and duplicates are ignored. A rejection
   * rejects `search`; anything but an array of strings rejects it with
   * a `TypeError`.
   */
  search?(texte: string, candidats: SearchCandidate[]):
    Promise<Array<ObjectId | ObjectKey>> | Array<ObjectId | ObjectKey>;
}

/** What the `attach` delegate receives. */
export interface AttachContext {
  elementId: string;
  kind: ReferencedKind;
  /** The element's current reference, if it already has one. */
  reference?: HostObjectRef;
}

/** Options of `UrbanDmnApi.addReferencedNode`. */
export interface AddReferencedNodeOptions extends HostObjectRef {
  /**
   * DMN element to create. Default: 'inputData'. A `decision` or a
   * `bkm` is created like from the editor's palette (no expression
   * yet: the user picks one when opening it).
   */
  kind?: ReferencedKind;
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

/**
 * Editable property of a diagram element (`UrbanDmnApi`
 * property API). Which ones an element has depends on its nature:
 * see `ElementProperties.champs`.
 */
export type ElementPropertyName =
  | 'nom' | 'description' | 'typeDonnee' | 'question'
  | 'reponsesAdmises' | 'typeSource' | 'emplacement' | 'texte';

/** Properties of a diagram element, as read by the host. */
export interface ElementProperties {
  elementId: string;
  /** DMN nature, as in `SelectedElement.nature`. */
  nature: string;
  /** The properties this nature has, in display order. */
  champs: ElementPropertyName[];
  nom?: string;
  description?: string;
  /** Data type (`typeRef`): Input Data, Decision, BKM, Decision service. */
  typeDonnee?: string;
  /** Decision only. */
  question?: string;
  /** Decision only (`allowedAnswers`). */
  reponsesAdmises?: string;
  /** Knowledge Source only (`type`). */
  typeSource?: string;
  /** Knowledge Source only (`locationURI`). */
  emplacement?: string;
  /** Text annotation only. */
  texte?: string;
  /** The host reference carried by the element, if any. */
  reference?: HostObjectRef;
}

/** Partial write: only the named properties change. */
export type ElementPropertiesPatch = Partial<Record<ElementPropertyName, string>>;

/** Global properties of the model. */
export interface ModelProperties {
  nom: string;
  description: string;
  /**
   * Expression language URI, as written in the file; undefined when
   * the file does not say (the norm then means FEEL).
   */
  langageExpression?: string;
  /** Readable label of `langageExpression` (« FEEL », « B-FEEL », else the URI). */
  langageExpressionLibelle: string;
  espaceDeNoms: string;
}

/** Partial write of the model properties. */
export type ModelPropertiesPatch = Partial<Pick<ModelProperties,
  'nom' | 'description' | 'langageExpression' | 'espaceDeNoms'>>;

/** Values a host can offer in lists rather than free fields. */
export interface PropertyChoices {
  /** Data types: FEEL built-in types, then the model's own types. */
  typesDeDonnee: Array<{ id: string; libelle: string; origine: 'feel' | 'modele' }>;
  /** Expression languages, readable label and the URI written in the file. */
  langagesExpression: Array<{ libelle: string; uri: string }>;
}

/** A decision of the model (`UrbanDmnApi.decisions`). */
export interface DecisionEntry {
  /** Id of the decision — accepted as is by `openDecisionTable`. */
  elementId: string;
  /** Current display name. */
  nom: string;
  /** True when its expression is a decision table. */
  aTable: boolean;
}

/** Options of `UrbanDmnApi.setXml`. */
export interface SetXmlOptions {
  /**
   * Host objects already referenced by the file: their names
   * replace the displayed names of the attached elements (the host
   * is the source of truth for names). Matched by type and key, as
   * `refreshReferencedNames` does: pass the `type` of each object.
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
   * Read-only mode: the same editor, locked. Navigation, zoom,
   * selection and opening the decision table keep working; nothing
   * can be modified, the mutation APIs refuse with a clear error,
   * and no `urban-dmn-change` is emitted. Also settable with the
   * `readonly` attribute; the toggle takes effect immediately.
   */
  readOnly: boolean;

  /**
   * Creates an Input Data (default), Knowledge Source, Decision or BKM
   * (`options.kind`) attached to a host object: the element carries the object's key as an
   * `<urban:reference>` extension, which survives save and reopen.
   * The name (`nom`, else `resolveObjectName`, else the key) is made a
   * valid FEEL name first (`toFeelName`, since 3.3.0).
   * Returns the id of the created DMN element.
   */
  addReferencedNode(options: AddReferencedNodeOptions): string;

  /** Every host reference carried by the open model. */
  references(): ReferenceEntry[];

  /**
   * Sets (or replaces) the host reference of an EXISTING Input Data,
   * Knowledge Source, Decision or BKM (`ReferencedKind`) — the
   * programmatic face of the « Rattacher » command. Renames the
   * element when `nom` is given, made a valid FEEL name first
   * (`toFeelName`, since 3.3.0). One reference at most per element.
   * Throws `element_non_rattachable` for any other element (decision
   * service, text annotation), `element_inconnu`, `lecture_seule`.
   */
  setElementReference(
    elementId: string, objet: HostObjectRef & { nom?: string }): void;

  /**
   * The current diagram as an SVG image (the gallery thumbnail),
   * produced by the embedded editor. Rejects when no model is open.
   */
  getDiagramSvg(): Promise<string>;

  /**
   * Recentres the diagram in the view and adjusts the zoom so the whole
   * drawing is visible and readable (enlarged up to 200 %). No effect
   * while the decision table is shown. Throws `aucun_modele` when no
   * model is open.
   */
  fit(): void;

  /**
   * A light summary of the open model, for gallery cards — the host
   * never parses DMN itself. Throws when no model is open.
   */
  getSummary(): UrbanDmnSummary;

  /**
   * What the component can export, per the urban-* export standard
   * (svg and png of the DRD or of one decision table, dmn XML). Static: answers before any
   * `setXml`, even on an element never attached to the page.
   */
  getExportCapabilities(): Promise<ExportCapabilities>;

  /**
   * Produces an export from the MODEL (not from the displayed
   * editor): works on a hidden, off-screen or never-attached
   * element. Genre `decision-table` (svg, png): the picture of the
   * decision table whose decision id is given in option `decision`
   * (empty: the first table); an id without table rejects with
   * `EXPORT_VIEW_UNKNOWN`. Rejects with an `ExportError` (standard codes) and
   * fires `urban-dmn-error` with code `export_impossible`.
   */
  exportDiagram(request: ExportRequest): Promise<ExportResult>;

  /**
   * The decisions of the open model, in model order — drawn or not
   * (a decision without a shape is listed too). Reflects the current
   * model, saved or not. Lets the host ask which table to open.
   */
  decisions(): DecisionEntry[];

  /**
   * The elements drawn on the diagram (decisions, input data, BKM,
   * knowledge sources, decision services), attached to a cartography
   * object or not, whose label contains `texte`, ignoring case and
   * accents. Annotations, links and undrawn elements are left out.
   * Key: the cartography object's key for an attached element, else
   * the DMN element id; when an unattached element's id equals the key
   * of a placed cartography object, the object wins and that element
   * is not listed. One entry per object (`id`: type and key), even
   * when drawn several times (the first shape gives the label); two
   * objects of the same key and different types are two entries.
   * Label: the drawn name, or the
   * key when the element has no name. Order: labels starting with the
   * text first, then the others; within each group by label (French
   * collation, numeric), then key, then `id`. A blank text lists every searched
   * element; no model open: an empty list. The `search` delegate, when
   * given, decides the result. Reads only: no change, no event.
   * Rejects with a `TypeError` when `texte` is not a string.
   */
  search(texte: string): Promise<ObjectMatch[]>;

  /**
   * Selects every shape of the cartography object `cle` on the
   * diagram — an identifier `type/CLÉ` (`ObjectMatch.id`, since 3.1.0)
   * designates the object of that type and key; a key alone, every
   * object of that key, whatever its type —, or, when no shape carries
   * it, the shapes of the
   * element whose DMN id is `cle`, attached or not (returning to the
   * diagram first if a decision table is shown) and scrolls it into the view without changing the zoom.
   * Emits `urban-dmn-selection` when the selection changes, like a
   * click. Allowed read-only. Returns false, changing nothing, when no
   * drawn element matches `cle` or no model is open.
   */
  select(cle: ObjectId | ObjectKey): boolean;

  /**
   * Reads the properties of a diagram element (by id): which
   * properties its nature has (`champs`) and their values. Throws
   * `element_inconnu`.
   */
  getElementProperties(elementId: string): ElementProperties;

  /**
   * Writes some properties of an element; the others are kept.
   * Returns true when the model changed (one `urban-dmn-change`),
   * false when every value was already in place (no event). A
   * rename does NOT rewrite the expressions that cite the element
   * (they are free text that describes; nothing is executed): only
   * the element's variable, its expression label and the decision
   * table input columns whose expression is exactly the old name
   * follow, like a rename in the editor. Throws `element_inconnu`,
   * `propriete_inconnue` (not a property of this nature),
   * `valeur_invalide` (empty name, unknown data type…),
   * `lecture_seule` — nothing is written then.
   */
  setElementProperties(elementId: string, patch: ElementPropertiesPatch): boolean;

  /** Reads the global properties of the model. */
  getModelProperties(): ModelProperties;

  /** Writes some global properties of the model (same rules). */
  setModelProperties(patch: ModelPropertiesPatch): boolean;

  /** The values to offer for data types and expression languages. */
  getPropertyChoices(): PropertyChoices;

  /**
   * Renames the elements attached to the given host objects —
   * same effect as the `referencedObjects` option of `setXml`,
   * for later updates. Returns the number of elements renamed.
   * An element takes the name of the object of the same type and key;
   * when its reference or the object has no type, of the object of
   * the same key, provided that key designates only one of them
   * (since 3.1.0; the key alone before). Names are made valid FEEL
   * names (`toFeelName`, since 3.3.0): a corrected name already in
   * place is not counted, and fires no change.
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
   * the diagram. Read-only: a style with `traitStyle` alone is
   * applied (presentation, no `urban-dmn-change`, nothing written);
   * any color (`fond`, `trait`, `police`) is refused with
   * `lecture_seule`, and nothing of that style is applied.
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
