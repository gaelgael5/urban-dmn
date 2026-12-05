/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * The DRD on screen, on React Flow 11: React Flow brings the view
 * (pan, zoom), selection, and later dragging and connecting; the
 * DRAWING of nodes and edges is the one of the exports
 * (src/drd/shapes.ts), so that screen and exports cannot drift apart.
 */

import * as React from 'react';
import ReactFlow, {
  Background,
  BackgroundVariant,
  Handle,
  Panel,
  Position,
  ReactFlowProvider,
  useNodesInitialized,
  useReactFlow,
  useStore,
  type Edge,
  type EdgeChange,
  type EdgeProps,
  type Node,
  type NodeChange,
  type NodeProps
} from 'reactflow';

import {
  CONTAINER_OPACITY, DASHES, edgePath, MARKERS, nodeLabel, nodeShape,
  NODE_OPACITY, paint
} from './shapes.ts';
import { readDiagram, type DrdEdge, type DrdNode } from './diagram.ts';

/** What the element asks of the view, beyond props. */
export interface DrdViewApi {
  /** Top-left corner for a `width × height` box centred in the visible area, or null. */
  viewCenterFor(width: number, height: number): { x: number; y: number } | null;
}

export interface DrdViewProps {
  definitions: any;
  strokeStyles: ReadonlyMap<string, 'dashed' | 'dotted'>;
  /** Changes on every `setXml`: the view is then framed on the drawing. */
  fitKey: number;
  onSelectionChange(ids: string[]): void;
  apiRef: React.MutableRefObject<DrdViewApi | null>;
}

const CONTAINERS = new Set([ 'decisionService', 'group' ]);
const TRANSLUCENT = new Set([ 'decisionService', 'group', 'textAnnotation' ]);

interface NodeData { node: DrdNode; dash?: string }
interface EdgeData { edge: DrdEdge }

/**
 * A node: the SVG of the exports, at the origin of its own box. The
 * two handles are invisible: React Flow needs them to draw an edge
 * at all, but the edge follows its DMNDI waypoints, not the handles.
 */
const DmnNode = React.memo(function DmnNode({ data }: NodeProps<NodeData>) {
  const { node, dash } = data;
  const box = { x: 0, y: 0, width: node.width, height: node.height };
  const fill = paint('fill', node.style?.['dmndi:FillColor'],
    TRANSLUCENT.has(node.kind) ? CONTAINER_OPACITY : NODE_OPACITY, '#ffffff');
  const stroke = paint('stroke', node.style?.['dmndi:StrokeColor'], 1, '#000000');
  const markup = nodeShape(node.kind, box, fill, stroke, dash)
    + nodeLabel(node.kind, node.label, box, node.style);
  return (
    <>
      <Handle type="target" position={Position.Top} className="urban-dmn-handle" isConnectable={false} />
      <svg className="urban-dmn-node-svg" width={node.width} height={node.height}
        overflow="visible" dangerouslySetInnerHTML={{ __html: markup }} />
      <Handle type="source" position={Position.Bottom} className="urban-dmn-handle" isConnectable={false} />
    </>
  );
});

const DmnEdge = React.memo(function DmnEdge({ data, selected }: EdgeProps<EdgeData>) {
  if (!data) {
    return null;
  }
  return (
    <g className={selected ? 'urban-dmn-edge selected' : 'urban-dmn-edge'}
      dangerouslySetInnerHTML={{ __html: edgePath(data.edge.kind, data.edge.points) }} />
  );
});

const nodeTypes = { dmn: DmnNode };
const edgeTypes = { dmn: DmnEdge };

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
        onClick={() => flow.fitView(FIT_OPTIONS)}>⤢</button>
    </Panel>
  );
}

/** At most 100 % (a lone node is not blown up), at least the minimum. */
const FIT_OPTIONS = { maxZoom: 1, minZoom: 0.1, padding: 0.1, duration: 0 };

/**
 * Frames the view on the drawing after each `setXml` (`fitKey`). It
 * waits for React Flow to have MEASURED the nodes and for the view to
 * have a size: an element hidden at `setXml` (a host tab shown later)
 * is framed when it gets a size, not left on the origin.
 */
function FitOnOpen({ fitKey, hasNodes }: { fitKey: number; hasNodes: boolean }) {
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
      if (flow.fitView(FIT_OPTIONS)) {
        done.current = fitKey;
      } else if (++tries < 30) {
        frame = requestAnimationFrame(attempt);
      }
    };
    frame = requestAnimationFrame(attempt);
    return () => cancelAnimationFrame(frame);
  }, [ fitKey, hasNodes, initialized, width, height, flow ]);
  return null;
}

function ApiBridge({ apiRef }: { apiRef: DrdViewProps['apiRef'] }) {
  const flow = useReactFlow();
  const width = useStore((s) => s.width);
  const height = useStore((s) => s.height);
  React.useEffect(() => {
    apiRef.current = {
      viewCenterFor(w, h) {
        if (width === 0 || height === 0) {
          return null;
        }
        const { x, y, zoom } = flow.getViewport();
        return {
          x: Math.round((width / 2 - x) / zoom - w / 2),
          y: Math.round((height / 2 - y) / zoom - h / 2)
        };
      }
    };
    return () => {
      apiRef.current = null;
    };
  }, [ apiRef, flow, width, height ]);
  return null;
}

function Flow(props: DrdViewProps) {
  const data = React.useMemo(() => readDiagram(props.definitions),
    [ props.definitions ]);
  // La sélection est tenue ici : les nœuds sont pilotés par le modèle
  // (props), et React Flow ne peut marquer « sélectionné » qu'un
  // nœud dont on lui rend l'état par onNodesChange.
  const [ selectedNodes, setSelectedNodes ] = React.useState<ReadonlySet<string>>(new Set());
  const [ selectedEdges, setSelectedEdges ] = React.useState<ReadonlySet<string>>(new Set());
  React.useEffect(() => {
    // un nouveau document efface la sélection
    setSelectedNodes(new Set());
    setSelectedEdges(new Set());
  }, [ props.fitKey ]);

  const nodes: Node<NodeData>[] = React.useMemo(() => data.nodes.map((node) => ({
    id: node.id,
    type: 'dmn',
    position: { x: node.x, y: node.y },
    style: { width: node.width, height: node.height },
    selected: selectedNodes.has(node.id),
    // conteneurs sous les liens, comme dans les exports
    zIndex: CONTAINERS.has(node.kind) ? -1 : 1,
    data: { node, dash: DASHES[props.strokeStyles.get(node.id) ?? ''] }
  })), [ data, props.strokeStyles, selectedNodes ]);
  const edges: Edge<EdgeData>[] = React.useMemo(() => data.edges.map((edge) => ({
    id: edge.id, source: edge.source, target: edge.target, type: 'dmn',
    selected: selectedEdges.has(edge.id),
    data: { edge }
  })), [ data, selectedEdges ]);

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
  const onNodesChange = React.useCallback(
    (changes: NodeChange[]) => applySelection(changes, setSelectedNodes), []);
  const onEdgesChange = React.useCallback(
    (changes: EdgeChange[]) => applySelection(changes, setSelectedEdges), []);

  const { onSelectionChange } = props;
  const knownIds = React.useMemo(() => new Set(data.nodes.map((n) => n.id)),
    [ data ]);
  React.useEffect(() => {
    // un nœud supprimé du modèle n'est plus sélectionné
    onSelectionChange([ ...selectedNodes ].filter((id) => knownIds.has(id)));
  }, [ selectedNodes, knownIds, onSelectionChange ]);

  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      edgeTypes={edgeTypes}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable
      onNodesChange={onNodesChange}
      onEdgesChange={onEdgesChange}
      minZoom={0.1}
      maxZoom={2}
      zoomOnDoubleClick={false}
      proOptions={{ hideAttribution: true }}
    >
      <Background variant={BackgroundVariant.Dots} gap={20} />
      <Controls />
      <FitOnOpen fitKey={props.fitKey} hasNodes={nodes.length > 0} />
      <ApiBridge apiRef={props.apiRef} />
      {nodes.length === 0 && (
        <Panel position="top-center" className="urban-dmn-empty">
          Schéma vide
        </Panel>
      )}
      {data.generated && (
        <Panel position="top-center" className="urban-dmn-generated">
          Ce fichier n'a pas de schéma : disposition proposée par l'éditeur
        </Panel>
      )}
    </ReactFlow>
  );
}

export function DrdView(props: DrdViewProps) {
  return (
    <div className="urban-dmn-drd">
      {/* les marqueurs de flèche, une fois : url(#…) se résout dans le
        * shadow root, où vit cette vue */}
      <svg className="urban-dmn-markers" aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: MARKERS }} />
      <ReactFlowProvider>
        <Flow {...props} />
      </ReactFlowProvider>
    </div>
  );
}
