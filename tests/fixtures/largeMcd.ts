import fs from 'node:fs';
import path from 'node:path';
import type { MeriseProject } from '../../src/core/types';
import type { LayoutEdgeInput, LayoutNodeInput } from '../../src/ui/utils/autoLayout';

const ROOT = path.resolve(__dirname, '../..');

export function loadProjectFixture(filename: string): MeriseProject {
  return JSON.parse(fs.readFileSync(path.join(ROOT, filename), 'utf8')) as MeriseProject;
}

export function buildLargeMcdProject(): MeriseProject {
  const base = loadProjectFixture('saout-td2.merise.json');
  const p: MeriseProject = JSON.parse(JSON.stringify(base));

  const extraEntities = [
    { id: 'ent_facture', attrs: 5 },
    { id: 'ent_paiement', attrs: 4 },
    { id: 'ent_remise', attrs: 3 },
    { id: 'ent_entrepot', attrs: 4 },
    { id: 'ent_stock', attrs: 3 },
    { id: 'ent_fournisseur', attrs: 5 },
    { id: 'ent_categorie', attrs: 3 },
    { id: 'ent_sous_categorie', attrs: 2 },
  ];

  for (const ee of extraEntities) {
    p.mcd.entities.push({
      id: ee.id,
      name: ee.id,
      code: ee.id,
      position: { x: 0, y: 0 },
      attributes: Array.from({ length: ee.attrs }, (_, i) => ({
        dictionaryId: `d_${ee.id}_${i}`,
        isIdentifier: i === 0,
      })),
    });
  }

  const baseEnt0 = p.mcd.entities[0].id;
  const baseEnt1 = p.mcd.entities[1].id;
  const extraAssocs = [
    { id: 'assoc_facturer', links: [baseEnt0, 'ent_facture'] },
    { id: 'assoc_regler', links: ['ent_facture', 'ent_paiement'] },
    { id: 'assoc_appliquer', links: ['ent_facture', 'ent_remise', baseEnt1] }, // ternary
    { id: 'assoc_stocker', links: ['ent_entrepot', 'ent_stock', 'ent_fournisseur'] }, // ternary
    { id: 'assoc_fournir', links: ['ent_fournisseur', baseEnt1] },
    { id: 'assoc_hierarchie_cat', links: ['ent_categorie', 'ent_categorie'] }, // reflexive
  ];

  for (const ea of extraAssocs) {
    p.mcd.associations.push({
      id: ea.id,
      name: ea.id,
      code: ea.id,
      position: { x: 0, y: 0 },
      attributes: [],
    });
    for (let i = 0; i < ea.links.length; i++) {
      p.mcd.links.push({
        id: `lnk_${ea.id}_${i}`,
        entityId: ea.links[i],
        associationId: ea.id,
        cardinalityMin: '0',
        cardinalityMax: 'n',
        isRelativeIdentifier: false,
      });
    }
  }

  p.mcd.inheritances.push({
    id: 'inh_cat',
    parentEntityId: 'ent_categorie',
    childEntityIds: ['ent_sous_categorie', 'ent_remise'],
    constraint: 'XT',
    position: { x: 0, y: 0 },
    mappingStrategy: 'table-per-subclass',
  });

  return p;
}

export function extractMcdGraph(p: MeriseProject): {
  nodes: LayoutNodeInput[];
  edges: LayoutEdgeInput[];
  inheritancePairs: Array<{ parentId: string; inhId: string; childId: string }>;
} {
  const nodes: LayoutNodeInput[] = [];
  const edges: LayoutEdgeInput[] = [];
  const inheritancePairs: Array<{ parentId: string; inhId: string; childId: string }> = [];

  for (const e of p.mcd.entities) {
    nodes.push({
      id: e.id,
      type: 'mcdEntity',
      position: e.position,
      meta: { attrCount: e.attributes.length },
    });
  }
  for (const a of p.mcd.associations) {
    nodes.push({
      id: a.id,
      type: 'mcdAssociation',
      position: a.position,
      meta: { attrCount: a.attributes.length },
    });
  }
  for (const inh of p.mcd.inheritances) {
    nodes.push({ id: inh.id, type: 'mcdInheritance', position: inh.position });
    edges.push({
      id: `edge_inh_parent_${inh.id}`,
      source: inh.parentEntityId,
      target: inh.id,
      directed: true,
      kind: 'inheritance',
    });
    for (const cid of inh.childEntityIds) {
      edges.push({
        id: `edge_inh_child_${inh.id}_${cid}`,
        source: inh.id,
        target: cid,
        directed: true,
        kind: 'inheritance',
      });
      inheritancePairs.push({ parentId: inh.parentEntityId, inhId: inh.id, childId: cid });
    }
  }
  for (const cst of p.mcd.constraints) {
    nodes.push({ id: cst.id, type: 'mcdConstraint', position: cst.position });
    if (cst.associationId) edges.push({ id: `edge_cst_assoc_${cst.id}`, source: cst.id, target: cst.associationId });
    for (const sid of cst.sourceIds) edges.push({ id: `edge_cst_src_${cst.id}_${sid}`, source: sid, target: cst.id });
    for (const tid of cst.targetIds) edges.push({ id: `edge_cst_tgt_${cst.id}_${tid}`, source: cst.id, target: tid });
    for (const pid of cst.pivotEntityIds ?? []) {
      edges.push({ id: `edge_cst_pivot_${cst.id}_${pid}`, source: pid, target: cst.id });
    }
  }
  for (const n of p.mcd.notes) {
    nodes.push({ id: n.id, type: 'mcdNote', position: n.position });
  }
  for (const l of p.mcd.links) {
    edges.push({ id: l.id, source: l.entityId, target: l.associationId, kind: 'link' });
  }

  return { nodes, edges, inheritancePairs };
}

export function extractMldGraph(p: MeriseProject): {
  nodes: LayoutNodeInput[];
  edges: LayoutEdgeInput[];
} {
  const nodes: LayoutNodeInput[] = p.mld.tables.map((t) => ({
    id: t.id,
    type: 'mldTable',
    position: t.position,
    meta: { colCount: t.columns.length },
  }));
  const edges: LayoutEdgeInput[] = [];
  for (const t of p.mld.tables) {
    for (const c of t.columns) {
      if (c.isForeignKey && c.references) {
        edges.push({
          id: `fk__${t.id}__${c.id}`,
          source: t.id,
          target: c.references.tableId,
          kind: 'fk',
        });
      }
    }
  }
  return { nodes, edges };
}
