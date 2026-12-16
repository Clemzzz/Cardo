import type { ELK, ElkNode } from 'elkjs/lib/elk-api';
import type { Position } from '../../../core/types';
import { getViewStrategy } from './strategies';
import type {
  AutoLayoutDirection,
  AutoLayoutOptions,
  AutoLayoutSpacing,
  AutoLayoutView,
  LayoutEdgeInput,
  LayoutNodeInput,
  SpacingValues,
} from './types';

const RANDOM_SEED = 42;
const GRID_SIZE = 10;
const COLLISION_PADDING = 12;
const MAX_COLLISION_PASSES = 30;

let elkInstancePromise: Promise<ELK> | null = null;

async function getElk(): Promise<ELK> {
  if (!elkInstancePromise) {
    elkInstancePromise = import('elkjs/lib/elk.bundled.js').then((mod) => {
      const Ctor = ((mod as { default?: unknown }).default ?? mod) as new () => ELK;
      return new Ctor();
    });
  }
  return elkInstancePromise;
}

function snap(value: number, grid = GRID_SIZE): number {
  return Math.round(value / grid) * grid;
}

interface SizedNode {
  id: string;
  type?: string;
  width: number;
  height: number;
  position: Position;
}

interface SimpleEdge {
  source: string;
  target: string;
  directed: boolean;
}

/**
 * Compute directed reachability map for fixed directed edges so undirected edges
 * never introduce cycles that could cause ELK to reverse a fixed directed edge
 * (e.g. MCD inheritance parent -> inh -> child).
 */
function computeDirectedReachability(
  nodeIds: Set<string>,
  fixedEdges: SimpleEdge[]
): Map<string, Set<string>> {
  const dirAdj = new Map<string, string[]>();
  for (const id of nodeIds) dirAdj.set(id, []);
  for (const e of fixedEdges) {
    dirAdj.get(e.source)?.push(e.target);
  }
  const reachable = new Map<string, Set<string>>();
  for (const start of nodeIds) {
    const visited = new Set<string>();
    const stack = [...(dirAdj.get(start) ?? [])];
    while (stack.length > 0) {
      const cur = stack.pop()!;
      if (visited.has(cur)) continue;
      visited.add(cur);
      for (const nxt of dirAdj.get(cur) ?? []) {
        if (!visited.has(nxt)) stack.push(nxt);
      }
    }
    reachable.set(start, visited);
  }
  return reachable;
}

function orientEdgesForReadability(
  nodes: SizedNode[],
  edges: SimpleEdge[]
): Array<{ source: string; target: string }> {
  const nodeIds = new Set(nodes.map((n) => n.id));
  const adjacency = new Map<string, Set<string>>();
  const fixedOutCount = new Map<string, number>();
  const fixedInCount = new Map<string, number>();

  for (const id of nodeIds) {
    adjacency.set(id, new Set());
    fixedOutCount.set(id, 0);
    fixedInCount.set(id, 0);
  }

  const fixedEdges: SimpleEdge[] = [];
  const undirectedEdges: SimpleEdge[] = [];

  for (const e of edges) {
    if (!nodeIds.has(e.source) || !nodeIds.has(e.target) || e.source === e.target) continue;
    adjacency.get(e.source)!.add(e.target);
    adjacency.get(e.target)!.add(e.source);
    if (e.directed) {
      fixedEdges.push(e);
      fixedOutCount.set(e.source, (fixedOutCount.get(e.source) ?? 0) + 1);
      fixedInCount.set(e.target, (fixedInCount.get(e.target) ?? 0) + 1);
    } else {
      undirectedEdges.push(e);
    }
  }

  const reachable = computeDirectedReachability(nodeIds, fixedEdges);

  const typeMap = new Map(nodes.map((n) => [n.id, n.type]));

  // Seed BFS from directed roots (parents of inheritances) first, then highest-degree nodes,
  // preferring entities over associations on ties so associations sit between entities,
  // tie-breaking deterministically by node id.
  const orderedStarts = [...nodeIds].sort((a, b) => {
    const aDirRoot = (fixedOutCount.get(a) ?? 0) > 0 && (fixedInCount.get(a) ?? 0) === 0 ? 1 : 0;
    const bDirRoot = (fixedOutCount.get(b) ?? 0) > 0 && (fixedInCount.get(b) ?? 0) === 0 ? 1 : 0;
    if (aDirRoot !== bDirRoot) return bDirRoot - aDirRoot;
    const degDiff = (adjacency.get(b)?.size ?? 0) - (adjacency.get(a)?.size ?? 0);
    if (degDiff !== 0) return degDiff;
    const aEnt = typeMap.get(a) === 'mcdEntity' ? 1 : 0;
    const bEnt = typeMap.get(b) === 'mcdEntity' ? 1 : 0;
    if (aEnt !== bEnt) return bEnt - aEnt;
    return a.localeCompare(b);
  });

  const depth = new Map<string, number>();
  for (const start of orderedStarts) {
    if (depth.has(start)) continue;
    depth.set(start, 0);
    const queue = [start];
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      const curDepth = depth.get(cur)!;
      const neighbors = [...(adjacency.get(cur) ?? [])].sort((a, b) => {
        const degDiff = (adjacency.get(b)?.size ?? 0) - (adjacency.get(a)?.size ?? 0);
        if (degDiff !== 0) return degDiff;
        return a.localeCompare(b);
      });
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

  // Fixed directed edges always come first and keep their exact direction
  for (const e of fixedEdges) {
    const key = `${e.source}->${e.target}`;
    if (!seenPairs.has(key)) {
      seenPairs.add(key);
      result.push({ source: e.source, target: e.target });
    }
  }

  // Track directed graph incrementally so adding an undirected edge never creates a cycle
  // that reverses a fixed directed path
  const hasFixedEdges = fixedEdges.length > 0;
  for (const e of undirectedEdges) {
    let oriented: { source: string; target: string };
    if (hasFixedEdges && reachable.get(e.source)?.has(e.target)) {
      oriented = { source: e.source, target: e.target };
    } else if (hasFixedEdges && reachable.get(e.target)?.has(e.source)) {
      oriented = { source: e.target, target: e.source };
    } else {
      const da = depth.get(e.source) ?? 0;
      const db = depth.get(e.target) ?? 0;
      if (da < db) {
        oriented = { source: e.source, target: e.target };
      } else if (db < da) {
        oriented = { source: e.target, target: e.source };
      } else {
        // Deterministic tie-break on equal BFS depth
        oriented = e.source.localeCompare(e.target) <= 0
          ? { source: e.source, target: e.target }
          : { source: e.target, target: e.source };
      }
    }

    const pairKey = [oriented.source, oriented.target].sort().join('__');
    if (!seenPairs.has(pairKey)) {
      seenPairs.add(pairKey);
      result.push(oriented);
    }
  }

  return result;
}

function splitConnectedComponents(
  nodes: SizedNode[],
  edges: SimpleEdge[]
): { components: Array<{ nodes: SizedNode[]; edges: SimpleEdge[] }>; isolated: SizedNode[] } {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const adj = new Map<string, Set<string>>();
  for (const n of nodes) adj.set(n.id, new Set());

  const validEdges: SimpleEdge[] = [];
  for (const e of edges) {
    if (!nodeMap.has(e.source) || !nodeMap.has(e.target) || e.source === e.target) continue;
    adj.get(e.source)!.add(e.target);
    adj.get(e.target)!.add(e.source);
    validEdges.push(e);
  }

  const visited = new Set<string>();
  const components: Array<{ nodes: SizedNode[]; edges: SimpleEdge[] }> = [];
  const isolated: SizedNode[] = [];

  const sortedNodes = [...nodes].sort((a, b) => a.id.localeCompare(b.id));
  for (const n of sortedNodes) {
    if (visited.has(n.id)) continue;
    if ((adj.get(n.id)?.size ?? 0) === 0) {
      visited.add(n.id);
      isolated.push(n);
      continue;
    }

    const compIds = new Set<string>();
    const queue = [n.id];
    visited.add(n.id);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      compIds.add(cur);
      const nbrs = [...(adj.get(cur) ?? [])].sort((a, b) => a.localeCompare(b));
      for (const nxt of nbrs) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }

    const compNodes = [...compIds]
      .sort((a, b) => a.localeCompare(b))
      .map((id) => nodeMap.get(id)!);
    const compEdges = validEdges.filter((e) => compIds.has(e.source) && compIds.has(e.target));
    components.push({ nodes: compNodes, edges: compEdges });
  }

  // Largest components first, tie-break deterministically by first node id
  components.sort((a, b) => {
    if (b.nodes.length !== a.nodes.length) return b.nodes.length - a.nodes.length;
    return a.nodes[0].id.localeCompare(b.nodes[0].id);
  });

  return { components, isolated };
}

async function layoutComponentWithElk(
  elk: ELK,
  nodes: SizedNode[],
  edges: SimpleEdge[],
  direction: AutoLayoutDirection,
  spacing: SpacingValues,
  undirected: boolean
): Promise<{ positions: Record<string, Position>; width: number; height: number }> {
  const oriented = undirected
    ? orientEdgesForReadability(nodes, edges)
    : edges
        .filter((e) => e.source !== e.target)
        .filter((e, idx, arr) => arr.findIndex((x) => x.source === e.source && x.target === e.target) === idx)
        .map((e) => ({ source: e.source, target: e.target }));

  // Sort edges deterministically (fixed directed edges already first if undirected)
  const elkGraph: ElkNode = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': direction === 'TB' ? 'DOWN' : 'RIGHT',
      'elk.randomSeed': String(RANDOM_SEED),
      'elk.spacing.nodeNode': String(spacing.nodeNode),
      'elk.layered.spacing.nodeNodeBetweenLayers': String(spacing.betweenLayers),
      'elk.spacing.edgeNode': String(spacing.edgeNode),
      'elk.layered.spacing.edgeNodeBetweenLayers': String(spacing.edgeNode),
      'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
      'elk.layered.crossingMinimization.greedySwitch.type': 'TWO_SIDED',
      'elk.layered.thoroughness': '25',
      'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
      'elk.layered.nodePlacement.bk.fixedAlignment': 'BALANCED',
      'elk.layered.cycleBreaking.strategy': 'GREEDY',
    },
    children: nodes.map((n) => ({
      id: n.id,
      width: n.width,
      height: n.height,
    })),
    edges: oriented.map((e, idx) => ({
      id: `e_${idx}`,
      sources: [e.source],
      targets: [e.target],
    })),
  };

  const laid = await elk.layout(elkGraph);
  const sizeMap = new Map(nodes.map((n) => [n.id, n]));
  const rawPos: Record<string, Position> = {};
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const ch of laid.children ?? []) {
    const x = ch.x ?? 0;
    const y = ch.y ?? 0;
    const sz = sizeMap.get(ch.id)!;
    rawPos[ch.id] = { x, y };
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x + sz.width);
    maxY = Math.max(maxY, y + sz.height);
  }

  const positions: Record<string, Position> = {};
  const offsetX = Number.isFinite(minX) ? minX : 0;
  const offsetY = Number.isFinite(minY) ? minY : 0;
  for (const n of nodes) {
    const p = rawPos[n.id] ?? { x: 0, y: 0 };
    positions[n.id] = {
      x: snap(p.x - offsetX),
      y: snap(p.y - offsetY),
    };
  }

  return {
    positions,
    width: Math.max(0, maxX - offsetX),
    height: Math.max(0, maxY - offsetY),
  };
}

/**
 * Simple safety-net collision resolver: only nudges overlapping boxes apart,
 * never moving fixed (pinned / unselected) nodes.
 */
function resolveCollisionsSafetyNet(
  allNodes: SizedNode[],
  positions: Record<string, Position>,
  fixedIds: Set<string>,
  padding = COLLISION_PADDING
): void {
  const ordered = [...allNodes].sort((a, b) => a.id.localeCompare(b.id));

  for (let pass = 0; pass < MAX_COLLISION_PASSES; pass++) {
    let movedAny = false;

    for (let i = 0; i < ordered.length; i++) {
      for (let j = i + 1; j < ordered.length; j++) {
        const a = ordered[i];
        const b = ordered[j];
        const aFixed = fixedIds.has(a.id);
        const bFixed = fixedIds.has(b.id);
        if (aFixed && bFixed) continue;

        const pa = positions[a.id];
        const pb = positions[b.id];
        if (!pa || !pb) continue;

        const overlapX = Math.min(pa.x + a.width + padding, pb.x + b.width + padding) - Math.max(pa.x, pb.x);
        const overlapY = Math.min(pa.y + a.height + padding, pb.y + b.height + padding) - Math.max(pa.y, pb.y);

        if (overlapX > 0 && overlapY > 0) {
          movedAny = true;
          const acx = pa.x + a.width / 2;
          const acy = pa.y + a.height / 2;
          const bcx = pb.x + b.width / 2;
          const bcy = pb.y + b.height / 2;

          if (overlapX <= overlapY) {
            const sign = acx <= bcx ? 1 : -1;
            if (aFixed) {
              pb.x = snap(pb.x + sign * overlapX);
            } else if (bFixed) {
              pa.x = snap(pa.x - sign * overlapX);
            } else {
              const half = Math.ceil(overlapX / 2);
              pa.x = snap(pa.x - sign * half);
              pb.x = snap(pb.x + sign * half);
            }
          } else {
            const sign = acy <= bcy ? 1 : -1;
            if (aFixed) {
              pb.y = snap(pb.y + sign * overlapY);
            } else if (bFixed) {
              pa.y = snap(pa.y - sign * overlapY);
            } else {
              const half = Math.ceil(overlapY / 2);
              pa.y = snap(pa.y - sign * half);
              pb.y = snap(pb.y + sign * half);
            }
          }
        }
      }
    }

    if (!movedAny) break;
  }
}

export async function layoutDiagram(
  view: AutoLayoutView,
  nodes: LayoutNodeInput[],
  edges: LayoutEdgeInput[],
  options: AutoLayoutOptions = {}
): Promise<Record<string, Position>> {
  if (nodes.length === 0) return {};

  const strategy = getViewStrategy(view);
  const direction: AutoLayoutDirection = options.direction ?? strategy.defaultDirection;
  const spacingPreset: AutoLayoutSpacing = options.spacing ?? 'normal';
  const spacing = strategy.getSpacing(spacingPreset);

  const sizedNodes: SizedNode[] = nodes.map((n) => {
    const sz = strategy.resolveSize(n);
    return {
      id: n.id,
      type: n.type,
      width: sz.width,
      height: sz.height,
      position: n.position ? { x: n.position.x, y: n.position.y } : { x: 0, y: 0 },
    };
  });

  const selectedSet = new Set(options.selectedIds ?? []);
  const pinnedSet = new Set(options.pinnedIds ?? []);
  for (const n of nodes) {
    if (n.pinned) pinnedSet.add(n.id);
  }

  const fixedIds = new Set<string>();
  if (options.selectionOnly) {
    if (selectedSet.size === 0) {
      // No selection -> keep all positions untouched
      return Object.fromEntries(sizedNodes.map((n) => [n.id, { ...n.position }]));
    }
    for (const n of sizedNodes) {
      if (!selectedSet.has(n.id)) fixedIds.add(n.id);
    }
  }
  if (options.respectPinned) {
    for (const id of pinnedSet) fixedIds.add(id);
  }

  const movableNodes = sizedNodes.filter((n) => !fixedIds.has(n.id));
  const result: Record<string, Position> = {};
  for (const n of sizedNodes) {
    if (fixedIds.has(n.id)) {
      result[n.id] = { x: n.position.x, y: n.position.y };
    }
  }

  if (movableNodes.length === 0) {
    return result;
  }

  const movableIds = new Set(movableNodes.map((n) => n.id));
  const allPreparedEdges = strategy.prepareEdges(edges, nodes);
  const preparedEdges: SimpleEdge[] = allPreparedEdges
    .filter((e) => movableIds.has(e.source) && movableIds.has(e.target) && e.source !== e.target)
    .map((e) => ({
      source: e.source,
      target: e.target,
      directed: Boolean(e.directed),
    }));

  // Edges connecting a movable node to a fixed/pinned node (used to anchor free groups near pinned neighbors)
  const pinnedNeighborEdges: Array<{ movableId: string; pinnedId: string; pinnedIsSource: boolean }> = [];
  if (options.respectPinned && !options.selectionOnly && fixedIds.size > 0) {
    for (const e of allPreparedEdges) {
      if (e.source === e.target) continue;
      if (movableIds.has(e.source) && fixedIds.has(e.target)) {
        pinnedNeighborEdges.push({ movableId: e.source, pinnedId: e.target, pinnedIsSource: false });
      } else if (fixedIds.has(e.source) && movableIds.has(e.target)) {
        pinnedNeighborEdges.push({ movableId: e.target, pinnedId: e.source, pinnedIsSource: true });
      }
    }
  }

  const { components, isolated } = splitConnectedComponents(movableNodes, preparedEdges);
  const elk = await getElk();

  // Compute ELK layout per connected component
  const laidComponents: Array<{
    positions: Record<string, Position>;
    width: number;
    height: number;
  }> = [];

  for (const comp of components) {
    const laid = await layoutComponentWithElk(
      elk,
      comp.nodes,
      comp.edges,
      direction,
      spacing,
      strategy.undirected
    );
    laidComponents.push(laid);
  }

  // Pack connected components in a compact 2D shelf/grid
  const totalArea = laidComponents.reduce(
    (sum, c) => sum + (c.width + spacing.componentGap) * (c.height + spacing.componentGap),
    0
  );
  const maxCompWidth = laidComponents.reduce((m, c) => Math.max(m, c.width), 0);
  const targetRowWidth = Math.max(maxCompWidth, Math.sqrt(totalArea * 1.45));

  const margin = 50;
  let cursorX = margin;
  let cursorY = margin;
  let rowHeight = 0;
  let maxGridX = margin;
  let maxGridY = margin;

  const movablePositions: Record<string, Position> = {};

  for (const comp of laidComponents) {
    if (cursorX > margin && cursorX + comp.width > margin + targetRowWidth) {
      cursorX = margin;
      cursorY = snap(cursorY + rowHeight + spacing.componentGap);
      rowHeight = 0;
    }

    for (const [id, p] of Object.entries(comp.positions)) {
      movablePositions[id] = {
        x: snap(cursorX + p.x),
        y: snap(cursorY + p.y),
      };
    }

    cursorX = snap(cursorX + comp.width + spacing.componentGap);
    rowHeight = Math.max(rowHeight, comp.height);
    maxGridX = Math.max(maxGridX, cursorX - spacing.componentGap);
    maxGridY = Math.max(maxGridY, cursorY + rowHeight);
  }

  // Place isolated movable nodes in a compact wrapped grid below connected components
  if (isolated.length > 0) {
    const isolatedMaxWidth = Math.max(
      maxGridX - margin,
      isolated.reduce((m, n) => Math.max(m, n.width), 0) * 3 + spacing.isolatedGap * 2
    );
    let isoX = margin;
    let isoY = laidComponents.length > 0 ? snap(maxGridY + spacing.componentGap) : margin;
    let isoRowH = 0;

    for (const n of isolated) {
      if (isoX > margin && isoX + n.width > margin + isolatedMaxWidth) {
        isoX = margin;
        isoY = snap(isoY + isoRowH + spacing.isolatedGap);
        isoRowH = 0;
      }
      movablePositions[n.id] = { x: snap(isoX), y: snap(isoY) };
      isoX = snap(isoX + n.width + spacing.isolatedGap);
      isoRowH = Math.max(isoRowH, n.height);
    }
  }

  // When laying out a selection subset, anchor the new bounding box at the original selection's top-left
  if (options.selectionOnly && fixedIds.size > 0) {
    let origMinX = Infinity;
    let origMinY = Infinity;
    let newMinX = Infinity;
    let newMinY = Infinity;
    for (const n of movableNodes) {
      origMinX = Math.min(origMinX, n.position.x);
      origMinY = Math.min(origMinY, n.position.y);
      const np = movablePositions[n.id];
      if (np) {
        newMinX = Math.min(newMinX, np.x);
        newMinY = Math.min(newMinY, np.y);
      }
    }
    if (Number.isFinite(origMinX) && Number.isFinite(newMinX)) {
      const dx = origMinX - newMinX;
      const dy = origMinY - newMinY;
      for (const n of movableNodes) {
        const np = movablePositions[n.id];
        if (np) {
          np.x = snap(np.x + dx);
          np.y = snap(np.y + dy);
        }
      }
    }
  }

  // When respectPinned is enabled, anchor each movable group (connected component or isolated node)
  // that has edges to pinned nodes near the centroid of its pinned neighbors instead of the origin.
  if (pinnedNeighborEdges.length > 0) {
    const nodeById = new Map(sizedNodes.map((n) => [n.id, n]));
    const groups: string[][] = [
      ...components.map((c) => c.nodes.map((n) => n.id)),
      ...isolated.map((n) => [n.id]),
    ];

    for (const groupIds of groups) {
      const groupSet = new Set(groupIds);
      const links = pinnedNeighborEdges.filter((l) => groupSet.has(l.movableId));
      if (links.length === 0) continue;

      let sumDx = 0;
      let sumDy = 0;
      for (const link of links) {
        const mNode = nodeById.get(link.movableId)!;
        const pNode = nodeById.get(link.pinnedId)!;
        const mPos = movablePositions[link.movableId];
        const pPos = result[link.pinnedId];
        if (!mPos || !pPos) continue;

        const mCx = mPos.x + mNode.width / 2;
        const mCy = mPos.y + mNode.height / 2;
        const pCx = pPos.x + pNode.width / 2;
        const pCy = pPos.y + pNode.height / 2;

        // Place free neighbor right next to its pinned neighbor along the layout axis
        const sign = link.pinnedIsSource ? 1 : -1;
        const desiredCx =
          direction === 'LR'
            ? pCx + sign * (pNode.width / 2 + mNode.width / 2 + spacing.betweenLayers)
            : pCx;
        const desiredCy =
          direction === 'TB'
            ? pCy + sign * (pNode.height / 2 + mNode.height / 2 + spacing.betweenLayers)
            : pCy;

        sumDx += desiredCx - mCx;
        sumDy += desiredCy - mCy;
      }

      const shiftX = sumDx / links.length;
      const shiftY = sumDy / links.length;
      for (const id of groupIds) {
        const mp = movablePositions[id];
        if (mp) {
          mp.x = snap(mp.x + shiftX);
          mp.y = snap(mp.y + shiftY);
        }
      }
    }
  }

  for (const [id, p] of Object.entries(movablePositions)) {
    result[id] = p;
  }

  // Safety-net collision resolution (only triggers if boxes actually overlap, never moves fixed nodes)
  resolveCollisionsSafetyNet(sizedNodes, result, fixedIds);

  return result;
}
