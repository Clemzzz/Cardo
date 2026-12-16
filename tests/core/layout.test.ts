import { describe, it, expect } from 'vitest';
import {
  buildLayoutNodesFromFlow,
  getViewStrategy,
  layoutDiagram,
  pickSmartHandles,
  type FlowNodeLike,
  type LayoutNodeInput,
} from '../../src/ui/utils/autoLayout';
import type { Position } from '../../src/core/types';
import {
  buildLargeMcdProject,
  extractMcdGraph,
  extractMldGraph,
  loadProjectFixture,
} from '../fixtures/largeMcd';

function countOverlaps(
  view: 'mcd' | 'mld' | 'mct' | 'mcc',
  nodes: LayoutNodeInput[],
  positions: Record<string, Position>
): number {
  const strategy = getViewStrategy(view);
  const boxes = nodes.map((n) => {
    const sz = strategy.resolveSize(n);
    const p = positions[n.id];
    return { id: n.id, x: p.x, y: p.y, w: sz.width, h: sz.height };
  });

  let overlaps = 0;
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      if (a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y) {
        overlaps++;
      }
    }
  }
  return overlaps;
}

describe('autoLayout (elkjs layered) & pickSmartHandles', () => {
  it('lays out undirected MCD chains progressively (E - A - E - A - E) with associations between entities', async () => {
    const nodes: LayoutNodeInput[] = [
      { id: 'ent_client', type: 'mcdEntity', width: 200, height: 120 },
      { id: 'ent_commande', type: 'mcdEntity', width: 200, height: 120 },
      { id: 'ent_produit', type: 'mcdEntity', width: 200, height: 120 },
      { id: 'assoc_passer', type: 'mcdAssociation', width: 150, height: 48 },
      { id: 'assoc_contenir', type: 'mcdAssociation', width: 150, height: 48 },
    ];
    const edges = [
      { source: 'ent_client', target: 'assoc_passer' },
      { source: 'ent_commande', target: 'assoc_passer' },
      { source: 'ent_commande', target: 'assoc_contenir' },
      { source: 'ent_produit', target: 'assoc_contenir' },
    ];

    const pos = await layoutDiagram('mcd', nodes, edges, { direction: 'LR' });
    expect(pos.ent_commande.x).toBeLessThan(pos.assoc_passer.x);
    expect(pos.assoc_passer.x).toBeLessThan(pos.ent_client.x);
    expect(pos.ent_commande.x).toBeLessThan(pos.assoc_contenir.x);
    expect(pos.assoc_contenir.x).toBeLessThan(pos.ent_produit.x);
    expect(countOverlaps('mcd', nodes, pos)).toBe(0);
  });

  it('produces zero box overlaps on realistic MCD and MLD fixtures (small MCD, 22-entity MCD, MLD)', async () => {
    const smallMcd = extractMcdGraph(loadProjectFixture('dalsav-td.merise.json'));
    const largeMcd = extractMcdGraph(buildLargeMcdProject());
    const saoutMld = extractMldGraph(loadProjectFixture('saout-td2.merise.json'));

    const smallPos = await layoutDiagram('mcd', smallMcd.nodes, smallMcd.edges);
    expect(countOverlaps('mcd', smallMcd.nodes, smallPos)).toBe(0);

    const largePosTB = await layoutDiagram('mcd', largeMcd.nodes, largeMcd.edges, { direction: 'TB' });
    expect(countOverlaps('mcd', largeMcd.nodes, largePosTB)).toBe(0);

    const largePosLR = await layoutDiagram('mcd', largeMcd.nodes, largeMcd.edges, { direction: 'LR' });
    expect(countOverlaps('mcd', largeMcd.nodes, largePosLR)).toBe(0);

    const mldPos = await layoutDiagram('mld', saoutMld.nodes, saoutMld.edges);
    expect(countOverlaps('mld', saoutMld.nodes, mldPos)).toBe(0);
  });

  it('places inheritance parents before children along the layout axis in both TB and LR', async () => {
    const largeMcd = extractMcdGraph(buildLargeMcdProject());
    expect(largeMcd.inheritancePairs.length).toBeGreaterThanOrEqual(4);

    const posTB = await layoutDiagram('mcd', largeMcd.nodes, largeMcd.edges, { direction: 'TB' });
    for (const { parentId, inhId, childId } of largeMcd.inheritancePairs) {
      expect(posTB[parentId].y).toBeLessThan(posTB[inhId].y);
      expect(posTB[inhId].y).toBeLessThan(posTB[childId].y);
    }

    const posLR = await layoutDiagram('mcd', largeMcd.nodes, largeMcd.edges, { direction: 'LR' });
    for (const { parentId, inhId, childId } of largeMcd.inheritancePairs) {
      expect(posLR[parentId].x).toBeLessThan(posLR[inhId].x);
      expect(posLR[inhId].x).toBeLessThan(posLR[childId].x);
    }
  });

  it('is strictly deterministic on the 22-entity MCD fixture', async () => {
    const largeMcd = extractMcdGraph(buildLargeMcdProject());
    const run1 = await layoutDiagram('mcd', largeMcd.nodes, largeMcd.edges, { direction: 'TB', spacing: 'normal' });
    const run2 = await layoutDiagram('mcd', largeMcd.nodes, largeMcd.edges, { direction: 'TB', spacing: 'normal' });
    expect(run1).toEqual(run2);
  });

  it('reads real rendered dimensions via getInternalNode(id).measured when controlled nodes have measured=undefined', async () => {
    // Controlled nodes reconstructed via useMemo from the store have measured === undefined
    const controlledNodes: FlowNodeLike[] = [
      { id: 'ent_long_1', type: 'mcdEntity', position: { x: 0, y: 0 }, data: { entity: { attributes: [{}, {}] } } },
      { id: 'ent_long_2', type: 'mcdEntity', position: { x: 0, y: 0 }, data: { entity: { attributes: [{}, {}] } } },
      { id: 'assoc_1', type: 'mcdAssociation', position: { x: 0, y: 0 }, data: { association: { attributes: [] } } },
    ];
    const internalMeasured: Record<string, { width: number; height: number }> = {
      ent_long_1: { width: 420, height: 240 },
      ent_long_2: { width: 380, height: 220 },
      assoc_1: { width: 260, height: 90 },
    };
    const getInternalNode = (id: string) => ({ measured: internalMeasured[id] });

    const layoutNodes = buildLayoutNodesFromFlow(controlledNodes, getInternalNode);
    expect(layoutNodes[0].measured).toEqual({ width: 420, height: 240 });
    expect(layoutNodes[1].measured).toEqual({ width: 380, height: 220 });
    expect(layoutNodes[2].measured).toEqual({ width: 260, height: 90 });

    const edges = [
      { source: 'ent_long_1', target: 'assoc_1' },
      { source: 'ent_long_2', target: 'assoc_1' },
    ];
    const pos = await layoutDiagram('mcd', layoutNodes, edges, { direction: 'LR' });
    // Verify zero overlap using the REAL measured dimensions (not the 200px fallback!)
    expect(countOverlaps('mcd', layoutNodes, pos)).toBe(0);
    // Horizontal distance between ent_long_1 and assoc_1 must accommodate the 420px measured width
    expect(Math.abs(pos.assoc_1.x - pos.ent_long_1.x)).toBeGreaterThanOrEqual(260);
  });

  it('keeps pinned nodes at their exact original positions and anchors free neighbors close to them', async () => {
    const nodes: LayoutNodeInput[] = [
      { id: 'a', type: 'mcdEntity', position: { x: 2000, y: 1500 }, pinned: true },
      { id: 'b', type: 'mcdEntity', position: { x: 50, y: 50 } },
      { id: 'c', type: 'mcdAssociation', position: { x: 100, y: 100 } },
    ];
    const edges = [
      { source: 'a', target: 'c' },
      { source: 'b', target: 'c' },
    ];

    const pos = await layoutDiagram('mcd', nodes, edges, { respectPinned: true, direction: 'LR' });
    expect(pos.a).toEqual({ x: 2000, y: 1500 });
    expect(countOverlaps('mcd', nodes, pos)).toBe(0);
    // Free neighbor 'c' connected to pinned 'a' must be anchored near (2000, 1500), not left at origin (50, 50)
    expect(Math.hypot(pos.c.x - pos.a.x, pos.c.y - pos.a.y)).toBeLessThan(500);
  });

  it('does not move unselected nodes when selectionOnly is enabled', async () => {
    const nodes: LayoutNodeInput[] = [
      { id: 'a', type: 'mcdEntity', position: { x: 400, y: 300 } },
      { id: 'b', type: 'mcdAssociation', position: { x: 410, y: 310 } },
      { id: 'unselected_1', type: 'mcdEntity', position: { x: 1200, y: 900 } },
      { id: 'unselected_2', type: 'mcdNote', position: { x: 1500, y: 100 } },
    ];
    const edges = [
      { source: 'a', target: 'b' },
      { source: 'b', target: 'unselected_1' },
    ];

    const pos = await layoutDiagram('mcd', nodes, edges, {
      selectionOnly: true,
      selectedIds: ['a', 'b'],
    });
    expect(pos.unselected_1).toEqual({ x: 1200, y: 900 });
    expect(pos.unselected_2).toEqual({ x: 1500, y: 100 });
    expect(countOverlaps('mcd', nodes, pos)).toBe(0);
  });

  it('places isolated nodes neatly below the connected graph', async () => {
    const nodes: LayoutNodeInput[] = [
      { id: 'a', type: 'mcdEntity', width: 180, height: 100 },
      { id: 'b', type: 'mcdEntity', width: 180, height: 100 },
      { id: 'note_1', type: 'mcdNote', width: 240, height: 80 },
    ];
    const edges = [{ source: 'a', target: 'b' }];

    const pos = await layoutDiagram('mcd', nodes, edges, { direction: 'LR' });
    expect(pos.note_1.y).toBeGreaterThan(pos.a.y + 100);
    expect(pos.note_1.y).toBeGreaterThan(pos.b.y + 100);
  });

  it('picks smart handles using node visual centers, layout direction, and distinct handles for parallel edges', () => {
    const smart = pickSmartHandles(
      { x: 100, y: 100 },
      { x: 360, y: 180 },
      { width: 180, height: 200 },
      { width: 130, height: 40 }
    );
    expect(smart).toEqual({ aHandle: 'right', bHandle: 'left' });

    // Parallel edges between the same two nodes must not depart from the exact same handle
    const h0 = pickSmartHandles(
      { x: 0, y: 0 },
      { x: 300, y: 0 },
      { width: 180, height: 80 },
      { width: 180, height: 80 },
      { direction: 'LR', parallelIndex: 0, parallelTotal: 2 }
    );
    const h1 = pickSmartHandles(
      { x: 0, y: 0 },
      { x: 300, y: 0 },
      { width: 180, height: 80 },
      { width: 180, height: 80 },
      { direction: 'LR', parallelIndex: 1, parallelTotal: 2 }
    );
    expect(h0.aHandle).not.toBe(h1.aHandle);
  });
});
