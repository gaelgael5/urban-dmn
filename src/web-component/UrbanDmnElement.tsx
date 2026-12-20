import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  getMarshaller,
  type DmnLatestModel,
  type DmnMarshaller
} from '@kie-tools/dmn-marshaller';
import {
  normalize, type Normalized
} from '@kie-tools/dmn-marshaller/dist/normalization/normalize';
import {
  CHANGE_EVENT,
  SELECTION_EVENT,
  VIEW_EVENT,
  type SelectedElement,
  type AddReferencedNodeOptions,
  type DecisionEntry,
  type CartographyObject,
  type ObjectId,
  type ObjectKey,
  type ObjectMatch,
  type SearchCandidate,
  type ElementProperties,
  type ElementPropertiesPatch,
  type ModelProperties,
  type ModelPropertiesPatch,
  type PropertyChoices,
  type HostObject,
  type ReferenceEntry,
  type ReferencedKind,
  type SetXmlOptions,
  type UrbanDmnApi,
  type UrbanDmnDelegates,
  type UrbanDmnNodeStyle,
  type UrbanDmnSummary
} from '../contract/types.ts';
import {
  ERROR_EVENT,
  UrbanDmnError,
  type ErrorDetail,
  type UrbanDmnErrorCode
} from '../errors.ts';
import { DrdView, type DrdEditHandlers, type DrdViewApi } from '../drd/DrdView.tsx';
import {
  addNode, connect, deleteItems, materialize, renameElement, setNodeBounds
} from '../drd/mutations.ts';
import { nodeSizeOf, readDiagram } from '../drd/diagram.ts';
import { TableView } from '../table/TableView.tsx';
import { applyTableEdit, createTable, type TableEdit } from '../table/table.ts';
import type { Box } from '../drd/shapes.ts';
import { renderDrdSvg } from '../export/drd-svg.ts';
import {
  findReferenced, listReferences, referenceId, referenceOf, refreshNames,
  setReferenceOn
} from '../references.ts';
import {
  applyElement, applyModel, choices, diffElement, diffModel,
  PropertyError, readElement, readModel
} from '../properties.ts';
import {
  dmndiStyleOf, setDmndiStyleOn, shapeOf
} from '../node-style.ts';
import { componentStyleSheet } from './styles.ts';
import {
  exportCapabilities, produceExport, resolveRequest
} from '../export/export.ts';
import {
  ExportError,
  type ExportCapabilities,
  type ExportRequest,
  type ExportResult
} from '../export/types.ts';
import { toFeelName } from '../feel-name.ts';
import { uuid } from '../ids.ts';

/** Casse et accents ignorés : « categorie » trouve « Catégorie client ». */
function foldForSearch(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().trim();
}

/**
 * Ordre de search : libellé en collation française numérique (« V2 »
 * avant « V10 »), puis clé pour départager deux libellés égaux — le
 * même ordre que les autres composants urban-* —, puis identifiant
 * pour deux objets de même clé et de types différents.
 */
const SEARCH_COLLATOR = new Intl.Collator('fr', { numeric: true });
const byCode = (a: string, b: string): number => a < b ? -1 : a > b ? 1 : 0;
function byLabelThenKey(a: ObjectMatch, b: ObjectMatch): number {
  return SEARCH_COLLATOR.compare(a.libelle, b.libelle)
    || byCode(a.cle, b.cle) || byCode(a.id, b.id);
}

/**
 * Copie profonde des propriétés de l'hôte : ni l'hôte qui modifie son
 * objet, ni un délégué qui modifie son candidat, ne touchent ce que
 * le composant garde. Repli sur une copie de surface pour des valeurs
 * que structuredClone refuse (fonctions…) : la recherche ne doit pas
 * échouer pour une donnée que le composant n'interprète pas.
 */
function copyOf(value: Record<string, unknown>): Record<string, unknown> {
  try {
    return structuredClone(value);
  } catch {
    return { ...value };
  }
}

/** Un objet carto placé sur le schéma, tel que search le voit. */
interface PlacedObject extends ObjectMatch {
  /** Porte une `urban:reference` : `cle` est celle de l'objet carto. */
  rattache: boolean;
  /** Type porté par la référence du fichier (rattaché seulement). */
  type?: string;
}

/**
 * La nature rattachable (vocabulaire du contrat) d'une nature DMN,
 * ou null. `bkm` est le nom court du contrat ; le fichier dit
 * `businessKnowledgeModel`.
 */

function referencedKindOf(nature: string): ReferencedKind | null {
  switch (nature) {
  case 'inputData': return 'inputData';
  case 'knowledgeSource': return 'knowledgeSource';
  case 'decision': return 'decision';
  case 'businessKnowledgeModel': return 'bkm';
  default: return null;
  }
}

/** La nature DMN créée pour chaque `kind` du contrat. */
const NATURE_OF_KIND: Record<ReferencedKind, string> = {
  inputData: 'inputData',
  knowledgeSource: 'knowledgeSource',
  decision: 'decision',
  bkm: 'businessKnowledgeModel'
};

type State =
  | { kind: 'empty' }
  | { kind: 'error'; code: UrbanDmnErrorCode; message: string }
  | {
      kind: 'open';
      marshaller: DmnMarshaller<'latest'>;
      model: Normalized<DmnLatestModel>;
    };

function View(props: {
  state: State;
  readOnly: boolean;
  attachLabel: string | null;
  onAttach: () => void;
  strokeStyles: ReadonlyMap<string, 'dashed' | 'dotted'>;
  fitKey: number;
  onSelectionChange: (ids: string[]) => void;
  requestedSelection: { ids: readonly string[]; seq: number } | null;
  viewApi: React.MutableRefObject<DrdViewApi | null>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  openedDecision: any | null;
  onCloseTable: () => void;
  onOpenTable: (id: string) => void;
  onCreateTable: () => void;
  onTableEdit: (edit: TableEdit) => void;
  edit: DrdEditHandlers;
  history: { canUndo: boolean; canRedo: boolean; undo(): void; redo(): void };
}) {
  const { state } = props;

  if (state.kind === 'empty') {
    return (
      <div className="urban-dmn-message">
        Aucun fichier DMN ouvert. Appeler <code>setXml(xml)</code> sur
        l'élément <code>&lt;urban-dmn&gt;</code>.
      </div>
    );
  }

  if (state.kind === 'error') {
    return (
      <div className="urban-dmn-error" role="alert">
        <strong>Ce fichier DMN ne peut pas être ouvert.</strong>
        <div>{state.message}</div>
      </div>
    );
  }

  return (
    <>
      {/* le schéma reste monté quand la table est ouverte : on y
        * revient avec la même vue (déplacement, zoom) */}
      <div className="urban-dmn-editor-layer"
        hidden={props.openedDecision !== null}>
        <DrdView
          definitions={state.model.definitions}
          strokeStyles={props.strokeStyles}
          fitKey={props.fitKey}
          onSelectionChange={props.onSelectionChange}
          requestedSelection={props.requestedSelection}
          apiRef={props.viewApi}
          readOnly={props.readOnly}
          onOpenTable={props.onOpenTable}
          {...props.edit}
        />
      </div>
      {props.openedDecision !== null && (
        <TableView
          decision={props.openedDecision}
          readOnly={props.readOnly}
          onClose={props.onCloseTable}
          onCreateTable={props.onCreateTable}
          onEdit={props.onTableEdit}
        />
      )}
      {!props.readOnly && (
        <div className="urban-dmn-history" role="group" aria-label="Historique">
          <button type="button" className="urban-dmn-undo" title="Annuler (Ctrl+Z)"
            aria-label="Annuler" disabled={!props.history.canUndo}
            onClick={props.history.undo}>↶</button>
          <button type="button" className="urban-dmn-redo" title="Rétablir (Ctrl+Y)"
            aria-label="Rétablir" disabled={!props.history.canRedo}
            onClick={props.history.redo}>↷</button>
        </div>
      )}
      {props.attachLabel !== null && props.openedDecision === null && (
        <div className="urban-dmn-attach-bar">
          <button type="button" onClick={props.onAttach}>
            Rattacher «&nbsp;{props.attachLabel}&nbsp;»…
          </button>
        </div>
      )}
    </>
  );
}

/**
 * `<urban-dmn>` — DMN decision editor: the decision requirements
 * diagram (DRD) and the decision table, drawn by the component itself
 * (no Apache KIE since the epic « Éditeur DMN maison »).
 *
 * The editor renders in a shadow root: its stylesheet is adopted
 * there and does not touch the host page, and the host page's styles
 * do not reach the editor. Theming goes through
 * `--urban-dmn-*` CSS variables set on the element (see
 * `themes.ts`), which inherit into the shadow tree.
 */
export class UrbanDmnElement extends HTMLElement implements UrbanDmnApi {
  #shadow: ShadowRoot;
  #container: HTMLDivElement;
  #root: Root | null = null;
  #state: State = { kind: 'empty' };
  #delegates: UrbanDmnDelegates = {};
  #viewApi: React.MutableRefObject<DrdViewApi | null> = { current: null };
  #openedNodeId: string | undefined;
  /** Styles de trait (présentation seule, hors fichier). */
  #strokeStyles: ReadonlyMap<string, 'dashed' | 'dotted'> = new Map();
  #selectedIds: string[] = [];
  #readOnly = false;
  /** Incrémenté à chaque `setXml` réussi : la vue se cadre sur le dessin. */
  #fitKey = 0;
  #requestedSelection: { ids: readonly string[]; seq: number } | null = null;
  /**
   * Derniers objets donnés par l'hôte (`referencedObjects`,
   * `refreshReferencedNames`), par identifiant `type/CLÉ` : ce que le
   * délégué search reçoit dans `objet`, retrouvé par type et clé
   * (`findReferenced`). Le composant ne les interprète pas.
   */
  #hostObjects = new Map<ObjectId, HostObject>();

  constructor() {
    super();
    this.#shadow = this.attachShadow({ mode: 'open' });
    this.#container = document.createElement('div');
    this.#container.className = 'urban-dmn-container';
    this.#container.addEventListener('keydown', this.#onKeyDown);
    this.#shadow.appendChild(this.#container);

    this.#shadow.adoptedStyleSheets = [ componentStyleSheet() ];
  }

  static get observedAttributes(): string[] {
    return [ 'readonly' ];
  }

  attributeChangedCallback(name: string): void {
    if (name === 'readonly') {
      this.readOnly = this.hasAttribute('readonly');
    }
  }

  /**
   * Lecture seule : le même éditeur, verrouillé. On navigue, on
   * zoome, on ouvre la table, on sélectionne — rien ne se modifie,
   * les API de modification refusent, aucun `urban-dmn-change`
   * n'est émis. Bascule prise en compte immédiatement.
   */
  get readOnly(): boolean {
    return this.#readOnly;
  }

  set readOnly(value: boolean) {
    const next = Boolean(value);
    if (next === this.#readOnly) {
      return;
    }
    this.#readOnly = next;
    this.#render();
  }

  connectedCallback(): void {
    if (!this.#root) {
      this.#root = createRoot(this.#container);
    }
    this.#render();
  }

  disconnectedCallback(): void {
    this.#root?.unmount();
    this.#root = null;
  }

  setXml(xml: string, options?: SetXmlOptions): void {
    // contrat historique : setXml ne lève JAMAIS — un document
    // illisible s'affiche en message dans le composant. L'erreur est
    // donc seulement signalée (événement + lastErrorCode), pas levée.
    let failure: { code: UrbanDmnErrorCode; message: string } | null = null;
    if (!xml || xml.trim() === '') {
      failure = { code: 'document_vide', message: 'The document is empty.' };
    } else {
      try {
        const marshaller = getMarshaller(xml, { upgradeTo: 'latest' });
        const model = normalize(marshaller.parser.parse());
        if (options?.referencedObjects?.length) {
          refreshNames(model.definitions, options.referencedObjects);
        }
        this.#state = { kind: 'open', marshaller, model };
        // les objets de l'hôte décrivent CE document : ceux du précédent
        // ne doivent pas fuir dans les candidats de search
        this.#hostObjects = new Map();
        this.#rememberHostObjects(options?.referencedObjects ?? []);
        // les styles de trait, la sélection et la table ouverte
        // appartiennent au document précédent
        this.#strokeStyles = new Map();
        this.#selectedIds = [];
        // sinon la vue neuve rejouerait au montage la sélection demandée
        // sur l'ancien document
        this.#requestedSelection = null;
        // on n'annule pas l'ouverture d'un fichier
        this.#undoStack = [];
        this.#redoStack = [];
        this.#setOpenedNode(undefined);
        this.#fitKey += 1;
      } catch (error) {
        failure = {
          code: 'xml_invalide',
          message: error instanceof Error ? error.message : String(error)
        };
      }
    }
    if (failure) {
      this.#state = { kind: 'error', ...failure };
    }
    this.#render();
    if (failure) {
      this.#emitError(failure.code, failure.message, 'setXml');
    }
  }

  getXml(): string {
    const state = this.#openState('getXml');
    return state.marshaller.builder.build(state.model);
  }

  /** Les éléments du schéma actuellement sélectionnés. */
  get selection(): SelectedElement[] {
    if (this.#state.kind !== 'open') {
      return [];
    }
    const definitions = this.#state.model.definitions;
    const out: SelectedElement[] = [];
    for (const elementId of this.#selectedIds) {
      const pools = [
        ...(definitions.drgElement ?? []),
        ...(definitions.artifact ?? [])
      ];
      const element = pools.find(
        (e) => e['@_id'] === elementId);
      out.push({
        elementId,
        nature: String(element?.__$$element ?? 'unknown'),
        nom: String(
          (element && '@_name' in element ? element['@_name'] : '')
          ?? ''),
        reference: element
          ? referenceOf(definitions, element) ?? undefined
          : undefined
      });
    }
    return out;
  }

  #onSelectionChange = (ids: string[]): void => {
    if (ids.slice().sort().join('|') === this.#selectedIds.slice().sort().join('|')) {
      return;
    }
    this.#selectedIds = ids;
    const selection = this.selection;
    this.#render();
    this.dispatchEvent(new CustomEvent(SELECTION_EVENT, {
      detail: { selection }
    }));
  };

  /**
   * L'élément rattachable visé par la commande « Rattacher » : un
   * seul élément rattachable sélectionné (Input Data, Knowledge
   * Source, Decision, BKM), un délégué `attach` fourni, et pas de
   * lecture seule.
   */
  #attachCandidate(): SelectedElement | null {
    if (this.#readOnly || !this.#delegates.attach) {
      return null;
    }
    const selection = this.selection;
    if (selection.length !== 1) {
      return null;
    }
    const candidate = selection[0];
    return referencedKindOf(candidate.nature) ? candidate : null;
  }

  #onAttach = (): void => {
    const candidate = this.#attachCandidate();
    if (!candidate) {
      return;
    }
    void (async () => {
      try {
        const objet = await this.#delegates.attach?.({
          elementId: candidate.elementId,
          kind: referencedKindOf(candidate.nature) as ReferencedKind,
          reference: candidate.reference
        });
        if (objet) {
          this.setElementReference(candidate.elementId, objet);
        }
      } catch {
        // l'hôte a annulé ou son délégué a échoué : rien ne change, et
        // c'est à l'hôte de le dire (c'est SA fenêtre de choix). Un
        // échec du composant lui-même a déjà émis urban-dmn-error.
      }
    })();
  };

  get delegates(): UrbanDmnDelegates {
    return this.#delegates;
  }

  set delegates(value: UrbanDmnDelegates) {
    this.#delegates = value ?? {};
    // la commande « Rattacher » dépend de la présence du délégué
    this.#render();
  }

  addReferencedNode(options: AddReferencedNodeOptions): string {
    const operation = 'addReferencedNode';
    this.#assertWritable(operation);
    this.#openState(operation);
    // le nom de l'objet de l'hôte, rendu valide en FEEL (repli : la clé)
    const name = toFeelName(options.nom
      ?? this.#delegates.resolveObjectName?.({
        cle: options.cle, type: options.type
      })
      ?? options.cle, options.cle);
    const kind = options.kind ?? 'inputData';
    const position = options.position ?? this.#viewCenterFor(160, 80);

    return this.#mutateModel((model) => {
      const id = addNode(model.definitions, NATURE_OF_KIND[kind],
        { ...position, width: 160, height: 80 }, name);

      const element = (model.definitions.drgElement ?? []).find(
        (e) => e['@_id'] === id);
      if (!element) {
        throw this.#fail('erreur_interne',
          'The created node was not found in the model.', operation);
      }
      element['@_name'] = name;
      if ('variable' in element && element.variable) {
        element.variable['@_name'] = name;
      }
      setReferenceOn(model.definitions, element, {
        cle: options.cle, type: options.type
      });

      const style = options.style
        ?? this.#delegates.resolveNodeStyle?.({
          cle: options.cle, type: options.type, kind
        });
      if (style) {
        setDmndiStyleOn(model.definitions, id, style);
        this.#applyStrokeStyle(id, style.traitStyle);
      }
      return id;
    });
  }

  /**
   * Coin haut-gauche d'une forme `width × height` centrée dans la
   * partie VISIBLE du schéma, en coordonnées du DRD. Sans position,
   * un nœud créé par l'hôte arrivait en (80, 80) fixe : invisible dès
   * que l'utilisateur avait déplacé la vue (epic Retours
   * d'intégration Ossie). Repli VOLONTAIRE sur (80, 80) quand la vue
   * n'est pas mesurable (éditeur pas encore rendu, caché, de taille
   * nulle, ou table de décision ouverte) : c'était le comportement
   * documenté, et il n'y a alors pas de « partie visible » à viser.
   */
  #viewCenterFor(width: number, height: number): { x: number; y: number } {
    if (this.#openedNodeId !== undefined) {
      return { x: 80, y: 80 };
    }
    return this.#viewApi.current?.viewCenterFor(width, height) ?? { x: 80, y: 80 };
  }

  decisions(): DecisionEntry[] {
    // depuis le modèle, pas depuis le dessin : une décision sans
    // forme (posée hors de la vue, fichier d'un autre outil) doit
    // pouvoir s'ouvrir aussi
    return (this.#openState('decisions').model.definitions.drgElement ?? [])
      .filter((e) => e.__$$element === 'decision')
      .map((d) => ({
        elementId: String(d['@_id']),
        nom: String(d['@_name'] ?? ''),
        aTable: d.expression?.__$$element === 'decisionTable'
      }));
  }
  async search(texte: string): Promise<ObjectMatch[]> {
    if (typeof texte !== 'string') {
      throw new TypeError('search: texte must be a string.');
    }
    // aucun modèle : liste vide plutôt qu'aucun_modele — même contrat
    // que les autres urban-*, et une recherche n'est pas une écriture
    if (this.#state.kind !== 'open') {
      return [];
    }
    // tout est calculé AVANT d'appeler le délégué : candidats et
    // libellés sont ceux du moment de l'appel, même si le modèle change
    // pendant qu'il travaille
    const placed = this.#placedObjects(this.#state.model.definitions);
    const wanted = foldForSearch(texte);
    const starting: PlacedObject[] = [];
    const containing: PlacedObject[] = [];
    const others: PlacedObject[] = [];
    for (const object of placed) {
      const label = foldForSearch(object.libelle);
      (label.startsWith(wanted) ? starting
        : label.includes(wanted) ? containing : others).push(object);
    }
    const found = [ ...starting.sort(byLabelThenKey),
      ...containing.sort(byLabelThenKey) ];
    const delegates = this.#delegates;
    if (!delegates.search) {
      return found.map(({ cle, id, libelle }) => ({ cle, id, libelle }));
    }
    const candidats: SearchCandidate[] = [
      ...found.map((o) => this.#candidate(o, true)),
      ...others.sort(byLabelThenKey).map((o) => this.#candidate(o, false))
    ];
    // un rejet (ou une exception) du délégué traverse tel quel : le
    // composant n'invente pas une réponse à sa place
    const keys: unknown = await delegates.search(texte, candidats);
    if (!Array.isArray(keys) || keys.some((k) => typeof k !== 'string')) {
      throw new TypeError(
        'The search delegate must return an array of object keys (strings).');
    }
    const out: ObjectMatch[] = [];
    const seen = new Set<ObjectId>();
    for (const answer of keys as string[]) {
      // un identifiant (`id`) désigne un objet ; à défaut, une clé seule
      // (réponse d'avant la 3.1.0) désigne tous les objets de cette clé,
      // quel que soit leur type. Inconnu ignoré, doublon ignoré (la
      // première place compte)
      const exact = placed.filter((o) => o.id === answer);
      const designated = exact.length > 0 ? exact
        : placed.filter((o) => o.cle === answer);
      for (const { cle, id, libelle } of designated) {
        if (!seen.has(id)) {
          seen.add(id);
          out.push({ cle, id, libelle });
        }
      }
    }
    return out;
  }

  /**
   * Les éléments du schéma que search cherche, un par identifiant
   * (`type/CLÉ` : deux objets de même clé et de types différents
   * restent deux objets, comme dans urban-bpmn 0.5.0), dans l'ordre
   * des formes : la première forme d'un objet posé plusieurs fois donne
   * son libellé. Tous les éléments DRG dessinés, rattachés ou non —
   * décision de Gael du 6 décembre 2026 (ticket ce21a07f) : on cherche
   * un élément du schéma par son nom, et le rattachement est une
   * information en plus, pas une condition pour être trouvé. La 2.0.0
   * ne gardait que les rattachés, sur une lecture inexacte du contrat
   * des autres urban-*.
   *
   * Clé : celle de l'objet carto si l'élément est rattaché, sinon son
   * id DMN (règle d'urban-bpmn). Collision — un élément non rattaché
   * dont l'id est la clé d'un objet carto placé : l'objet l'emporte,
   * l'élément n'est pas désignable (règle du ticket, non résolue
   * volontairement : un id DMN égal à une clé carto est un accident).
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #placedObjects(definitions: any): PlacedObject[] {
    const byId = new Map<string, unknown>((definitions.drgElement ?? [])
      .map((e: { '@_id': unknown }) => [ String(e['@_id']), e ]));
    const drawn = readDiagram(definitions).nodes
      .filter((n) => byId.has(n.id))
      .map((n) => {
        const element = byId.get(n.id) as Record<string, unknown>;
        return { id: n.id, element, ref: referenceOf(definitions, element) };
      });
    // les clés carto d'abord, pour que la règle de collision ne dépende
    // pas de l'ordre des formes
    const cartoKeys = new Set(drawn.flatMap((d) => d.ref ? [ d.ref.cle ] : []));
    const out: PlacedObject[] = [];
    const seen = new Set<ObjectId>();
    for (const { id: elementId, element, ref } of drawn) {
      const cle = ref ? ref.cle : elementId;
      const id = ref ? referenceId(ref) : elementId;
      if (seen.has(id) || (!ref && cartoKeys.has(cle))) {
        continue;
      }
      seen.add(id);
      const name = String(element['@_name'] ?? '');
      out.push({ cle, id, libelle: name || cle, rattache: ref !== null,
        ...(ref?.type !== undefined ? { type: ref.type } : {}) });
    }
    return out;
  }

  #candidate(object: PlacedObject, trouve: boolean): SearchCandidate {
    // un id DMN n'est pas une clé d'objet de l'hôte : pas de données
    // de l'hôte pour un non rattaché, même si les chaînes coïncident
    const host = object.rattache
      ? findReferenced([ ...this.#hostObjects.values() ],
        { cle: object.cle, type: object.type })
      : undefined;
    const type = host?.type ?? object.type;
    const objet: CartographyObject = {
      cle: object.cle,
      ...(type !== undefined ? { type } : {}),
      nom: host?.nom ?? object.libelle,
      ...(host?.proprietes !== undefined
        ? { proprietes: copyOf(host.proprietes) } : {})
    };
    return { cle: object.cle, id: object.id, libelle: object.libelle,
      trouve, rattache: object.rattache, objet };
  }

  #rememberHostObjects(objects: ReadonlyArray<HostObject>): void {
    for (const object of objects) {
      if (object && typeof object.cle === 'string') {
        // il remplace ce qu'on savait du même objet : même type et même
        // clé, ou même clé quand l'un des deux n'a pas de type (comme
        // la clé seule le remplaçait en 3.0.x)
        for (const [ id, known ] of this.#hostObjects) {
          if (known.cle === object.cle
            && (!known.type || !object.type || known.type === object.type)) {
            this.#hostObjects.delete(id);
          }
        }
        // copie : l'hôte qui modifie son objet après coup doit repasser
        // par refreshReferencedNames pour que le composant le voie
        this.#hostObjects.set(referenceId(object), {
          ...object,
          ...(object.proprietes !== undefined
            ? { proprietes: copyOf(object.proprietes) } : {})
        });
      }
    }
  }

  select(cle: ObjectId | ObjectKey): boolean {
    if (this.#state.kind !== 'open' || typeof cle !== 'string') {
      return false;
    }
    const definitions = this.#state.model.definitions;
    const byId = new Map<string, unknown>((definitions.drgElement ?? [])
      .map((e: { '@_id': unknown }) => [ String(e['@_id']), e ]));
    const nodes = readDiagram(definitions).nodes.filter((n) => byId.has(n.id));
    // toutes les formes de l'objet : un objet posé plusieurs fois est
    // sélectionné partout plutôt qu'à une place choisie arbitrairement.
    // La clé carto d'abord (elle l'emporte en cas de collision avec un
    // id), puis l'id DMN : la clé que search rend pour un élément non
    // rattaché (ticket ce21a07f) ; un rattaché reste désignable par son id
    //
    // Depuis la 3.1.0, l'identifiant `type/CLÉ` (ObjectMatch.id) désigne
    // l'objet de ce type et de cette clé ; une clé seule, tous les objets
    // de cette clé, quel que soit leur type (comportement de la 3.0.x).
    const refs = nodes.map((n) => ({
      id: n.id, ref: referenceOf(definitions, byId.get(n.id)) }));
    let ids = refs.filter(({ ref }) => ref && referenceId(ref) === cle)
      .map((n) => n.id);
    if (ids.length === 0) {
      ids = refs.filter(({ ref }) => ref?.cle === cle).map((n) => n.id);
    }
    if (ids.length === 0) {
      ids = nodes.filter((n) => n.id === cle).map((n) => n.id);
    }
    if (ids.length === 0) {
      return false;
    }
    // le schéma est la seule vue qui place des objets : la table
    // ouverte se referme (urban-dmn-view part, comme au retour à la main)
    if (this.#openedNodeId !== undefined) {
      this.closeDecisionTable();
    }
    this.#requestedSelection = {
      ids,
      seq: (this.#requestedSelection?.seq ?? 0) + 1
    };
    // appliquée ici et pas seulement par la vue : `selection` et
    // l'événement sont à jour dès le retour de select(), même avant le
    // rendu ; la vue renverra les mêmes ids, dédoublonnés par
    // #onSelectionChange (un seul événement)
    this.#onSelectionChange(ids);
    this.#render();
    return true;
  }


  // ── API de propriétés (la grille de propriétés est celle de l'hôte)

  getElementProperties(elementId: string): ElementProperties {
    const operation = 'getElementProperties';
    const state = this.#openState(operation);
    return this.#properties(operation,
      () => readElement(state.model.definitions, elementId));
  }

  setElementProperties(elementId: string, patch: ElementPropertiesPatch): boolean {
    const operation = 'setElementProperties';
    this.#assertWritable(operation);
    const state = this.#openState(operation);
    // valider et comparer sur le modèle courant AVANT toute écriture :
    // une propriété refusée ne laisse rien d'écrit, et une écriture
    // sans changement n'émet pas urban-dmn-change
    const changes = this.#properties(operation,
      () => diffElement(state.model.definitions, elementId, patch));
    if (changes.length === 0) {
      return false;
    }
    this.#mutateModel((model) => applyElement(model.definitions, elementId, changes));
    return true;
  }

  getModelProperties(): ModelProperties {
    return readModel(this.#openState('getModelProperties').model.definitions);
  }

  setModelProperties(patch: ModelPropertiesPatch): boolean {
    const operation = 'setModelProperties';
    this.#assertWritable(operation);
    const state = this.#openState(operation);
    const changes = this.#properties(operation,
      () => diffModel(state.model.definitions, patch));
    if (changes.length === 0) {
      return false;
    }
    this.#mutateModel((model) => applyModel(model.definitions, changes));
    return true;
  }

  getPropertyChoices(): PropertyChoices {
    return choices(this.#openState('getPropertyChoices').model.definitions);
  }

  /** Traduit un refus du module de propriétés en erreur typée. */
  #properties<T>(operation: string, run: () => T): T {
    try {
      return run();
    } catch (error) {
      if (error instanceof PropertyError) {
        throw this.#fail(error.code, error.message, operation);
      }
      throw error;
    }
  }

  /**
   * Pose (ou remplace) la référence hôte d'une Input Data ou d'une
   * Knowledge Source EXISTANTE — la face programmatique de la
   * commande « Rattacher ». Renomme l'élément si `nom` est donné.
   * Une seule référence par élément.
   */
  setElementReference(
    elementId: string,
    objet: { cle: string; type?: string; nom?: string }
  ): void {
    const operation = 'setElementReference';
    this.#assertWritable(operation);
    const state = this.#openState(operation);
    // une annotation (artefact) est un élément connu mais non
    // rattachable : le dire comme tel, pas « inconnu »
    const element = [
      ...(state.model.definitions.drgElement ?? []),
      ...(state.model.definitions.artifact ?? [])
    ].find((e) => e['@_id'] === elementId);
    if (!element) {
      throw this.#fail('element_inconnu',
        'No DMN element with id ' + elementId + '.', operation);
    }
    if (!referencedKindOf(element.__$$element)) {
      throw this.#fail('element_non_rattachable',
        'Only Input Data, Knowledge Sources, Decisions and BKMs carry a '
        + 'host reference '
        + '(element ' + elementId + ' is a ' + element.__$$element + ').',
        operation);
    }
    this.#mutateModel((model) => {
      const target = (model.definitions.drgElement ?? []).find(
        (e) => e['@_id'] === elementId);
      if (!target) {
        // le clone vient d'être fait depuis l'état vérifié juste au-
        // dessus : l'absence ici est un défaut du composant
        throw this.#fail('erreur_interne',
          'Element ' + elementId + ' vanished from the cloned model.',
          operation);
      }
      setReferenceOn(model.definitions, target, {
        cle: objet.cle, type: objet.type
      });
      if (objet.nom !== undefined) {
        // même correction FEEL qu'à la pose (délégué attach compris)
        const name = toFeelName(objet.nom, objet.cle);
        target['@_name'] = name;
        if ('variable' in target && target.variable) {
          target.variable['@_name'] = name;
        }
      }
    });
  }

  /**
   * Pose (fusionne) le style d'un nœud du schéma : les couleurs
   * partent dans le style DMNDI de sa shape (elles voyagent dans le
   * fichier) ; `traitStyle` est une présentation locale.
   */
  setNodeStyle(elementId: string, style: UrbanDmnNodeStyle): void {
    const operation = 'setNodeStyle';
    const { fond, trait, police, traitStyle } = style;
    const colors = fond !== undefined || trait !== undefined
      || police !== undefined;
    // les couleurs s'écrivent dans le DMNDI (le fichier) : refusées en
    // lecture seule. traitStyle n'est que de la présentation (ni XML,
    // ni historique, ni urban-dmn-change) : admis, pour que l'hôte
    // affiche ses lecteurs avec son style (ticket 2e789648). Un style
    // qui mêle les deux est refusé en entier — rien d'appliqué à moitié
    if (colors) {
      this.#assertWritable(operation);
    }
    const state = this.#openState(operation);
    this.#assertShape(state.model, elementId, operation);
    if (colors) {
      this.#mutateModel((model) => {
        setDmndiStyleOn(model.definitions, elementId,
          { fond, trait, police });
      });
    }
    this.#applyStrokeStyle(elementId, traitStyle);
  }

  /** Le style courant d'un nœud du schéma. */
  getNodeStyle(elementId: string): UrbanDmnNodeStyle {
    const state = this.#openState('getNodeStyle');
    this.#assertShape(state.model, elementId, 'getNodeStyle');
    return {
      ...dmndiStyleOf(state.model.definitions, elementId),
      traitStyle: this.#strokeStyles.get(elementId)
    };
  }

  /**
   * Un id inconnu et un élément connu mais non dessiné sont deux
   * fautes différentes pour l'hôte (coquille vs élément hors DRD) :
   * deux codes distincts.
   */
  #assertShape(
    model: Normalized<DmnLatestModel>, elementId: string, operation: string
  ): void {
    if (shapeOf(model.definitions, elementId)) {
      return;
    }
    const exists = [
      ...(model.definitions.drgElement ?? []),
      ...(model.definitions.artifact ?? [])
    ].some((e) => e['@_id'] === elementId);
    throw exists
      ? this.#fail('element_sans_forme',
        'Element ' + elementId + ' has no shape in the diagram.', operation)
      : this.#fail('element_inconnu',
        'No DMN element with id ' + elementId + '.', operation);
  }

  #applyStrokeStyle(
    elementId: string,
    traitStyle: UrbanDmnNodeStyle['traitStyle']
  ): void {
    if (traitStyle === undefined) {
      return;
    }
    // une nouvelle Map : la vue redessine les nœuds sur l'identité
    const next = new Map(this.#strokeStyles);
    if (traitStyle === 'solid') {
      next.delete(elementId);
    } else {
      next.set(elementId, traitStyle);
    }
    this.#strokeStyles = next;
    this.#render();
  }

  references(): ReferenceEntry[] {
    const state = this.#openState('references');
    return listReferences(state.model.definitions).map(
      ({ element, ref }) => ({
        ...ref,
        elementId: String(element['@_id']),
        nom: String(element['@_name'] ?? '')
      }));
  }

  /**
   * Le schéma courant en SVG (la vignette de la galerie), dessiné
   * depuis le modèle comme l'export SVG : il ne dépend pas de
   * l'affichage (élément caché ou jamais attaché compris).
   */
  async getDiagramSvg(): Promise<string> {
    const state = this.#openState('getDiagramSvg');
    return renderDrdSvg(state.model.definitions, {
      margin: 20, background: '#ffffff', strokeStyles: this.#strokeStyles
    }).svg;
  }

  /**
   * Ce que le composant sait exporter (standard d'export urban-*,
   * globals b86658f8). Statique : répond avant tout `setXml` et sur
   * un élément jamais attaché.
   */
  async getExportCapabilities(): Promise<ExportCapabilities> {
    return exportCapabilities();
  }

  /**
   * Produit un export (SVG ou PNG du DRD, XML DMN), DEPUIS LE MODÈLE
   * et non depuis l'éditeur affiché : l'élément peut être caché, hors
   * écran ou n'avoir jamais été mis dans la page (exigence du
   * standard, §2). Aucun effet de bord : ni vue, ni sélection, ni
   * événement de modification.
   */
  async exportDiagram(request: ExportRequest): Promise<ExportResult> {
    try {
      if (this.#state.kind !== 'open') {
        // la requête d'abord : une requête invalide se dit comme
        // telle, même sans document
        resolveRequest(request);
        throw new ExportError('EXPORT_NO_DOCUMENT', 'No DMN model is open.');
      }
      const state = this.#state;
      return await produceExport({
        model: state.model,
        build: () => state.marshaller.builder.build(state.model),
        strokeStyles: this.#strokeStyles
      }, request);
    } catch (error) {
      // le rejet ExportError est le canal du standard ; l'événement
      // urban-dmn-error suit la règle du contrat v1 (toute méthode en
      // échec l'émet), avec le code du standard en exportCode
      const exportError = error instanceof ExportError ? error
        : new ExportError('EXPORT_FAILED', String(error), undefined,
          { cause: error });
      this.dispatchEvent(new CustomEvent<ErrorDetail>(ERROR_EVENT, {
        detail: {
          code: 'export_impossible',
          message: exportError.message,
          operation: 'exportDiagram',
          exportCode: exportError.code
        }
      }));
      throw exportError;
    }
  }

  /**
   * Résumé du modèle ouvert, pour les cartes de galerie de l'hôte
   * (compteurs + références) — l'hôte ne parse jamais de DMN.
   */
  getSummary(): UrbanDmnSummary {
    const state = this.#openState('getSummary');
    const elements = state.model.definitions.drgElement ?? [];
    const count = (kind: string) =>
      elements.filter((e) => e.__$$element === kind).length;
    return {
      decisions: count('decision'),
      donneesEntree: count('inputData'),
      sourcesAutorite: count('knowledgeSource'),
      bkm: count('businessKnowledgeModel'),
      references: this.references()
    };
  }

  /**
   * Un DMN minimal valide, prêt pour `setXml` : ce que l'hôte écrit
   * dans le fichier qu'il vient de créer, avant d'ouvrir l'éditeur.
   */
  static emptyXml(options?: { name?: string; namespace?: string }): string {
    const esc = (value: string) =>
      value.replace(/&/g, '&amp;').replace(/</g, '&lt;')
        .replace(/"/g, '&quot;');
    const name = esc(options?.name ?? 'Nouvelle décision');
    const id = uuid();
    const namespace = esc(
      options?.namespace ?? 'https://urban-dmn.example/' + id);
    return '<?xml version="1.0" encoding="UTF-8"?>\n'
      + '<definitions'
      + ' xmlns="https://www.omg.org/spec/DMN/20230324/MODEL/"'
      + ' xmlns:dmndi="https://www.omg.org/spec/DMN/20230324/DMNDI/"'
      + ' xmlns:dc="http://www.omg.org/spec/DMN/20180521/DC/"'
      + ' xmlns:di="http://www.omg.org/spec/DMN/20180521/DI/"'
      + ` id="_${ id }" name="${ name }" namespace="${ namespace }">\n`
      + `  <dmndi:DMNDI>\n`
      + `    <dmndi:DMNDiagram id="_${ id }-drd" />\n`
      + `  </dmndi:DMNDI>\n`
      + '</definitions>\n';
  }

  refreshReferencedNames(objects: ReadonlyArray<HostObject>): number {
    this.#assertWritable('refreshReferencedNames');
    const state = this.#openState('refreshReferencedNames');
    // retenus même quand aucun nom ne change : les propriétés, elles,
    // ont pu changer, et le délégué search doit les voir
    this.#rememberHostObjects(objects);
    const probe = structuredClone(state.model);
    if (refreshNames(probe.definitions, objects) === 0) {
      return 0;
    }
    return this.#mutateModel(
      (model) => refreshNames(model.definitions, objects));
  }

  /**
   * Opens the boxed expression (decision table…) of a decision —
   * `nodeId` defaults to the model's first decision. The editor may
   * still be mounting (right after `setXml`), so the call retries
   * over a few frames; the returned promise resolves with the node
   * id once the view is open.
   */
  async openDecisionTable(nodeId?: string): Promise<string> {
    const operation = 'openDecisionTable';
    const state = this.#openState(operation);
    const decisions = (state.model.definitions.drgElement ?? []).filter(
      (e) => e.__$$element === 'decision');
    const id = nodeId
      ?? (decisions.find(
        (d) => d.expression?.__$$element === 'decisionTable')
        ?? decisions[0])?.['@_id'];
    if (!id) {
      throw this.#fail('aucune_decision',
        'The model has no decision.', operation);
    }
    const target = decisions.find((d) => d['@_id'] === id);
    if (!target) {
      throw this.#fail('element_inconnu',
        'No decision with id ' + id + '.', operation);
    }
    this.#setOpenedNode(id);
    this.#render();
    // la promesse se résout table AFFICHÉE : le rendu de React est
    // asynchrone, et l'hôte qui enchaîne sur la table doit l'y trouver
    // (élément non attaché : rien ne s'affichera, on n'attend pas)
    for (let frame = 0; frame < 60 && this.isConnected
      && !this.#shadow.querySelector('.urban-dmn-table-view'); frame += 1) {
      await new Promise((resolve) => setTimeout(resolve, 16));
    }
    return id;
  }

  /** Retour au schéma ; sans effet si le schéma est affiché. */
  closeDecisionTable(): void {
    this.#setOpenedNode(undefined);
    this.#render();
  }

  /**
   * Recentre le schéma au milieu de la vue et ajuste le zoom pour que
   * tout le dessin soit visible et lisible (agrandi jusqu'à 200 %).
   * Sans effet quand la table est affichée : le schéma, masqué, n'a pas
   * de taille, et cadrer à l'aveugle le laisserait faux au retour.
   */
  fit(): void {
    this.#openState('fit');
    if (this.openedDecisionId !== undefined) {
      return;
    }
    this.#viewApi.current?.fit();
  }

  /** Id of the decision whose boxed expression is open, if any. */
  get openedDecisionId(): string | undefined {
    return this.#openedNodeId;
  }

  get originalVersion(): string | undefined {
    return this.#state.kind === 'open'
      ? this.#state.marshaller.originalVersion
      : undefined;
  }

  get lastError(): string | undefined {
    return this.#state.kind === 'error' ? this.#state.message : undefined;
  }

  get lastErrorCode(): UrbanDmnErrorCode | undefined {
    return this.#state.kind === 'error' ? this.#state.code : undefined;
  }

  /**
   * Point unique de sortie en erreur : l'événement part AVANT que
   * l'erreur ne soit levée, pour que l'hôte qui écoute l'événement
   * (ses toasts) soit prévenu même quand l'appelant avale l'erreur.
   */
  #fail(
    code: UrbanDmnErrorCode, message: string, operation: string
  ): UrbanDmnError {
    this.#emitError(code, message, operation);
    return new UrbanDmnError(code, message, operation);
  }

  #emitError(
    code: UrbanDmnErrorCode, message: string, operation: string
  ): void {
    this.dispatchEvent(new CustomEvent<ErrorDetail>(ERROR_EVENT, {
      detail: { code, message, operation }
    }));
  }

  #openState(operation: string) {
    if (this.#state.kind !== 'open') {
      throw this.#fail('aucun_modele', 'No DMN model is open.', operation);
    }
    return this.#state;
  }

  #assertWritable(operation: string): void {
    if (this.#readOnly) {
      throw this.#fail('lecture_seule',
        'The component is read-only: modification refused.', operation);
    }
  }

  /**
   * Programmatic mutation of the model. The editor hands models
   * back frozen (immer), so the mutation runs on a clone, which
   * then replaces the state — the new identity makes the editor
   * pick the change up, and the host is notified like any other
   * edit.
   */
  #mutateModel<T>(mutate: (model: Normalized<DmnLatestModel>) => T): T {
    const state = this.#openState('mutateModel');
    const model = structuredClone(state.model);
    const result = mutate(model);
    this.#commit(model);
    return result;
  }

  // ── annuler / rétablir (ticket 0d758aa9)
  //
  // Par instantanés du modèle, pris au point unique d'écriture
  // (#commit) : une écriture = une étape, qu'elle vienne d'un geste
  // (#gesture) ou d'une méthode de l'hôte (#mutateModel) — l'hôte qui
  // ajoute un nœud voit Ctrl+Z le retirer, comme un geste. Écarté : des
  // commandes inverses par opération, autant de code que d'opérations
  // et autant d'occasions d'oublier un cas ; le modèle est petit.

  static readonly #HISTORY_LIMIT = 100;
  #undoStack: Normalized<DmnLatestModel>[] = [];
  #redoStack: Normalized<DmnLatestModel>[] = [];

  /** Remplace le modèle par `model` (déjà modifié) : une étape d'historique. */
  #commit(model: Normalized<DmnLatestModel>): void {
    if (this.#state.kind !== 'open') {
      return;
    }
    this.#undoStack.push(this.#state.model);
    if (this.#undoStack.length > UrbanDmnElement.#HISTORY_LIMIT) {
      this.#undoStack.shift();
    }
    this.#redoStack = [];
    this.#replaceModel(model);
  }

  #replaceModel(model: Normalized<DmnLatestModel>): void {
    if (this.#state.kind !== 'open') {
      return;
    }
    this.#state = { ...this.#state, model };
    if (this.#openedNodeId !== undefined && !(model.definitions.drgElement ?? [])
      .some((e) => e['@_id'] === this.#openedNodeId)) {
      // la décision dont la table était ouverte n'existe plus
      this.#setOpenedNode(undefined);
    }
    this.#render();
    this.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  }

  #undo = (): void => {
    const previous = this.#undoStack.pop();
    if (this.#readOnly || !previous || this.#state.kind !== 'open') {
      if (previous) {
        this.#undoStack.push(previous);
      }
      return;
    }
    this.#redoStack.push(this.#state.model);
    this.#replaceModel(previous);
  };

  #redo = (): void => {
    const next = this.#redoStack.pop();
    if (this.#readOnly || !next || this.#state.kind !== 'open') {
      if (next) {
        this.#redoStack.push(next);
      }
      return;
    }
    this.#undoStack.push(this.#state.model);
    this.#replaceModel(next);
  };

  /**
   * Ctrl+Z / ⌘Z annule, Ctrl+Y / Ctrl+Maj+Z / ⌘Maj+Z rétablit — sauf
   * pendant une saisie : là, ces touches restent celles du champ.
   */
  #onKeyDown = (event: KeyboardEvent): void => {
    const target = event.composedPath()[0];
    if (target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement
      || target instanceof HTMLSelectElement) {
      return;
    }
    if (!(event.ctrlKey || event.metaKey) || event.altKey) {
      return;
    }
    const key = event.key.toLowerCase();
    if (key === 'z' && !event.shiftKey) {
      event.preventDefault();
      this.#undo();
    } else if (key === 'y' || (key === 'z' && event.shiftKey)) {
      event.preventDefault();
      this.#redo();
    }
  };

  #onCloseTable = (): void => this.closeDecisionTable();

  #onOpenTable = (id: string): void => {
    void this.openDecisionTable(id).catch(() => {
      // l'erreur a déjà été émise (urban-dmn-error) par openDecisionTable
    });
  };

  /** Une modification de la table ouverte (cellule, ligne, colonne…). */
  #onTableEdit = (edit: TableEdit): void => {
    const id = this.#openedNodeId;
    if (id !== undefined) {
      this.#gesture((definitions) => applyTableEdit(definitions, id, edit));
    }
  };

  /** « Créer une table » sur la décision ouverte qui n'en a pas. */
  #onCreateTable = (): void => {
    const id = this.#openedNodeId;
    if (id !== undefined) {
      this.#gesture((definitions) => createTable(definitions, id));
    }
  };

  // ── gestes du schéma : chacun = une écriture du modèle, un
  // urban-dmn-change (jamais en lecture seule, où la vue ne les offre
  // d'ailleurs pas)

  /**
   * Applique un geste ; `apply` rend false quand il n'y a rien à
   * écrire (lien refusé par la norme, nom inchangé…) : alors aucun
   * événement. Un fichier sans DMNDI dont la vue a proposé une
   * disposition la reçoit d'abord, dans la même écriture.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  #gesture(apply: (definitions: any) => boolean): boolean {
    if (this.#readOnly || this.#state.kind !== 'open') {
      return false;
    }
    const model = structuredClone(this.#state.model);
    const view = readDiagram(model.definitions);
    if (view.generated) {
      materialize(model.definitions, view.nodes);
    }
    if (!apply(model.definitions)) {
      return false;
    }
    this.#commit(model);
    return true;
  }

  #edit: DrdEditHandlers = {
    onCreate: (kind, point) => {
      const size = nodeSizeOf(kind);
      let id: string | null = null;
      // le nœud est centré sous le pointeur, aligné sur la grille
      const snap = (n: number) => Math.round(n / 20) * 20;
      this.#gesture((definitions) => {
        id = addNode(definitions, kind, { x: snap(point.x - size.width / 2),
          y: snap(point.y - size.height / 2), ...size });
        return true;
      });
      return id;
    },
    onMove: (id: string, box: Box) => {
      this.#gesture((definitions) => setNodeBounds(definitions, id, box));
    },
    onConnect: (sourceId, targetId) =>
      this.#gesture((definitions) => connect(definitions, sourceId, targetId) !== null),
    onRename: (id, name) => {
      const trimmed = name.trim();
      this.#gesture((definitions) => {
        const element = [ ...(definitions.drgElement ?? []), ...(definitions.artifact ?? []) ]
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          .find((e: any) => e['@_id'] === id);
        if (!element) {
          return false;
        }
        if (element.__$$element === 'textAnnotation') {
          // une annotation porte un texte, qui peut être vide
          if ((element.text?.__$$text ?? '') === name) {
            return false;
          }
          element.text = { __$$text: name };
          return true;
        }
        // un nom vide est refusé : l'ancien nom reste
        if (trimmed === '' || trimmed === element['@_name']) {
          return false;
        }
        renameElement(definitions, id, trimmed);
        return true;
      });
    },
    onDelete: (nodeIds, edgeIds) => {
      this.#gesture((definitions) => {
        deleteItems(definitions, nodeIds, edgeIds);
        return nodeIds.length + edgeIds.length > 0;
      });
    }
  };

  #setOpenedNode(nodeId: string | undefined): void {
    if (nodeId === this.#openedNodeId) {
      return;
    }
    this.#openedNodeId = nodeId;
    // un seul événement par changement réel, quelle que soit
    // l'origine (méthode de l'hôte ou geste dans l'éditeur)
    this.dispatchEvent(new CustomEvent(VIEW_EVENT, {
      detail: nodeId === undefined
        ? { vue: 'schema' }
        : { vue: 'table', decisionId: nodeId }
    }));
  }

  #render(): void {
    const candidate = this.#attachCandidate();
    const state = this.#state;
    const opened = state.kind === 'open' && this.#openedNodeId !== undefined
      ? (state.model.definitions.drgElement ?? []).find(
        (e) => e['@_id'] === this.#openedNodeId)
      : undefined;
    this.#root?.render(
      <View
        state={this.#state}
        readOnly={this.#readOnly}
        attachLabel={candidate
          ? candidate.nom || candidate.elementId
          : null}
        onAttach={this.#onAttach}
        strokeStyles={this.#strokeStyles}
        fitKey={this.#fitKey}
        onSelectionChange={this.#onSelectionChange}
        requestedSelection={this.#requestedSelection}
        viewApi={this.#viewApi}
        openedDecision={opened ?? null}
        onCloseTable={this.#onCloseTable}
        onOpenTable={this.#onOpenTable}
        onCreateTable={this.#onCreateTable}
        onTableEdit={this.#onTableEdit}
        history={{ canUndo: this.#undoStack.length > 0, canRedo: this.#redoStack.length > 0,
          undo: this.#undo, redo: this.#redo }}
        edit={this.#edit}
      />
    );
  }
}
