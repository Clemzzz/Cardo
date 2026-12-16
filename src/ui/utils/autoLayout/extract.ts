import type { Position } from '../../../core/types';
import type { AutoLayoutView, LayoutEdgeInput, LayoutNodeInput } from './types';

export interface FlowNodeLike {
  id: string;
  type?: string;
  position: Position;
  selected?: boolean;
  measured?: {
    width?: number;
    height?: number;
  };
  data?: Record<string, unknown>;
}

export interface FlowEdgeLike {
  id: string;
  source: string;
  target: string;
}

export interface InternalNodeLike {
  measured?: {
    width?: number;
    height?: number;
  };
}

function extractNodeMeta(node: FlowNodeLike): LayoutNodeInput['meta'] {
  const data = node.data;
  if (!data || typeof data !== 'object') return undefined;

  if (node.type === 'mcdEntity') {
    const entity = data.entity as { attributes?: unknown[] } | undefined;
    return { attrCount: entity?.attributes?.length ?? 0 };
  }
  if (node.type === 'mcdAssociation') {
    const assoc = data.association as { attributes?: unknown[] } | undefined;
    return { attrCount: assoc?.attributes?.length ?? 0 };
  }
  if (node.type === 'mldTable') {
    const table = data.table as { columns?: unknown[] } | undefined;
    return { colCount: table?.columns?.length ?? 0 };
  }
  if (node.type === 'mctOperation') {
    const op = data.operation as { actions?: unknown[] } | undefined;
    return { actionCount: op?.actions?.length ?? 0 };
  }
  return undefined;
}

function extractNodePinned(node: FlowNodeLike): boolean {
  const data = node.data;
  if (!data || typeof data !== 'object') return false;
  for (const key of ['entity', 'association', 'inheritance', 'constraint', 'note', 'table', 'actor', 'event', 'sync', 'operation']) {
    const item = data[key] as { pinned?: boolean } | undefined;
    if (item && typeof item.pinned === 'boolean') return item.pinned;
  }
  return false;
}

/**
 * Build LayoutNodeInput[] from React Flow nodes, reading real rendered dimensions
 * from `getInternalNode(id)?.measured` (since controlled `nodes` memoized from the
 * store do not carry `measured`).
 */
export function buildLayoutNodesFromFlow(
  nodes: FlowNodeLike[],
  getInternalNode?: (id: string) => InternalNodeLike | undefined
): LayoutNodeInput[] {
  return nodes.map((n) => {
    const internalMeasured = getInternalNode?.(n.id)?.measured;
    const measured =
      internalMeasured &&
      typeof internalMeasured.width === 'number' &&
      internalMeasured.width > 0 &&
      typeof internalMeasured.height === 'number' &&
      internalMeasured.height > 0
        ? internalMeasured
        : n.measured;

    return {
      id: n.id,
      type: n.type,
      position: n.position,
      measured,
      pinned: extractNodePinned(n),
      meta: extractNodeMeta(n),
    };
  });
}

export function buildLayoutEdgesFromFlow(edges: FlowEdgeLike[]): LayoutEdgeInput[] {
  return edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
  }));
}

type AutoLayoutTrigger = () => void;
const layoutTriggers = new Map<AutoLayoutView, AutoLayoutTrigger>();

export function registerAutoLayoutTrigger(view: AutoLayoutView, trigger: AutoLayoutTrigger): () => void {
  layoutTriggers.set(view, trigger);
  return () => {
    if (layoutTriggers.get(view) === trigger) {
      layoutTriggers.delete(view);
    }
  };
}

export function triggerAutoLayoutForView(view: AutoLayoutView): boolean {
  const trigger = layoutTriggers.get(view);
  if (!trigger) return false;
  trigger();
  return true;
}
