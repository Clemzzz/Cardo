import dagre from 'dagre';
import type { Position } from '../../core/types';

export interface LayoutNodeInput {
  id: string;
  width?: number;
  height?: number;
}

export interface LayoutEdgeInput {
  source: string;
  target: string;
  /** Keep this edge's direction fixed even when undirected BFS orientation is enabled (e.g. inheritance). */
  directed?: boolean;
}

export interface AutoLayoutOptions {
  /** Re-orient undirected edges via BFS from central nodes so bipartite MCD graphs flow E-A-E-A instead of stacking all entities on the left. */
  undirected?: boolean;
  nodesep?: number;
  ranksep?: number;
  edgesep?: number;
}

function snap(value: number, grid = 10): number {
  return Math.round(value / grid) * grid;
}

function orientEdgesForReadability(
  nodes: LayoutNodeInput[],
  edges: LayoutEdgeInput[]
): Array<{ source: string; target: string }> {
  const nodeIds = new Set(nodes.map((n) => n.id));
  const adjacency = new Map<string, Set<string>>();
  for (const id of nodeIds) adjacency.set(id, new Set());

  const fixedEdges: Array<{ source: string; target: string }> = [];
  const undirectedEdges: Array<{ source: string; target: string }> = [];

  for (const e of edges) {
    if (!nodeIds.has(e.source) || !nodeIds.has(e.target) || e.source === e.target) continue;
    adjacency.get(e.source)!.add(e.target);
    adjacency.get(e.target)!.add(e.source);
    if (e.directed) {
      fixedEdges.push({ source: e.source, target: e.target });
    } else {
      undirectedEdges.push({ source: e.source, target: e.target });
    }
  }

  // BFS depth from highest-degree node in each connected component
  const depth = new Map<string, number>();
  const byDegreeDesc = [...nodeIds].sort(
    (a, b) => (adjacency.get(b)?.size ?? 0) - (adjacency.get(a)?.size ?? 0)
  );

  for (const start of byDegreeDesc) {
    if (depth.has(start)) continue;
    depth.set(start, 0);
    const queue = [start];
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      const curDepth = depth.get(cur)!;
      const neighbors = [...(adjacency.get(cur) ?? [])].sort(
        (a, b) => (adjacency.get(b)?.size ?? 0) - (adjacency.get(a)?.size ?? 0)
      );
      for (const next of neighbors) {
        if (!depth.has(next)) {
          depth.set(next, curDepth + 1);
          queue.push(next);
        }
      }
    }
  }

  const seenPairs = new Set<string>();
  const result: Array<{ source: string; target: string }> = [];

  for (const e of fixedEdges) {
    const key = `${e.source}->${e.target}`;
    if (!seenPairs.has(key)) {
      seenPairs.add(key);
      result.push(e);
    }
  }

  for (const e of undirectedEdges) {
    const da = depth.get(e.source) ?? 0;
    const db = depth.get(e.target) ?? 0;
    const oriented = da <= db ? { source: e.source, target: e.target } : { source: e.target, target: e.source };
    const pairKey = [oriented.source, oriented.target].sort().join('__');
    if (!seenPairs.has(pairKey)) {
      seenPairs.add(pairKey);
      result.push(oriented);
    }
  }

  return result;
}

export function computeAutoLayout(
  nodes: LayoutNodeInput[],
  edges: LayoutEdgeInput[],
  direction: 'LR' | 'TB' = 'LR',
  options: AutoLayoutOptions = {}
): Record<string, Position> {
  if (nodes.length === 0) return {};

  const {
    undirected = false,
    nodesep = 90,
    ranksep = 150,
    edgesep = 40,
  } = options;

  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const connectedIds = new Set<string>();
  for (const e of edges) {
    if (nodeMap.has(e.source) && nodeMap.has(e.target) && e.source !== e.target) {
      connectedIds.add(e.source);
      connectedIds.add(e.target);
    }
  }

  const connectedNodes = connectedIds.size > 0 ? nodes.filter((n) => connectedIds.has(n.id)) : nodes;
  const isolatedNodes = connectedIds.size > 0 ? nodes.filter((n) => !connectedIds.has(n.id)) : [];

  const orientedEdges = undirected
    ? orientEdgesForReadability(connectedNodes, edges)
    : edges
        .filter((e) => nodeMap.has(e.source) && nodeMap.has(e.target) && e.source !== e.target)
        .filter((e, idx, arr) => arr.findIndex((x) => x.source === e.source && x.target === e.target) === idx);

  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: direction,
    ranker: 'network-simplex',
    nodesep,
    ranksep,
    edgesep,
    marginx: 50,
    marginy: 50,
  });

  for (const n of connectedNodes) {
    g.setNode(n.id, { width: n.width ?? 210, height: n.height ?? 130 });
  }
  for (const e of orientedEdges) {
    g.setEdge(e.source, e.target);
  }

  dagre.layout(g);

  const positions: Record<string, Position> = {};
  let minX = Infinity;
  let maxY = 50;

  for (const n of connectedNodes) {
    const pos = g.node(n.id);
    if (pos) {
      const w = n.width ?? 210;
      const h = n.height ?? 130;
      const x = snap(pos.x - w / 2);
      const y = snap(pos.y - h / 2);
      positions[n.id] = { x, y };
      minX = Math.min(minX, x);
      maxY = Math.max(maxY, y + h);
    }
  }

  // Place isolated / unlinked nodes (e.g. notes or draft entities) in a clean row below the main graph
  if (isolatedNodes.length > 0) {
    let cursorX = Number.isFinite(minX) ? minX : 50;
    const rowY = snap(maxY + 80);
    for (const n of isolatedNodes) {
      const w = n.width ?? 210;
      positions[n.id] = { x: snap(cursorX), y: rowY };
      cursorX += w + 50;
    }
  }

  return positions;
}

export function pickSmartHandles(
  a: Position,
  b: Position,
  aSize?: { width: number; height: number },
  bSize?: { width: number; height: number }
): { aHandle: string; bHandle: string } {
  const ax = a.x + (aSize?.width ?? 0) / 2;
  const ay = a.y + (aSize?.height ?? 0) / 2;
  const bx = b.x + (bSize?.width ?? 0) / 2;
  const by = b.y + (bSize?.height ?? 0) / 2;
  const dx = bx - ax;
  const dy = by - ay;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? { aHandle: 'right', bHandle: 'left' } : { aHandle: 'left', bHandle: 'right' };
  }
  return dy >= 0 ? { aHandle: 'bottom', bHandle: 'top' } : { aHandle: 'top', bHandle: 'bottom' };
}
