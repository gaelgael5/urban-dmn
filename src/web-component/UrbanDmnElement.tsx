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
  type HostObject,
  type ReferenceEntry,
  type SetXmlOptions,
  type UrbanDmnApi,
  type UrbanDmnDelegates,
  type UrbanDmnNodeStyle,
  type UrbanDmnSummary
} from '../contract/types.ts';
import {
  listReferences, referenceOf, refreshNames, setReferenceOn
} from '../references.ts';
import {
  dmndiStyleOf, setDmndiStyleOn, shapeOf, strokeStylesCss
} from '../node-style.ts';
import { componentStyleSheet, editorStyleSheet } from './styles.ts';

type State =
  | { kind: 'empty' }
  | { kind: 'error'; message: string }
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
}) {
  const { state } = props;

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
      <DmnEditor
        ref={props.editorRef}
        model={state.model}
        originalVersion={state.marshaller.originalVersion}
        onModelChange={props.onModelChange}
        onOpenedBoxedExpressionEditorNodeChange={props.onOpenedNodeChange}
        isReadOnly={props.readOnly}
        locale="en"
      />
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
  #readOnly = false;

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
    return [ 'hide-properties-panel', 'readonly' ];
  }

  attributeChangedCallback(name: string): void {
    if (name === 'hide-properties-panel') {
      this.hidePropertiesPanel = this.hasAttribute('hide-properties-panel');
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
    this.#selectionObserver = new MutationObserver(
      () => this.#emitSelectionIfChanged());
    this.#selectionObserver.observe(this.#container, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: [ 'class' ]
    });
  }

  disconnectedCallback(): void {
    this.#selectionObserver?.disconnect();
    this.#selectionObserver = null;
    this.#root?.unmount();
    this.#root = null;
  }

  setXml(xml: string, options?: SetXmlOptions): void {
    try {
      if (!xml || xml.trim() === '') {
        throw new Error('The document is empty.');
      }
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
      this.#state = {
        kind: 'error',
        message: error instanceof Error ? error.message : String(error)
      };
    }
    this.#render();
  }

  getXml(): string {
    if (this.#state.kind !== 'open') {
      throw new Error('No DMN model is open.');
    }
    return this.#state.marshaller.builder.build(this.#state.model);
  }

  /** Les éléments du schéma actuellement sélectionnés. */
  get selection(): SelectedElement[] {
    if (this.#state.kind !== 'open') {
      return [];
    }
    const definitions = this.#state.model.definitions;
    const out: SelectedElement[] = [];
    for (const node of this.#shadow.querySelectorAll(
      '.react-flow__node.selected')) {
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
   * L'élément rattachable visé par la commande « Rattacher » : une
   * seule Input Data ou Knowledge Source sélectionnée, un délégué
   * `attach` fourni, et pas de lecture seule.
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
    return candidate.nature === 'inputData'
      || candidate.nature === 'knowledgeSource'
      ? candidate
      : null;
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
          kind: candidate.nature as 'inputData' | 'knowledgeSource',
          reference: candidate.reference
        });
        if (objet) {
          this.setElementReference(candidate.elementId, objet);
        }
      } catch {
        // l'hôte a annulé ou échoué : rien ne change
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
    this.#assertWritable();
    this.#openState();
    const name = options.nom
      ?? this.#delegates.resolveObjectName?.({
        cle: options.cle, type: options.type
      })
      ?? options.cle;
    const kind = options.kind ?? 'inputData';

    return this.#mutateModel((model) => {
      const { href } = addStandaloneNode({
        definitions: model.definitions,
        drdIndex: 0,
        newNode: {
          type: NODE_TYPES[kind],
          bounds: {
            '@_x': options.position?.x ?? 80,
            '@_y': options.position?.y ?? 80,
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
        throw new Error('The created node was not found in the model.');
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
   * Pose (ou remplace) la référence hôte d'une Input Data ou d'une
   * Knowledge Source EXISTANTE — la face programmatique de la
   * commande « Rattacher ». Renomme l'élément si `nom` est donné.
   * Une seule référence par élément.
   */
  setElementReference(
    elementId: string,
    objet: { cle: string; type?: string; nom?: string }
  ): void {
    this.#assertWritable();
    const state = this.#openState();
    const element = (state.model.definitions.drgElement ?? []).find(
      (e) => e['@_id'] === elementId);
    if (!element) {
      throw new Error('Élément introuvable : ' + elementId);
    }
    if (element.__$$element !== 'inputData'
      && element.__$$element !== 'knowledgeSource') {
      throw new Error(
        'Seules les Input Data et Knowledge Sources se rattachent '
        + '(élément ' + element.__$$element + ').');
    }
    this.#mutateModel((model) => {
      const target = (model.definitions.drgElement ?? []).find(
        (e) => e['@_id'] === elementId);
      if (!target) {
        throw new Error('Élément introuvable : ' + elementId);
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
    this.#assertWritable();
    const state = this.#openState();
    if (!shapeOf(state.model.definitions, elementId)) {
      throw new Error(
        'Élément sans shape dans le diagramme : ' + elementId);
    }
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
    const state = this.#openState();
    if (!shapeOf(state.model.definitions, elementId)) {
      throw new Error(
        'Élément sans shape dans le diagramme : ' + elementId);
    }
    return {
      ...dmndiStyleOf(state.model.definitions, elementId),
      traitStyle: this.#strokeStyles.get(elementId)
    };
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
    const state = this.#openState();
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
    this.#openState();
    // l'éditeur rend undefined tant que son instance reactflow
    // n'est pas enregistrée (course au montage) : on insiste
    for (let attempt = 0; attempt < 300; attempt += 1) {
      const svg = await this.#editorRef.current?.getDiagramSvg();
      if (svg) {
        return svg;
      }
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    throw new Error('L’éditeur n’a pas produit de SVG.');
  }

  /**
   * Résumé du modèle ouvert, pour les cartes de galerie de l'hôte
   * (compteurs + références) — l'hôte ne parse jamais de DMN.
   */
  getSummary(): UrbanDmnSummary {
    const state = this.#openState();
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
    this.#assertWritable();
    const state = this.#openState();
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
    const state = this.#openState();
    const decisions = (state.model.definitions.drgElement ?? []).filter(
      (e) => e.__$$element === 'decision');
    const id = nodeId
      ?? (decisions.find(
        (d) => d.expression?.__$$element === 'decisionTable')
        ?? decisions[0])?.['@_id'];
    if (!id) {
      throw new Error('The model has no decision.');
    }
    for (let attempt = 0; attempt < 60; attempt += 1) {
      if (this.#editorRef.current) {
        this.#editorRef.current.openBoxedExpressionEditor(id);
        return id;
      }
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    throw new Error('The editor did not mount.');
  }

  /**
   * Returns to the diagram view. KIE exposes no API for this: the
   * editor's own "Back to Diagram" control is clicked (workaround,
   * see docs/faisabilite.md). No-op when the diagram is shown.
   */
  closeDecisionTable(): void {
    const back = this.#shadow.querySelector<HTMLElement>(
      '.kie-dmn-editor--boxed-expression-back');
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

  #openState() {
    if (this.#state.kind !== 'open') {
      throw new Error('No DMN model is open.');
    }
    return this.#state;
  }

  #assertWritable(): void {
    if (this.#readOnly) {
      throw new Error(
        'Composant en lecture seule : modification refusée.');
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
    const state = this.#openState();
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
    if (!this.#readOnly) {
      this.dispatchEvent(new CustomEvent(CHANGE_EVENT));
    }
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
      />
    );
  }
}
