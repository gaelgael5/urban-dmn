import * as React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  DmnEditor, type DmnEditorRef
} from '@kie-tools/dmn-editor/dist/DmnEditor';
import {
  getMarshaller,
  type DmnLatestModel,
  type DmnMarshaller
} from '@kie-tools/dmn-marshaller';
import {
  normalize, type Normalized
} from '@kie-tools/dmn-marshaller/dist/normalization/normalize';
import {
  addStandaloneNode
} from '@kie-tools/dmn-editor/dist/mutations/addStandaloneNode';
import {
  NODE_TYPES
} from '@kie-tools/dmn-editor/dist/diagram/nodes/NodeTypes';
import {
  CHANGE_EVENT,
  SELECTION_EVENT,
  VIEW_EVENT,
  type SelectedElement,
  type AddReferencedNodeOptions,
  type DecisionEntry,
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
import {
  BACK_TO_DIAGRAM_SELECTOR, CURRENT_TAB_CLASS, DATA_TYPES_TAB_SELECTOR,
  EDITOR_TAB_SELECTOR, FIT_VIEW_SELECTOR, NODE_SELECTOR,
  PANE_SELECTOR, SELECTED_NODE_SELECTOR, SHADOW_MENU_SELECTOR,
  VIEWPORT_SELECTOR, VIEWPORT_TRANSFORM
} from './kie-coupling.ts';
import {
  listReferences, referenceOf, refreshNames, setReferenceOn
} from '../references.ts';
import {
  applyElement, applyModel, choices, diffElement, diffModel,
  PropertyError, readElement, readModel
} from '../properties.ts';
import {
  dmndiStyleOf, setDmndiStyleOn, shapeOf, strokeStylesCss
} from '../node-style.ts';
import { componentStyleSheet, editorStyleSheet } from './styles.ts';
import {
  exportCapabilities, produceExport, resolveRequest
} from '../export/export.ts';
import {
  ExportError,
  type ExportCapabilities,
  type ExportRequest,
  type ExportResult
} from '../export/types.ts';

/**
 * La nature rattachable (vocabulaire du contrat) d'une nature DMN,
 * ou null. `bkm` est le nom court du contrat, comme dans la palette
 * de KIE (NODE_TYPES.bkm) ; le fichier dit `businessKnowledgeModel`.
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
  onModelChange: (model: Normalized<DmnLatestModel>) => void;
  editorRef: React.Ref<DmnEditorRef>;
  onOpenedNodeChange: (nodeId: string | undefined) => void;
  onModelCommitted: (model: Normalized<DmnLatestModel> | null) => void;
}) {
  const { state } = props;
  const committed = state.kind === 'open' ? state.model : null;
  const { onModelCommitted } = props;
  // effet du PARENT : React le joue après ceux de DmnEditor, dont
  // celui qui recopie la prop `model` dans le magasin de KIE — à ce
  // moment, KIE connaît ce modèle
  React.useEffect(() => {
    onModelCommitted(committed);
  }, [ committed, onModelCommitted ]);

  if (state.kind === 'empty') {
    return (
      <div className="urban-dmn-message">
        No DMN file loaded. Call <code>setXml(xml)</code> on the
        <code>&lt;urban-dmn&gt;</code> element.
      </div>
    );
  }

  if (state.kind === 'error') {
    return (
      <div className="urban-dmn-error" role="alert">
        <strong>This DMN file could not be opened.</strong>
        <div>{state.message}</div>
      </div>
    );
  }

  return (
    <>
      {/* l'éditeur KIE vit dans sa propre couche d'empilement : ses
        * z-index internes (le tiroir PatternFly est à 100) ne peuvent
        * plus passer au-dessus des commandes du composant. Surenchérir
        * sur leurs valeurs recasserait à la prochaine version de KIE. */}
      <div className="urban-dmn-editor-layer">
        <DmnEditor
          ref={props.editorRef}
          model={state.model}
          originalVersion={state.marshaller.originalVersion}
          onModelChange={props.onModelChange}
          onOpenedBoxedExpressionEditorNodeChange={props.onOpenedNodeChange}
          isReadOnly={props.readOnly}
          locale="en"
        />
      </div>
      {props.attachLabel !== null && (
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
 * `<urban-dmn>` — DMN decision editor, built on Apache KIE's React
 * DMN editor.
 *
 * The editor renders in a shadow root: its (sizeable) stylesheet is
 * adopted there and does not touch the host page, and the host
 * page's styles do not reach the editor. Theming goes through
 * `--urban-dmn-*` CSS variables set on the element (see
 * `themes.ts`), which inherit into the shadow tree.
 */
export class UrbanDmnElement extends HTMLElement implements UrbanDmnApi {
  #shadow: ShadowRoot;
  #container: HTMLDivElement;
  #root: Root | null = null;
  #state: State = { kind: 'empty' };
  #delegates: UrbanDmnDelegates = {};
  #editorRef: React.RefObject<DmnEditorRef> =
    React.createRef<DmnEditorRef>();
  #openedNodeId: string | undefined;
  /** Styles de trait (présentation seule, hors fichier). */
  #strokeStyles = new Map<string, 'dashed' | 'dotted'>();
  #strokeSheet = new CSSStyleSheet();
  #selectionObserver: MutationObserver | null = null;
  #lastSelectionIds = '';
  #hidePropertiesPanel = false;
  #hideDataTypes = false;
  #readOnly = false;
  /** Un cadrage demandé par `setXml` et pas encore fait. */
  #fitPending = false;
  /** Invalide un cadrage en cours quand un nouveau `setXml` arrive. */
  #fitGeneration = 0;
  #resizeObserver: ResizeObserver | null = null;

  constructor() {
    super();
    this.#shadow = this.attachShadow({ mode: 'open' });
    this.#container = document.createElement('div');
    this.#container.className = 'urban-dmn-container';
    this.#shadow.appendChild(this.#container);

    // the editor's sheet first, the component's one last so its
    // :host declarations (theme mapping) win the cascade; the
    // editor's sheet is shared and fills asynchronously; the stroke
    // sheet is per-instance (per-node dash patterns)
    this.#shadow.adoptedStyleSheets =
      [ editorStyleSheet(), componentStyleSheet(), this.#strokeSheet ];
  }

  static get observedAttributes(): string[] {
    return [ 'hide-properties-panel', 'hide-data-types', 'readonly' ];
  }

  attributeChangedCallback(name: string): void {
    if (name === 'hide-properties-panel') {
      this.hidePropertiesPanel = this.hasAttribute('hide-properties-panel');
    }
    if (name === 'hide-data-types') {
      this.hideDataTypes = this.hasAttribute('hide-data-types');
    }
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

    // la sélection du DRD se lit sur les nœuds reactflow (classe
    // `selected`, attribut data-id) : seul point d'observation
    // stable sans modifier KIE
    this.#selectionObserver = new MutationObserver(() => {
      this.#emitSelectionIfChanged();
      this.#leaveHiddenDataTypesTab();
    });
    this.#selectionObserver.observe(this.#container, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: [ 'class' ]
    });

    // un setXml fait pendant que l'élément était caché (onglet de
    // l'hôte affiché plus tard) se cadre quand il prend une taille
    this.#resizeObserver = new ResizeObserver(() => {
      if (this.#fitPending) {
        this.#fitToDrawing();
      }
    });
    this.#resizeObserver.observe(this);

    // window, phase de capture : avant l'écouteur de `document` de
    // PatternFly (voir #keepMenuClickInside)
    window.addEventListener('click', this.#keepMenuClickInside, true);
  }

  /**
   * Bug « le langage d'expression ne s'enregistre pas » (epic Retours
   * d'intégration Ossie) : les menus PatternFly de KIE se ferment sur
   * un clic « extérieur » détecté sur `document`. Sous Shadow DOM,
   * `document` voit l'HÔTE comme cible : le clic sur une option
   * passait pour extérieur, le menu disparaissait avant que l'option
   * ne reçoive le clic, et le choix était perdu.
   *
   * Un clic fait DANS un tel menu ne concerne pas `document` : on
   * l'arrête avant lui, et on le rejoue sur sa cible réelle sans
   * franchir la frontière du Shadow DOM (`composed: false`), où React
   * le traite normalement. Écarté : corriger PatternFly ou KIE
   * (interdit), sortir l'éditeur du Shadow DOM (l'isolation est un
   * engagement du composant).
   */
  #keepMenuClickInside = (event: MouseEvent): void => {
    if (!event.isTrusted) {
      return;
    }
    const target = event.composedPath()[0];
    if (!(target instanceof Element) || target.getRootNode() !== this.#shadow
      || !target.closest(SHADOW_MENU_SELECTOR)) {
      return;
    }
    event.stopImmediatePropagation();
    event.preventDefault();
    target.dispatchEvent(new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      composed: false,
      clientX: event.clientX,
      clientY: event.clientY,
      screenX: event.screenX,
      screenY: event.screenY,
      button: event.button,
      buttons: event.buttons,
      detail: event.detail,
      ctrlKey: event.ctrlKey,
      shiftKey: event.shiftKey,
      altKey: event.altKey,
      metaKey: event.metaKey
    }));
  };

  disconnectedCallback(): void {
    this.#selectionObserver?.disconnect();
    this.#selectionObserver = null;
    this.#resizeObserver?.disconnect();
    this.#resizeObserver = null;
    window.removeEventListener('click', this.#keepMenuClickInside, true);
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
        // les styles de trait sont une présentation du document ouvert
        this.#strokeStyles.clear();
        this.#strokeSheet.replaceSync('');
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
      this.#fitPending = false;
      this.#emitError(failure.code, failure.message, 'setXml');
    } else {
      this.#fitPending = true;
      this.#fitToDrawing();
    }
  }

  /**
   * Cadre la vue sur tout le dessin après `setXml` (epic Retours
   * d'intégration Ossie) : KIE ouvre toujours la vue sur l'origine,
   * et un dessin loin de l'origine laissait croire à un écran vide.
   * KIE n'offre pas d'API de cadrage : on actionne son propre bouton
   * « fit view », qui porte SES options (zoom ≤ 100 %, ≥ 10 %) —
   * plutôt que de recalculer la vue, qu'on ne saurait de toute façon
   * pas poser. Le cadrage ne touche que la vue : ni le modèle, ni
   * `urban-dmn-change`.
   *
   * Il faut attendre que reactflow ait MESURÉ les nœuds (son cadrage
   * ignore les nœuds sans taille). Élément caché ou de taille nulle :
   * le cadrage reste en attente et le ResizeObserver le relance.
   */
  #fitToDrawing(): void {
    const generation = ++this.#fitGeneration;
    const deadline = performance.now() + 5000;
    const attempt = () => {
      if (generation !== this.#fitGeneration || !this.#fitPending
        || this.#state.kind !== 'open') {
        return;
      }
      const pane = this.#shadow.querySelector(PANE_SELECTOR);
      const box = pane?.getBoundingClientRect();
      if (!box || box.width === 0 || box.height === 0) {
        // caché ou pas encore rendu : le ResizeObserver reprendra
        if (pane || performance.now() > deadline) {
          return;
        }
        requestAnimationFrame(attempt);
        return;
      }
      const hasShapes = (this.#state.model.definitions['dmndi:DMNDI']
        ?.['dmndi:DMNDiagram'] ?? []).some((d) =>
        (d['dmndi:DMNDiagramElement'] ?? []).some(
          (e) => e.__$$element === 'dmndi:DMNShape'));
      if (!hasShapes) {
        // diagramme vide : la vue par défaut convient
        this.#fitPending = false;
        return;
      }
      const nodes = [ ...this.#shadow.querySelectorAll(NODE_SELECTOR) ];
      const measured = nodes.length > 0 && nodes.every((n) =>
        n.getBoundingClientRect().width > 0);
      const button = this.#shadow.querySelector<HTMLElement>(FIT_VIEW_SELECTOR);
      if (!measured || !button) {
        if (performance.now() < deadline) {
          requestAnimationFrame(attempt);
        }
        return;
      }
      this.#fitPending = false;
      this.#clickFitUntilViewMoves(button, generation);
    };
    attempt();
  }

  /**
   * Le cadrage de reactflow ne fait RIEN (sans erreur) tant que son
   * magasin n'a pas les tailles de tous les nœuds, ce qui arrive
   * quelques images après leur rendu — instant que le DOM ne permet
   * pas d'observer. On réactionne donc le bouton jusqu'à ce que la
   * vue bouge, au plus quelques fois : le cadrage est idempotent, et
   * une vue déjà cadrée ne bouge pas (on s'arrête alors au plafond).
   */
  #clickFitUntilViewMoves(button: HTMLElement, generation: number): void {
    const viewport = this.#shadow.querySelector<HTMLElement>(VIEWPORT_SELECTOR);
    const before = viewport?.style.transform;
    let tries = 0;
    const tick = () => {
      if (generation !== this.#fitGeneration || !button.isConnected) {
        return;
      }
      if (tries > 0 && viewport?.style.transform !== before) {
        return;
      }
      if (tries++ >= 8) {
        return;
      }
      button.click();
      setTimeout(tick, 150);
    };
    tick();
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
    for (const node of this.#shadow.querySelectorAll(
      SELECTED_NODE_SELECTOR)) {
      const raw = node.getAttribute('data-id') ?? '';
      const elementId = raw.startsWith('#') ? raw.slice(1) : raw;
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

  /** Cache le panneau de propriétés interne de l'éditeur. */
  get hidePropertiesPanel(): boolean {
    return this.#hidePropertiesPanel;
  }

  set hidePropertiesPanel(value: boolean) {
    this.#hidePropertiesPanel = Boolean(value);
    this.#container.classList.toggle(
      'urban-dmn-no-properties', this.#hidePropertiesPanel);
  }

  /**
   * Cache l'onglet « Data types » de l'éditeur : l'hôte porte la
   * modélisation des données. Ne touche pas au modèle (types
   * conservés à l'enregistrement, toujours utilisables).
   */
  get hideDataTypes(): boolean {
    return this.#hideDataTypes;
  }

  set hideDataTypes(value: boolean) {
    this.#hideDataTypes = Boolean(value);
    this.#container.classList.toggle('urban-dmn-no-data-types', this.#hideDataTypes);
    this.#leaveHiddenDataTypesTab();
  }

  /**
   * Onglet caché mais courant (bascule à chaud, ou KIE qui y mène de
   * lui-même — le lien « gérer les types » d'une table) : on revient
   * au schéma, sinon l'utilisateur verrait un contenu sans onglet.
   */
  #leaveHiddenDataTypesTab(): void {
    if (!this.#hideDataTypes) {
      return;
    }
    const tab = this.#shadow.querySelector(DATA_TYPES_TAB_SELECTOR);
    if (tab?.classList.contains(CURRENT_TAB_CLASS)) {
      this.#shadow.querySelector<HTMLElement>(EDITOR_TAB_SELECTOR + ' button')?.click();
    }
  }

  #emitSelectionIfChanged(): void {
    const selection = this.selection;
    const ids = selection.map((s) => s.elementId).sort().join('|');
    if (ids === this.#lastSelectionIds) {
      return;
    }
    this.#lastSelectionIds = ids;
    this.#render();
    this.dispatchEvent(new CustomEvent(SELECTION_EVENT, {
      detail: { selection }
    }));
  }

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
    const name = options.nom
      ?? this.#delegates.resolveObjectName?.({
        cle: options.cle, type: options.type
      })
      ?? options.cle;
    const kind = options.kind ?? 'inputData';
    const position = options.position ?? this.#viewCenterFor(160, 80);

    return this.#mutateModel((model) => {
      const { href } = addStandaloneNode({
        definitions: model.definitions,
        drdIndex: 0,
        newNode: {
          type: NODE_TYPES[kind],
          bounds: {
            '@_x': position.x,
            '@_y': position.y,
            '@_width': 160,
            '@_height': 80
          }
        },
        externalModelsByNamespace: undefined
      });
      const id = href.startsWith('#') ? href.slice(1) : href;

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
    const fallback = { x: 80, y: 80 };
    const pane = this.#shadow.querySelector(PANE_SELECTOR);
    const viewport = this.#shadow.querySelector<HTMLElement>(VIEWPORT_SELECTOR);
    const match = viewport?.style.transform.match(VIEWPORT_TRANSFORM);
    if (!pane || !match) {
      return fallback;
    }
    const box = pane.getBoundingClientRect();
    const [ tx, ty, zoom ] = match.slice(1).map(Number);
    if (box.width === 0 || box.height === 0 || !(zoom > 0)) {
      return fallback;
    }
    return {
      x: Math.round((box.width / 2 - tx) / zoom - width / 2),
      y: Math.round((box.height / 2 - ty) / zoom - height / 2)
    };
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
        target['@_name'] = objet.nom;
        if ('variable' in target && target.variable) {
          target.variable['@_name'] = objet.nom;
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
    this.#assertWritable(operation);
    const state = this.#openState(operation);
    this.#assertShape(state.model, elementId, operation);
    const { fond, trait, police, traitStyle } = style;
    if (fond !== undefined || trait !== undefined
      || police !== undefined) {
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
    if (traitStyle === 'solid') {
      this.#strokeStyles.delete(elementId);
    } else {
      this.#strokeStyles.set(elementId, traitStyle);
    }
    this.#strokeSheet.replaceSync(strokeStylesCss(this.#strokeStyles));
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
   * Le schéma courant en SVG (la vignette de la galerie), produit
   * par l'éditeur embarqué.
   */
  async getDiagramSvg(): Promise<string> {
    this.#openState('getDiagramSvg');
    // l'éditeur rend undefined tant que son instance reactflow
    // n'est pas enregistrée (course au montage) : on insiste
    for (let attempt = 0; attempt < 300; attempt += 1) {
      const svg = await this.#editorRef.current?.getDiagramSvg();
      if (svg) {
        return svg;
      }
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    throw this.#fail('editeur_indisponible',
      'The editor produced no SVG in time.', 'getDiagramSvg');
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
    const uuid = typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID()
      : String(Date.now());
    const name = esc(options?.name ?? 'Nouvelle décision');
    const namespace = esc(
      options?.namespace ?? 'https://urban-dmn.example/' + uuid);
    return '<?xml version="1.0" encoding="UTF-8"?>\n'
      + '<definitions'
      + ' xmlns="https://www.omg.org/spec/DMN/20230324/MODEL/"'
      + ' xmlns:dmndi="https://www.omg.org/spec/DMN/20230324/DMNDI/"'
      + ' xmlns:dc="http://www.omg.org/spec/DMN/20180521/DC/"'
      + ' xmlns:di="http://www.omg.org/spec/DMN/20180521/DI/"'
      + ` id="_${ uuid }" name="${ name }" namespace="${ namespace }">\n`
      + `  <dmndi:DMNDI>\n`
      + `    <dmndi:DMNDiagram id="_${ uuid }-drd" />\n`
      + `  </dmndi:DMNDI>\n`
      + '</definitions>\n';
  }

  refreshReferencedNames(objects: ReadonlyArray<HostObject>): number {
    this.#assertWritable('refreshReferencedNames');
    const state = this.#openState('refreshReferencedNames');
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
    for (let attempt = 0; attempt < 60; attempt += 1) {
      // attendre que KIE ait reçu le modèle courant : une décision
      // créée juste avant (addReferencedNode) n'existe pas encore
      // pour lui, et l'ouvrir le ferait planter (rendu React
      // asynchrone)
      if (this.#editorRef.current && this.#state.kind === 'open'
        && this.#committedModel === this.#state.model) {
        this.#editorRef.current.openBoxedExpressionEditor(id);
        return id;
      }
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    throw this.#fail('editeur_indisponible',
      'The editor did not mount in time.', operation);
  }

  /**
   * Returns to the diagram view. KIE exposes no API for this: the
   * editor's own "Back to Diagram" control is clicked (workaround,
   * see docs/faisabilite.md). No-op when the diagram is shown.
   */
  closeDecisionTable(): void {
    const back = this.#shadow.querySelector<HTMLElement>(
      BACK_TO_DIAGRAM_SELECTOR);
    back?.click();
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
    this.#state = { ...state, model };
    this.#render();
    this.dispatchEvent(new CustomEvent(CHANGE_EVENT));
    return result;
  }

  #onModelChange = (model: Normalized<DmnLatestModel>): void => {
    if (this.#state.kind !== 'open') {
      return;
    }
    this.#state = { ...this.#state, model };
    // Rendre AUSSITÔT à KIE le modèle qu'il vient d'émettre. KIE
    // réinitialise son état sur toute prop `model` d'identité
    // nouvelle, et n'émet qu'après un délai (debounce) : sans ce
    // rendu, le rendu suivant — déclenché par la sélection du nouvel
    // élément, par exemple — lui repassait CE modèle alors qu'il
    // avait déjà avancé, et effaçait le geste en cours. C'était le
    // bug « un dépôt sur deux perdu » (epic Retours d'intégration
    // Ossie) : l'utilisateur devait refaire chaque geste une fois
    // sur deux.
    this.#render();
    if (!this.#readOnly) {
      this.dispatchEvent(new CustomEvent(CHANGE_EVENT));
    }
  };

  /** Le dernier modèle que l'éditeur KIE a effectivement reçu. */
  #committedModel: Normalized<DmnLatestModel> | null = null;

  #onModelCommitted = (model: Normalized<DmnLatestModel> | null): void => {
    this.#committedModel = model;
  };

  #onOpenedNodeChange = (nodeId: string | undefined): void => {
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
  };

  #render(): void {
    const candidate = this.#attachCandidate();
    this.#root?.render(
      <View
        state={this.#state}
        readOnly={this.#readOnly}
        attachLabel={candidate
          ? candidate.nom || candidate.elementId
          : null}
        onAttach={this.#onAttach}
        onModelChange={this.#onModelChange}
        editorRef={this.#editorRef}
        onOpenedNodeChange={this.#onOpenedNodeChange}
        onModelCommitted={this.#onModelCommitted}
      />
    );
  }
}
