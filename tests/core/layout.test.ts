import { describe, it, expect } from 'vitest';
import { computeAutoLayout, pickSmartHandles } from '../../src/ui/utils/layout';

describe('computeAutoLayout & pickSmartHandles', () => {
  it('lays out undirected MCD chains progressively (E - A - E - A - E) instead of stacking all entities in one column', () => {
    const nodes = [
      { id: 'ent_client', width: 200, height: 120 },
      { id: 'ent_commande', width: 200, height: 120 },
      { id: 'ent_produit', width: 200, height: 120 },
      { id: 'assoc_passer', width: 150, height: 48 },
      { id: 'assoc_contenir', width: 150, height: 48 },
    ];
    // Raw MCD links are all Entity -> Association
    const edges = [
      { source: 'ent_client', target: 'assoc_passer' },
      { source: 'ent_commande', target: 'assoc_passer' },
      { source: 'ent_commande', target: 'assoc_contenir' },
      { source: 'ent_produit', target: 'assoc_contenir' },
    ];

    const pos = computeAutoLayout(nodes, edges, 'LR', { undirected: true });
    // Commande is central (degree 2), Passer & Contenir are at depth 1, Client & Produit are at depth 2
    expect(pos.ent_commande.x).toBeLessThan(pos.assoc_passer.x);
    expect(pos.assoc_passer.x).toBeLessThan(pos.ent_client.x);
    expect(pos.ent_commande.x).toBeLessThan(pos.assoc_contenir.x);
    expect(pos.assoc_contenir.x).toBeLessThan(pos.ent_produit.x);
  });

  it('places isolated nodes in a clean row below the connected graph', () => {
    const nodes = [
      { id: 'a', width: 180, height: 100 },
      { id: 'b', width: 180, height: 100 },
      { id: 'note_1', width: 240, height: 80 },
    ];
    const edges = [{ source: 'a', target: 'b' }];

    const pos = computeAutoLayout(nodes, edges, 'LR', { undirected: true });
    expect(pos.note_1.y).toBeGreaterThan(pos.a.y + 100);
    expect(pos.note_1.y).toBeGreaterThan(pos.b.y + 100);
  });

  it('picks smart handles using node visual centers rather than top-left corners', () => {
    // Tall entity at (100, 100) with height 200 -> center (190, 200)
    // Association directly to its right at (360, 180) with height 40 -> center (425, 200)
    const smart = pickSmartHandles(
      { x: 100, y: 100 },
      { x: 360, y: 180 },
      { width: 180, height: 200 },
      { width: 130, height: 40 }
    );
    expect(smart).toEqual({ aHandle: 'right', bHandle: 'left' });
  });
});
