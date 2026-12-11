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
}

export function computeAutoLayout(
  nodes: LayoutNodeInput[],
  edges: LayoutEdgeInput[],
  direction: 'LR' | 'TB' = 'LR'
): Record<string, Position> {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: direction, nodesep: 70, ranksep: 110, marginx: 40, marginy: 40 });

  for (const n of nodes) {
    g.setNode(n.id, { width: n.width ?? 210, height: n.height ?? 130 });
  }
  for (const e of edges) {
    g.setEdge(e.source, e.target);
  }

  dagre.layout(g);

  const positions: Record<string, Position> = {};
  for (const n of nodes) {
    const pos = g.node(n.id);
    if (pos) {
      positions[n.id] = {
        x: Math.round(pos.x - (n.width ?? 210) / 2),
        y: Math.round(pos.y - (n.height ?? 130) / 2),
      };
    }
  }
  return positions;
}
