/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * The DRD on screen, on React Flow 11: React Flow brings the view
 * (pan, zoom), selection, dragging, resizing and connecting; the
 * DRAWING of nodes and edges is the one of the exports
 * (src/drd/shapes.ts), so that screen and exports cannot drift apart.
 *
 * The view never writes the model: every gesture ends in ONE call to
 * the element (`onCreate`, `onMove`, `onConnect`, `onRename`,
 * `onDelete`), which applies it and emits one `urban-dmn-change`.
 * Positions shown during a drag or a resize are a local overlay,
 * dropped when the model comes back with the result.
 */

import * as React from 'react';
import ReactFlow, {
  Background,
  BackgroundVariant,
  Handle,
  NodeResizer,
  Panel,
  Position,
  ReactFlowProvider,
  useNodesInitialized,
  useReactFlow,
  useStore,
  useStoreApi,
  type Connection,
  type Edge,
  type EdgeChange,
  type EdgeProps,
  type Node,
  type NodeChange,
  type NodeProps
} from 'reactflow';

import {
  CONTAINER_OPACITY, DASHES, edgePath, MARKERS, nodeLabel, nodeShape,
  NODE_OPACITY, paint, type Box
} from './shapes.ts';
import { nodeSizeOf, readDiagram, type DrdEdge, type DrdNode } from './diagram.ts';
import { reanchor, relationFor } from './mutations.ts';

/** What the element asks of the view, beyond props. */
export interface DrdViewApi {
  /** Top-left corner for a `width × height` box centred in the visible area, or null. */
  viewCenterFor(width: number, height: number): { x: number; y: number } | null;
  /** Frames the whole drawing for reading (see READING_FIT); false when nothing to frame. */
  fit(): boolean;
}

/** The gestures, applied by the element (one model write each). */
export interface DrdEditHandlers {
  /** Creates a node of DMN nature `kind` centred on `point`; returns its id. */
  onCreate(kind: string, point: { x: number; y: number }): string | null;
  onMove(id: string, box: Box): void;
  /** True when the link was created (the norm allows it). */
  onConnect(sourceId: string, targetId: string): boolean;
  onRename(id: string, name: string): void;
  onDelete(nodeIds: string[], edgeIds: string[]): void;
}

export interface DrdViewProps extends DrdEditHandlers {
  definitions: any;
  strokeStyles: ReadonlyMap<string, 'dashed' | 'dotted'>;
  readOnly: boolean;
  /** Changes on every `setXml`: the view is then framed on the drawing. */
  fitKey: number;
  onSelectionChange(ids: string[]): void;
  /**
   * Selection asked by the host (`select`): applied each time `seq`
   * changes, replacing the current one. Null: nothing asked.
   */
  requestedSelection: { ids: readonly string[]; seq: number } | null;
  /** Opens the decision table of a decision (offered on a selected decision). */
  onOpenTable(id: string): void;
  apiRef: React.MutableRefObject<DrdViewApi | null>;
}

const CONTAINERS = new Set([ 'decisionService', 'group' ]);
const TRANSLUCENT = new Set([ 'decisionService', 'group', 'textAnnotation' ]);
/** Grid the gestures snap to — the one files drawn with KIE used. */
const GRID = 20;
const snap = (n: number) => Math.round(n / GRID) * GRID;
/** MIME type of a palette drag (the kind travels in the data). */
const PALETTE_MIME = 'application/x-urban-dmn-node';

/** The palette, in French, in the norm's order. */
const PALETTE: Array<{ kind: string; label: string }> = [
  { kind: 'decision', label: 'Décision' },
  { kind: 'inputData', label: 'Donnée d\'entrée' },
  { kind: 'businessKnowledgeModel', label: 'Modèle de connaissance' },
  { kind: 'knowledgeSource', label: 'Source de connaissance' },
  { kind: 'decisionService', label: 'Service de décision' },
  { kind: 'group', label: 'Groupe' },
  { kind: 'textAnnotation', label: 'Annotation' }
];

interface NodeData {
  node: DrdNode;
  dash?: string;
  readOnly: boolean;
  editing: boolean;
  onStartEdit(id: string): void;
  onEndEdit(id: string, name: string | null): void;
  onResizeEnd(id: string, box: Box): void;
}
interface EdgeData { edge: DrdEdge }

/** The label being edited, in place, over the node. */
function NameEditor({ node, onEnd }: { node: DrdNode; onEnd(name: string | null): void }) {
  const ref = React.useRef<HTMLTextAreaElement>(null);
  const done = React.useRef(false);
  React.useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const end = (name: string | null) => {
    if (!done.current) {
      done.current = true;
      onEnd(name);
    }
  };
  return (
    <textarea
      ref={ref}
      className="urban-dmn-name-editor nodrag nowheel"
      aria-label="Nom"
      defaultValue={node.label}
      onKeyDown={(e) => {
        e.stopPropagation(); // ni Suppr ni raccourcis de la vue pendant la saisie
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          end(e.currentTarget.value);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          end(null);
        }
      }}
      onBlur={(e) => end(e.currentTarget.value)}
    />
  );
}

/**
 * A node: the SVG of the exports, at the origin of its own box. Its
 * target handle is a point at the center, reached through React
 * Flow's connection radius (a link dropped anywhere on the node
 * lands); its source handle is the dot shown on hover.
 */
const DmnNode = React.memo(function DmnNode({ id, data, selected }: NodeProps<NodeData>) {
  const { node, dash } = data;
  const box = { x: 0, y: 0, width: node.width, height: node.height };
  const fill = paint('fill', node.style?.['dmndi:FillColor'],
    TRANSLUCENT.has(node.kind) ? CONTAINER_OPACITY : NODE_OPACITY, '#ffffff');
  const stroke = paint('stroke', node.style?.['dmndi:StrokeColor'], 1, '#000000');
  const markup = nodeShape(node.kind, box, fill, stroke, dash)
    + (data.editing ? '' : nodeLabel(node.kind, node.label, box, node.style));
  return (
    <>
      {!data.readOnly && (
        <NodeResizer isVisible={selected && !data.editing} minWidth={40} minHeight={30}
          lineClassName="urban-dmn-resize-line" handleClassName="urban-dmn-resize-handle"
          onResizeEnd={(_, p) => data.onResizeEnd(id,
            { x: p.x, y: p.y, width: p.width, height: p.height })} />
      )}
      <Handle type="target" position={Position.Top} className="urban-dmn-handle-target"
        isConnectable={!data.readOnly} />
      <svg className="urban-dmn-node-svg" width={node.width} height={node.height}
        overflow="visible" dangerouslySetInnerHTML={{ __html: markup }}
        onDoubleClick={() => !data.readOnly && data.onStartEdit(id)} />
      {data.editing && (
        <NameEditor node={node} onEnd={(name) => data.onEndEdit(id, name)} />
      )}
      {!data.readOnly && (
        <Handle type="source" position={Position.Right} className="urban-dmn-handle-source"
          title="Relier" isConnectable />
      )}
    </>
  );
});

const DmnEdge = React.memo(function DmnEdge({ data, selected }: EdgeProps<EdgeData>) {
  if (!data) {
    return null;
  }
  const d = 'M ' + data.edge.points.map((p) => `${ p.x },${ p.y }`).join(' L ');
  return (
    <g className={selected ? 'urban-dmn-edge selected' : 'urban-dmn-edge'}>
      {/* une bande invisible large : un trait d'un pixel ne se clique pas */}
      <path d={d} fill="none" stroke="transparent" strokeWidth={12} />
      <g dangerouslySetInnerHTML={{ __html: edgePath(data.edge.kind, data.edge.points) }} />
    </g>
  );
});

const nodeTypes = { dmn: DmnNode };
const edgeTypes = { dmn: DmnEdge };

/** At most 100 % (a lone node is not blown up), at least the minimum. */
const FIT_OPTIONS = { maxZoom: 1, minZoom: 0.1, padding: 0.1, duration: 0 };

/**
 * Cadrage « pour consulter » (méthode fit() et bouton « Tout afficher ») :
 * contrairement au cadrage d'ouverture, plafonné à 100 %, il AGRANDIT un
 * petit dessin jusqu'au zoom maximal de la vue (2) : le schéma doit être
 * assez grand pour être lu sur un grand écran. L'ouverture
 * garde son plafond pour ne pas changer ce qu'Ossie voit au chargement.
 */
const READING_FIT = { maxZoom: 2, minZoom: 0.1, padding: 0.1, duration: 200 };

/** Controls in French (React Flow's own carry English titles). */
function Controls() {
  const flow = useReactFlow();
  return (
    <Panel position="bottom-right" className="urban-dmn-controls">
      <button type="button" title="Zoom avant" aria-label="Zoom avant"
        onClick={() => flow.zoomIn({ duration: 200 })}>+</button>
      <button type="button" title="Zoom arrière" aria-label="Zoom arrière"
        onClick={() => flow.zoomOut({ duration: 200 })}>−</button>
      <button type="button" title="Tout afficher" aria-label="Tout afficher"
        onClick={() => flow.fitView(READING_FIT)}>⤢</button>
    </Panel>
  );
}

function Palette({ onPlace }: { onPlace(kind: string): void }) {
  return (
    <Panel position="top-left" className="urban-dmn-palette" aria-label="Palette">
      {PALETTE.map(({ kind, label }) => (
        <button key={kind} type="button" draggable title={label} aria-label={label}
          className={'urban-dmn-palette-item urban-dmn-palette-' + kind}
          onDragStart={(e) => {
            e.dataTransfer.setData(PALETTE_MIME, kind);
            e.dataTransfer.effectAllowed = 'copy';
          }}
          onClick={() => onPlace(kind)}>
          {/* dessinée à la taille d'un vrai nœud puis réduite : les
            * biseaux et ondulations des formes sont en valeurs absolues,
            * illisibles dessinés directement en 28 × 20 */}
          <svg width="30" height="20" viewBox="0 0 168 112" aria-hidden="true"
            dangerouslySetInnerHTML={{
              __html: nodeShape(kind, { x: 4, y: 4, width: 160, height: 104 },
                'fill="#ffffff"', 'stroke="#151515"', undefined)
            }} />
        </button>
      ))}
    </Panel>
  );
}

/**
 * Frames the view on the drawing after each `setXml` (`fitKey`). It
 * waits for React Flow to have MEASURED the nodes and for the view to
 * have a size: an element hidden at `setXml` (a host tab shown later)
 * is framed when it gets a size, not left on the origin.
 */
function FitOnOpen({ fitKey, probe }: {
  fitKey: number;
  /** A node of the new drawing and where it must be: the store is up to date when it is there. */
  probe: { id: string; x: number; y: number } | null;
}) {
  const hasNodes = probe !== null;
  const flow = useReactFlow();
  const initialized = useNodesInitialized();
  const width = useStore((s) => s.width);
  const height = useStore((s) => s.height);
  const done = React.useRef(-1);
  React.useEffect(() => {
    if (done.current === fitKey || !hasNodes || !initialized
      || width === 0 || height === 0) {
      return;
    }
    // Une image plus tard : cet effet passe AVANT celui par lequel
    // React Flow recopie les nouveaux nœuds dans son magasin (ordre
    // des effets enfants) — cadrer tout de suite cadrerait l'ancien
    // dessin. Et fitView rend false, sans rien faire, tant que les
    // tailles de tous les nœuds ne sont pas connues : on réessaie
    // quelques images, et on ne marque le cadrage fait que s'il a eu
    // lieu.
    let frame = 0;
    let tries = 0;
    const attempt = () => {
      // un second setXml peut réutiliser des ids : React Flow garde
      // alors les tailles mesurées, et fitView « réussit » sur les
      // ANCIENNES positions si son magasin n'a pas encore les
      // nouvelles — on attend de les y voir
      const node = probe ? flow.getNode(probe.id) : undefined;
      const fresh = node?.positionAbsolute
        && node.positionAbsolute.x === probe?.x && node.positionAbsolute.y === probe?.y;
      if (fresh && flow.fitView(FIT_OPTIONS)) {
        done.current = fitKey;
      } else if (++tries < 30) {
        frame = requestAnimationFrame(attempt);
      }
    };
    frame = requestAnimationFrame(attempt);
    return () => cancelAnimationFrame(frame);
  }, [ fitKey, hasNodes, probe, initialized, width, height, flow ]);
  return null;
}

/**
 * Size of the diagram view, measured in the DOM at call time rather
 * than read from React Flow's store: right after `closeDecisionTable()`
 * the diagram layer is still hidden (React renders later) and the
 * store holds a stale or fallback size (500 × 500) — the centre came
 * out wrong (ticket e1bfc780). A hidden layer takes, once shown, the
 * whole box of its parent (`width/height: 100%`): that box is measured
 * instead.
 */
function measureView(domNode: HTMLElement | null): { width: number; height: number } {
  const own = domNode?.getBoundingClientRect();
  if (own && own.width > 0 && own.height > 0) {
    return own;
  }
  const parent = domNode?.closest('.urban-dmn-editor-layer')?.parentElement
    ?.getBoundingClientRect();
  return parent ?? { width: 0, height: 0 };
}

function useViewCenter() {
  const flow = useReactFlow();
  const store = useStoreApi();
  return React.useCallback((w: number, h: number) => {
    const { width, height } = measureView(store.getState().domNode);
    if (width === 0 || height === 0) {
      return null;
    }
    const { x, y, zoom } = flow.getViewport();
    return {
      x: Math.round((width / 2 - x) / zoom - w / 2),
      y: Math.round((height / 2 - y) / zoom - h / 2)
    };
  }, [ flow, store ]);
}

function ApiBridge({ apiRef }: { apiRef: DrdViewProps['apiRef'] }) {
  const viewCenterFor = useViewCenter();
  const flow = useReactFlow();
  React.useEffect(() => {
    apiRef.current = {
      viewCenterFor,
      // fitView rend false sans rien faire tant que les nœuds ne sont pas
      // mesurés, ou s'il n'y en a aucun
      fit: () => flow.fitView(READING_FIT)
    };
    return () => {
      apiRef.current = null;
    };
  }, [ apiRef, viewCenterFor ]);
  return null;
}

type Overlay = ReadonlyMap<string, Partial<Box>>;

function Flow(props: DrdViewProps) {
  const flow = useReactFlow();
  const viewCenterFor = useViewCenter();
  const data = React.useMemo(() => readDiagram(props.definitions),
    [ props.definitions ]);

  // La sélection est tenue ici : les nœuds sont pilotés par le modèle
  // (props), et React Flow ne peut marquer « sélectionné » qu'un
  // nœud dont on lui rend l'état par onNodesChange.
  const [ selectedNodes, setSelectedNodes ] = React.useState<ReadonlySet<string>>(new Set());
  const [ selectedEdges, setSelectedEdges ] = React.useState<ReadonlySet<string>>(new Set());
  const [ editing, setEditing ] = React.useState<string | null>(null);
  // positions et tailles pendant un glisser / un redimensionnement
  const [ overlay, setOverlay ] = React.useState<Overlay>(new Map());
  React.useEffect(() => {
    // un nouveau document efface la sélection et l'édition en cours
    setSelectedNodes(new Set());
    setSelectedEdges(new Set());
    setEditing(null);
  }, [ props.fitKey ]);
  // sélection demandée par l'hôte : un prop numéroté plutôt qu'un appel
  // sur apiRef, car l'hôte peut appeler select() juste après setXml,
  // avant que la vue ne soit montée (le rendu React est asynchrone) ;
  // déclaré APRÈS l'effacement ci-dessus pour s'appliquer au montage
  const requested = props.requestedSelection;
  // la sélection demandée est amenée dans l'écran (contrat de select) ;
  // tenu à part car la vue peut ne pas avoir encore de taille (montage,
  // table ouverte qui masque le schéma) : on attend qu'elle en ait une
  const reveal = React.useRef<readonly string[] | null>(null);
  React.useEffect(() => {
    if (requested) {
      setSelectedNodes(new Set(requested.ids));
      setSelectedEdges(new Set());
      reveal.current = requested.ids;
    }
  }, [ requested ]);
  const viewWidth = useStore((s) => s.width);
  const viewHeight = useStore((s) => s.height);
  React.useEffect(() => {
    const ids = reveal.current;
    if (!ids || viewWidth === 0 || viewHeight === 0) {
      return;
    }
    reveal.current = null;
    const targets = data.nodes.filter((n) => ids.includes(n.id));
    if (targets.length === 0) {
      return;
    }
    const left = Math.min(...targets.map((n) => n.x));
    const top = Math.min(...targets.map((n) => n.y));
    const right = Math.max(...targets.map((n) => n.x + n.width));
    const bottom = Math.max(...targets.map((n) => n.y + n.height));
    const { x, y, zoom } = flow.getViewport();
    // déjà entièrement visible : on ne bouge pas la vue (l'utilisateur
    // garde ses repères) ; sinon on centre, au MÊME zoom — select ne
    // doit pas changer l'échelle choisie par l'utilisateur
    if (left >= -x / zoom && top >= -y / zoom
      && right <= (viewWidth - x) / zoom && bottom <= (viewHeight - y) / zoom) {
      return;
    }
    flow.setViewport({
      x: viewWidth / 2 - ((left + right) / 2) * zoom,
      y: viewHeight / 2 - ((top + bottom) / 2) * zoom,
      zoom
    });
  }, [ requested, viewWidth, viewHeight, data, flow ]);
  React.useEffect(() => {
    // le modèle est revenu (avec le résultat du geste, ou un autre
    // document) : la surcouche n'a plus lieu d'être
    setOverlay(new Map());
  }, [ data ]);

  const boxes = React.useMemo(() => new Map(data.nodes.map((n) => {
    const o = overlay.get(n.id);
    return [ n.id, { x: o?.x ?? n.x, y: o?.y ?? n.y,
      width: o?.width ?? n.width, height: o?.height ?? n.height } ];
  })), [ data, overlay ]);

  const { onMove, onRename, readOnly } = props;
  const onStartEdit = React.useCallback((id: string) => setEditing(id), []);
  const onEndEdit = React.useCallback((id: string, name: string | null) => {
    setEditing(null);
    if (name !== null) {
      onRename(id, name);
    }
  }, [ onRename ]);
  const onResizeEnd = React.useCallback((id: string, box: Box) => onMove(id, {
    x: snap(box.x), y: snap(box.y), width: snap(box.width), height: snap(box.height)
  }), [ onMove ]);

  const nodes: Node<NodeData>[] = React.useMemo(() => data.nodes.map((node) => {
    const box = boxes.get(node.id) as Box;
    return {
      id: node.id,
      type: 'dmn',
      position: { x: box.x, y: box.y },
      style: { width: box.width, height: box.height },
      selected: selectedNodes.has(node.id),
      draggable: !readOnly && editing !== node.id,
      // conteneurs sous les liens, comme dans les exports
      zIndex: CONTAINERS.has(node.kind) ? -1 : 1,
      data: { node: { ...node, ...box }, readOnly, editing: editing === node.id,
        dash: DASHES[props.strokeStyles.get(node.id) ?? ''],
        onStartEdit, onEndEdit, onResizeEnd }
    };
  }), [ data, boxes, props.strokeStyles, selectedNodes, readOnly, editing,
    onStartEdit, onEndEdit, onResizeEnd ]);

  const edges: Edge<EdgeData>[] = React.useMemo(() => data.edges.map((edge) => {
    const moved = overlay.has(edge.source) || overlay.has(edge.target);
    const points = moved
      ? reanchor(edge.points, boxes.get(edge.source) as Box, boxes.get(edge.target) as Box)
      : edge.points;
    return {
      id: edge.id, source: edge.source, target: edge.target, type: 'dmn',
      selected: selectedEdges.has(edge.id),
      data: { edge: { ...edge, points } }
    };
  }), [ data, boxes, overlay, selectedEdges ]);

  const applySelection = (changes: Array<NodeChange | EdgeChange>,
    set: React.Dispatch<React.SetStateAction<ReadonlySet<string>>>) => {
    const selects = changes.filter((c) => c.type === 'select') as
      Array<{ id: string; selected: boolean }>;
    if (selects.length === 0) {
      return;
    }
    set((previous) => {
      const next = new Set(previous);
      for (const change of selects) {
        if (change.selected) {
          next.add(change.id);
        } else {
          next.delete(change.id);
        }
      }
      return next;
    });
  };

  const onNodesChange = React.useCallback((changes: NodeChange[]) => {
    applySelection(changes, setSelectedNodes);
    // glisser / redimensionner : on montre, on n'écrit qu'à la fin
    const live = changes.filter((c) => (c.type === 'position' && c.position)
      || (c.type === 'dimensions' && c.resizing && c.dimensions));
    if (live.length) {
      setOverlay((previous) => {
        const next = new Map(previous);
        for (const c of live) {
          if (c.type === 'position' && c.position) {
            next.set(c.id, { ...next.get(c.id), x: c.position.x, y: c.position.y });
          } else if (c.type === 'dimensions' && c.dimensions) {
            next.set(c.id, { ...next.get(c.id), width: c.dimensions.width,
              height: c.dimensions.height });
          }
        }
        return next;
      });
    }
  }, []);
  const onEdgesChange = React.useCallback(
    (changes: EdgeChange[]) => applySelection(changes, setSelectedEdges), []);

  const onNodeDragStop = React.useCallback((_: unknown, __: Node, moved: Node[]) => {
    for (const node of moved) {
      const box = boxes.get(node.id);
      if (box) {
        onMove(node.id, { x: snap(node.position.x), y: snap(node.position.y),
          width: box.width, height: box.height });
      }
    }
  }, [ boxes, onMove ]);

  const probe = React.useMemo(() => data.nodes.length
    ? { id: data.nodes[0].id, x: data.nodes[0].x, y: data.nodes[0].y } : null, [ data ]);

  const kinds = React.useMemo(() => new Map(data.nodes.map((n) => [ n.id, n.kind ])),
    [ data ]);
  const isValidConnection = React.useCallback((c: Connection) =>
    Boolean(c.source && c.target && c.source !== c.target
      && relationFor(kinds.get(c.source) ?? '', kinds.get(c.target) ?? '')),
  [ kinds ]);
  const { onConnect } = props;
  const handleConnect = React.useCallback((c: Connection) => {
    if (c.source && c.target) {
      onConnect(c.source, c.target);
    }
  }, [ onConnect ]);

  const { onCreate, onDelete } = props;
  const create = React.useCallback((kind: string, point: { x: number; y: number }) => {
    const id = onCreate(kind, point);
    if (id) {
      // le nouvel élément est sélectionné : on le voit, et on peut
      // aussitôt le renommer, le relier ou le supprimer
      setSelectedNodes(new Set([ id ]));
      setSelectedEdges(new Set());
    }
  }, [ onCreate ]);
  const placeAtCenter = React.useCallback((kind: string) => {
    const size = nodeSizeOf(kind);
    const corner = viewCenterFor(size.width, size.height) ?? { x: 80, y: 80 };
    create(kind, { x: corner.x + size.width / 2, y: corner.y + size.height / 2 });
  }, [ create, viewCenterFor ]);

  const deleteSelection = React.useCallback(() => {
    if (selectedNodes.size || selectedEdges.size) {
      onDelete([ ...selectedNodes ], [ ...selectedEdges ]);
    }
  }, [ onDelete, selectedNodes, selectedEdges ]);

  // une seule décision sélectionnée : sa table s'ouvre d'une commande
  // (le double-clic renomme, comme partout sur le schéma)
  const openable = selectedNodes.size === 1 && selectedEdges.size === 0
    && kinds.get([ ...selectedNodes ][0]) === 'decision' ? [ ...selectedNodes ][0] : null;

  const { onSelectionChange } = props;
  const knownIds = React.useMemo(() => new Set(data.nodes.map((n) => n.id)), [ data ]);
  React.useEffect(() => {
    // un nœud supprimé du modèle n'est plus sélectionné
    onSelectionChange([ ...selectedNodes ].filter((id) => knownIds.has(id)));
  }, [ selectedNodes, knownIds, onSelectionChange ]);

  return (
    <div className="urban-dmn-flow"
      onKeyDown={(e) => {
        // Suppr : un seul geste, une seule écriture — plutôt que la
        // suppression de React Flow, qui sépare nœuds et liens
        if (!readOnly && (e.key === 'Delete' || e.key === 'Backspace')
          && !(e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement)) {
          e.preventDefault();
          deleteSelection();
        }
      }}
      onDragOver={(e) => {
        if (!readOnly && e.dataTransfer.types.includes(PALETTE_MIME)) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }
      }}
      onDrop={(e) => {
        const kind = e.dataTransfer.getData(PALETTE_MIME);
        if (readOnly || !kind) {
          return;
        }
        e.preventDefault();
        create(kind, flow.screenToFlowPosition({ x: e.clientX, y: e.clientY }));
      }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        nodesDraggable={!readOnly}
        nodesConnectable={!readOnly}
        elementsSelectable
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeDragStop={onNodeDragStop}
        onConnect={handleConnect}
        isValidConnection={isValidConnection}
        connectionRadius={100}
        deleteKeyCode={null}
        snapToGrid
        snapGrid={[ GRID, GRID ]}
        minZoom={0.1}
        maxZoom={2}
        zoomOnDoubleClick={false}
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={GRID} />
        <Controls />
        {!readOnly && <Palette onPlace={placeAtCenter} />}
        {(openable || (!readOnly && (selectedNodes.size > 0 || selectedEdges.size > 0))) && (
          <Panel position="top-right" className="urban-dmn-commands">
            {openable && (
              <button type="button" className="urban-dmn-open-table"
                onClick={() => props.onOpenTable(openable)}>
                Ouvrir la table
              </button>
            )}
            {!readOnly && (selectedNodes.size > 0 || selectedEdges.size > 0) && (
              <button type="button" onClick={deleteSelection} title="Supprimer (Suppr)">
                Supprimer
              </button>
            )}
          </Panel>
        )}
        <FitOnOpen fitKey={props.fitKey} probe={probe} />
        <ApiBridge apiRef={props.apiRef} />
        {nodes.length === 0 && (
          <Panel position="top-center" className="urban-dmn-empty">
            Schéma vide{readOnly ? '' : ' — glisser un élément depuis la palette'}
          </Panel>
        )}
        {data.generated && (
          <Panel position="top-center" className="urban-dmn-generated">
            Ce fichier n'a pas de schéma : disposition proposée par l'éditeur
          </Panel>
        )}
      </ReactFlow>
    </div>
  );
}

export function DrdView(props: DrdViewProps) {
  return (
    <div className="urban-dmn-drd">
      {/* les marqueurs de flèche, une fois : url(#…) se résout dans le
        * shadow root, où vit cette vue */}
      <svg className="urban-dmn-markers" aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: MARKERS }} />
      {/* une instance React Flow neuve par document (setXml) : React
        * Flow oublie la mesure d'un nœud dont l'id revient d'un fichier
        * à l'autre, sans la refaire si sa taille n'a pas changé — le
        * cadrage attendait alors indéfiniment. Repartir de zéro remet
        * aussi la sélection et l'édition en cours à vide. */}
      <ReactFlowProvider key={props.fitKey}>
        <Flow {...props} />
      </ReactFlowProvider>
    </div>
  );
}
