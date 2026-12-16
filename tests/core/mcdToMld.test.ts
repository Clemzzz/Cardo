import { describe, it, expect } from 'vitest';
import { transformMcdToMld } from '../../src/core/mcdToMld';
import type { DataDictionaryEntry, McdModel, MldModel } from '../../src/core/types';

const baseDict: DataDictionaryEntry[] = [
  { id: 'd_id_a', code: 'id_a', label: 'ID A', logicalType: 'INT', nullable: false },
  { id: 'd_nom_a', code: 'nom_a', label: 'Nom A', logicalType: 'VARCHAR', length: 80, nullable: false },
  { id: 'd_id_b', code: 'id_b', label: 'ID B', logicalType: 'INT', nullable: false },
  { id: 'd_nom_b', code: 'nom_b', label: 'Nom B', logicalType: 'VARCHAR', length: 80, nullable: false },
  { id: 'd_id_c', code: 'id_c', label: 'ID C', logicalType: 'INT', nullable: false },
  { id: 'd_attr', code: 'date_lien', label: 'Date lien', logicalType: 'DATE', nullable: true },
  { id: 'd_extra_b', code: 'extra_b', label: 'Extra B', logicalType: 'VARCHAR', length: 50, nullable: false },
  { id: 'd_extra_c', code: 'extra_c', label: 'Extra C', logicalType: 'VARCHAR', length: 50, nullable: false },
];

function emptyMcd(): McdModel {
  return { entities: [], associations: [], links: [], inheritances: [], constraints: [], notes: [] };
}

describe('transformMcdToMld', () => {
  it('migrates FK (NOT NULL) and association attributes to the 1,1 side on 1,1 - 0,n', () => {
    const mcd: McdModel = {
      ...emptyMcd(),
      entities: [
        { id: 'e_a', name: 'Client', code: 'client', position: { x: 0, y: 0 }, attributes: [{ dictionaryId: 'd_id_a', isIdentifier: true }] },
        { id: 'e_b', name: 'Commande', code: 'commande', position: { x: 200, y: 0 }, attributes: [{ dictionaryId: 'd_id_b', isIdentifier: true }] },
      ],
      associations: [
        { id: 'a_1', name: 'Passer', code: 'passer', position: { x: 100, y: 0 }, attributes: [{ dictionaryId: 'd_attr', isIdentifier: false }] },
      ],
      links: [
        { id: 'l1', entityId: 'e_a', associationId: 'a_1', cardinalityMin: '0', cardinalityMax: 'n', isRelativeIdentifier: false },
        { id: 'l2', entityId: 'e_b', associationId: 'a_1', cardinalityMin: '1', cardinalityMax: '1', isRelativeIdentifier: false },
      ],
    };

    const mld = transformMcdToMld(mcd, baseDict);
    expect(mld.isStale).toBe(false);
    expect(mld.tables).toHaveLength(2);
    const cmd = mld.tables.find((t) => t.name === 'commande')!;
    const fk = cmd.columns.find((c) => c.isForeignKey)!;
    expect(fk).toBeDefined();
    expect(fk.name).toBe('id_a');
    expect(fk.nullable).toBe(false);
    expect(fk.references?.tableId).toBe('tbl_e_a');
    expect(cmd.columns.some((c) => c.name === 'date_lien')).toBe(true);
  });

  it('migrates nullable FK on 0,1 - 0,n and UNIQUE FK on 1,1 - 0,1', () => {
    const mcd: McdModel = {
      ...emptyMcd(),
      entities: [
        { id: 'e_a', name: 'A', code: 'a', position: { x: 0, y: 0 }, attributes: [{ dictionaryId: 'd_id_a', isIdentifier: true }] },
        { id: 'e_b', name: 'B', code: 'b', position: { x: 200, y: 0 }, attributes: [{ dictionaryId: 'd_id_b', isIdentifier: true }] },
        { id: 'e_c', name: 'C', code: 'c', position: { x: 400, y: 0 }, attributes: [{ dictionaryId: 'd_id_c', isIdentifier: true }] },
      ],
      associations: [
        { id: 'a_01n', name: 'R1', code: 'r1', position: { x: 100, y: 0 }, attributes: [] },
        { id: 'a_1101', name: 'R2', code: 'r2', position: { x: 300, y: 0 }, attributes: [] },
      ],
      links: [
        { id: 'l1', entityId: 'e_a', associationId: 'a_01n', cardinalityMin: '0', cardinalityMax: 'n', isRelativeIdentifier: false },
        { id: 'l2', entityId: 'e_b', associationId: 'a_01n', cardinalityMin: '0', cardinalityMax: '1', isRelativeIdentifier: false },
        { id: 'l3', entityId: 'e_b', associationId: 'a_1101', cardinalityMin: '0', cardinalityMax: '1', isRelativeIdentifier: false },
        { id: 'l4', entityId: 'e_c', associationId: 'a_1101', cardinalityMin: '1', cardinalityMax: '1', isRelativeIdentifier: false },
      ],
    };

    const mld = transformMcdToMld(mcd, baseDict);
    const tblB = mld.tables.find((t) => t.name === 'b')!;
    const fkB = tblB.columns.find((c) => c.isForeignKey)!;
    expect(fkB.nullable).toBe(true);

    const tblC = mld.tables.find((t) => t.name === 'c')!;
    const fkC = tblC.columns.find((c) => c.isForeignKey)!;
    expect(fkC.nullable).toBe(false);
    expect(fkC.isUnique).toBe(true);
  });

  it('creates associative tables for n-n, reflexive n-n (role-prefixed), and n-ary with CIF UNIQUE', () => {
    const mcd: McdModel = {
      ...emptyMcd(),
      entities: [
        { id: 'e_a', name: 'A', code: 'a', position: { x: 0, y: 0 }, attributes: [{ dictionaryId: 'd_id_a', isIdentifier: true }] },
        { id: 'e_b', name: 'B', code: 'b', position: { x: 200, y: 0 }, attributes: [{ dictionaryId: 'd_id_b', isIdentifier: true }] },
        { id: 'e_c', name: 'C', code: 'c', position: { x: 400, y: 0 }, attributes: [{ dictionaryId: 'd_id_c', isIdentifier: true }] },
      ],
      associations: [
        { id: 'a_ref', name: 'Parainer', code: 'parrainer', position: { x: 0, y: 100 }, attributes: [] },
        { id: 'a_tern', name: 'Affecter', code: 'affecter', position: { x: 200, y: 100 }, attributes: [{ dictionaryId: 'd_attr', isIdentifier: false }] },
      ],
      links: [
        { id: 'lr1', entityId: 'e_a', associationId: 'a_ref', cardinalityMin: '0', cardinalityMax: 'n', isRelativeIdentifier: false, role: 'parrain' },
        { id: 'lr2', entityId: 'e_a', associationId: 'a_ref', cardinalityMin: '0', cardinalityMax: 'n', isRelativeIdentifier: false, role: 'filleul' },
        { id: 'lt1', entityId: 'e_a', associationId: 'a_tern', cardinalityMin: '0', cardinalityMax: 'n', isRelativeIdentifier: false },
        { id: 'lt2', entityId: 'e_b', associationId: 'a_tern', cardinalityMin: '0', cardinalityMax: 'n', isRelativeIdentifier: false },
        { id: 'lt3', entityId: 'e_c', associationId: 'a_tern', cardinalityMin: '0', cardinalityMax: 'n', isRelativeIdentifier: false },
      ],
      constraints: [
        {
          id: 'cif_1',
          type: 'CIF',
          associationId: 'a_tern',
          sourceIds: ['e_a', 'e_b'],
          targetIds: ['e_c'],
          position: { x: 200, y: 160 },
        },
      ],
    };

    const mld = transformMcdToMld(mcd, baseDict);
    const refTbl = mld.tables.find((t) => t.name === 'parrainer')!;
    expect(refTbl.sourceKind).toBe('association');
    expect(refTbl.columns.map((c) => c.name)).toEqual(['id_a_parrain', 'id_a_filleul']);
    expect(refTbl.columns.every((c) => c.isPrimaryKey && c.isForeignKey)).toBe(true);

    const ternTbl = mld.tables.find((t) => t.name === 'affecter')!;
    expect(ternTbl.columns.filter((c) => c.isPrimaryKey)).toHaveLength(3);
    expect(ternTbl.uniqueConstraints).toHaveLength(1);
    expect(ternTbl.uniqueConstraints[0].columnIds).toHaveLength(2);
  });

  it('integrates migrated FK into composite PK on relative identification', () => {
    const mcd: McdModel = {
      ...emptyMcd(),
      entities: [
        { id: 'e_a', name: 'Facture', code: 'facture', position: { x: 0, y: 0 }, attributes: [{ dictionaryId: 'd_id_a', isIdentifier: true }] },
        { id: 'e_b', name: 'Ligne', code: 'ligne', position: { x: 200, y: 0 }, attributes: [{ dictionaryId: 'd_id_b', isIdentifier: true }] },
      ],
      associations: [{ id: 'a_1', name: 'Composer', code: 'composer', position: { x: 100, y: 0 }, attributes: [] }],
      links: [
        { id: 'l1', entityId: 'e_a', associationId: 'a_1', cardinalityMin: '1', cardinalityMax: 'n', isRelativeIdentifier: false },
        { id: 'l2', entityId: 'e_b', associationId: 'a_1', cardinalityMin: '1', cardinalityMax: '1', isRelativeIdentifier: true },
      ],
    };

    const mld = transformMcdToMld(mcd, baseDict);
    const ligne = mld.tables.find((t) => t.name === 'ligne')!;
    const pkCols = ligne.columns.filter((c) => c.isPrimaryKey);
    expect(pkCols.map((c) => c.name).sort()).toEqual(['id_a', 'id_b']);
    expect(pkCols.find((c) => c.name === 'id_a')?.isForeignKey).toBe(true);
  });

  it('handles multi-level inheritance (A -> B -> C) across all 3 strategies without duplicate PKs', () => {
    const buildMcd = (strat1: 'table-per-class' | 'table-per-subclass' | 'single-table'): McdModel => ({
      ...emptyMcd(),
      entities: [
        { id: 'e_a', name: 'Personne', code: 'personne', position: { x: 0, y: 0 }, attributes: [{ dictionaryId: 'd_id_a', isIdentifier: true }, { dictionaryId: 'd_nom_a', isIdentifier: false }] },
        { id: 'e_b', name: 'Employe', code: 'employe', position: { x: 0, y: 120 }, attributes: [{ dictionaryId: 'd_extra_b', isIdentifier: false }] },
        { id: 'e_c', name: 'Manager', code: 'manager', position: { x: 0, y: 240 }, attributes: [{ dictionaryId: 'd_extra_c', isIdentifier: false }] },
      ],
      inheritances: [
        { id: 'i1', parentEntityId: 'e_a', childEntityIds: ['e_b'], constraint: 'T', position: { x: 0, y: 60 }, mappingStrategy: strat1 },
        { id: 'i2', parentEntityId: 'e_b', childEntityIds: ['e_c'], constraint: 'T', position: { x: 0, y: 180 }, mappingStrategy: 'table-per-class' },
      ],
    });

    const tpc = transformMcdToMld(buildMcd('table-per-class'), baseDict);
    expect(tpc.tables.map((t) => t.name).sort()).toEqual(['employe', 'manager', 'personne']);
    const mgr = tpc.tables.find((t) => t.name === 'manager')!;
    expect(mgr.columns.filter((c) => c.isPrimaryKey)).toHaveLength(1);
    expect(mgr.columns.find((c) => c.isPrimaryKey)?.references?.tableId).toBe('tbl_e_b');

    const tps = transformMcdToMld(buildMcd('table-per-subclass'), baseDict);
    expect(tps.tables.find((t) => t.name === 'personne')).toBeUndefined();
    const emp = tps.tables.find((t) => t.name === 'employe')!;
    expect(emp.columns.some((c) => c.name === 'nom_a')).toBe(true);
    expect(emp.columns.filter((c) => c.isPrimaryKey).map((c) => c.name)).toEqual(['id_a']);

    const st = transformMcdToMld(buildMcd('single-table'), baseDict);
    const pers = st.tables.find((t) => t.name === 'personne')!;
    expect(pers.columns.some((c) => c.name === 'type_personne')).toBe(true);
    expect(pers.columns.find((c) => c.name === 'extra_b')?.nullable).toBe(true);
    expect(st.tables.find((t) => t.name === 'employe')).toBeUndefined();
  });

  it('preserves visual positions, custom indexes, FK actions, and manual tables from previousMld', () => {
    const mcd: McdModel = {
      ...emptyMcd(),
      entities: [
        { id: 'e_a', name: 'Client', code: 'client', position: { x: 10, y: 10 }, attributes: [{ dictionaryId: 'd_id_a', isIdentifier: true }] },
        { id: 'e_b', name: 'Commande', code: 'commande', position: { x: 200, y: 10 }, attributes: [{ dictionaryId: 'd_id_b', isIdentifier: true }] },
      ],
      associations: [{ id: 'a_1', name: 'Passer', code: 'passer', position: { x: 100, y: 10 }, attributes: [] }],
      links: [
        { id: 'l1', entityId: 'e_a', associationId: 'a_1', cardinalityMin: '0', cardinalityMax: 'n', isRelativeIdentifier: false },
        { id: 'l2', entityId: 'e_b', associationId: 'a_1', cardinalityMin: '1', cardinalityMax: '1', isRelativeIdentifier: false },
      ],
    };

    const previousMld: MldModel = {
      tables: [
        {
          id: 'tbl_manual_audit',
          name: 'audit_log',
          sourceKind: 'manual',
          position: { x: 500, y: 500 },
          columns: [{ id: 'c1', name: 'id', logicalType: 'BIGINT', isPrimaryKey: true, isForeignKey: false, isUnique: false, nullable: false }],
          indexes: [],
          uniqueConstraints: [],
        },
      ],
      isStale: true,
      manualOverrides: {
        tbl_e_b: {
          position: { x: 777, y: 888 },
          indexes: [{ id: 'idx_custom', name: 'idx_cmd_client', columnIds: ['col_e_b_fk_l2_id_a'], unique: false }],
          fkActions: { id_a: { onDelete: 'CASCADE', onUpdate: 'RESTRICT' } },
        },
      },
    };

    const mld = transformMcdToMld(mcd, baseDict, previousMld);
    expect(mld.tables.some((t) => t.id === 'tbl_manual_audit')).toBe(true);
    const cmd = mld.tables.find((t) => t.id === 'tbl_e_b')!;
    expect(cmd.position).toEqual({ x: 777, y: 888 });
    expect(cmd.indexes).toHaveLength(1);
    expect(cmd.columns.find((c) => c.isForeignKey)?.references?.onDelete).toBe('CASCADE');
  });

  it('propagates full composite PK through chained relative identification (Pays -> Ville -> Quartier) regardless of association order', () => {
    const mcd: McdModel = {
      ...emptyMcd(),
      entities: [
        { id: 'e_pays', name: 'Pays', code: 'pays', position: { x: 0, y: 0 }, attributes: [{ dictionaryId: 'd_id_a', isIdentifier: true }] },
        { id: 'e_ville', name: 'Ville', code: 'ville', position: { x: 200, y: 0 }, attributes: [{ dictionaryId: 'd_id_b', isIdentifier: true }] },
        { id: 'e_quartier', name: 'Quartier', code: 'quartier', position: { x: 400, y: 0 }, attributes: [{ dictionaryId: 'd_id_c', isIdentifier: true }] },
      ],
      // Ville-Quartier intentionally listed BEFORE Pays-Ville
      associations: [
        { id: 'a_vq', name: 'Decouper', code: 'decouper', position: { x: 300, y: 0 }, attributes: [] },
        { id: 'a_pv', name: 'Situer', code: 'situer', position: { x: 100, y: 0 }, attributes: [] },
      ],
      links: [
        { id: 'lvq_v', entityId: 'e_ville', associationId: 'a_vq', cardinalityMin: '1', cardinalityMax: 'n', isRelativeIdentifier: false },
        { id: 'lvq_q', entityId: 'e_quartier', associationId: 'a_vq', cardinalityMin: '1', cardinalityMax: '1', isRelativeIdentifier: true },
        { id: 'lpv_p', entityId: 'e_pays', associationId: 'a_pv', cardinalityMin: '1', cardinalityMax: 'n', isRelativeIdentifier: false },
        { id: 'lpv_v', entityId: 'e_ville', associationId: 'a_pv', cardinalityMin: '1', cardinalityMax: '1', isRelativeIdentifier: true },
      ],
    };

    const mld = transformMcdToMld(mcd, baseDict);
    const ville = mld.tables.find((t) => t.name === 'ville')!;
    expect(ville.columns.filter((c) => c.isPrimaryKey).map((c) => c.name).sort()).toEqual(['id_a', 'id_b']);

    const quartier = mld.tables.find((t) => t.name === 'quartier')!;
    const quartierPks = quartier.columns.filter((c) => c.isPrimaryKey);
    expect(quartierPks.map((c) => c.name).sort()).toEqual(['id_a', 'id_b', 'id_c']);
    const migratedFromVille = quartierPks.filter((c) => c.isForeignKey);
    expect(migratedFromVille).toHaveLength(2);
    expect(migratedFromVille.every((c) => !c.nullable && c.references?.tableId === 'tbl_e_ville')).toBe(true);
  });

  it('forces migrated FK and association attributes to nullable and non-PK when fkSide is a single-table child subclass', () => {
    const mcd: McdModel = {
      ...emptyMcd(),
      entities: [
        { id: 'e_pers', name: 'Personne', code: 'personne', position: { x: 0, y: 0 }, attributes: [{ dictionaryId: 'd_id_a', isIdentifier: true }] },
        { id: 'e_emp', name: 'Employe', code: 'employe', position: { x: 0, y: 120 }, attributes: [{ dictionaryId: 'd_extra_b', isIdentifier: false }] },
        { id: 'e_dept', name: 'Departement', code: 'departement', position: { x: 240, y: 120 }, attributes: [{ dictionaryId: 'd_id_c', isIdentifier: true }] },
      ],
      inheritances: [
        { id: 'i_pers', parentEntityId: 'e_pers', childEntityIds: ['e_emp'], constraint: 'XT', position: { x: 0, y: 60 }, mappingStrategy: 'single-table' },
      ],
      associations: [
        { id: 'a_aff', name: 'Affecter', code: 'affecter', position: { x: 120, y: 120 }, attributes: [{ dictionaryId: 'd_extra_c', isIdentifier: false }] },
      ],
      links: [
        { id: 'l_emp', entityId: 'e_emp', associationId: 'a_aff', cardinalityMin: '1', cardinalityMax: '1', isRelativeIdentifier: true },
        { id: 'l_dept', entityId: 'e_dept', associationId: 'a_aff', cardinalityMin: '0', cardinalityMax: 'n', isRelativeIdentifier: false },
      ],
    };

    const mld = transformMcdToMld(mcd, baseDict);
    const personne = mld.tables.find((t) => t.name === 'personne')!;
    const fkCol = personne.columns.find((c) => c.name === 'id_c')!;
    expect(fkCol).toBeDefined();
    expect(fkCol.isForeignKey).toBe(true);
    expect(fkCol.nullable).toBe(true);
    expect(fkCol.isPrimaryKey).toBe(false);

    const assocAttrCol = personne.columns.find((c) => c.name === 'extra_c')!;
    expect(assocAttrCol).toBeDefined();
    expect(assocAttrCol.nullable).toBe(true);
    expect(assocAttrCol.isPrimaryKey).toBe(false);
  });

  it('preserves distinct legs for reflexive and repeated-entity CIF constraints on associative tables', () => {
    const mcd: McdModel = {
      ...emptyMcd(),
      entities: [
        { id: 'e_a', name: 'Equipe', code: 'equipe', position: { x: 0, y: 0 }, attributes: [{ dictionaryId: 'd_id_a', isIdentifier: true }] },
        { id: 'e_b', name: 'Journee', code: 'journee', position: { x: 200, y: 0 }, attributes: [{ dictionaryId: 'd_id_b', isIdentifier: true }] },
      ],
      associations: [
        { id: 'a_ref', name: 'Parrainer', code: 'parrainer', position: { x: 0, y: 120 }, attributes: [] },
        { id: 'a_match', name: 'Rencontrer', code: 'rencontrer', position: { x: 200, y: 120 }, attributes: [] },
      ],
      links: [
        { id: 'lr1', entityId: 'e_a', associationId: 'a_ref', cardinalityMin: '0', cardinalityMax: 'n', isRelativeIdentifier: false, role: 'parrain' },
        { id: 'lr2', entityId: 'e_a', associationId: 'a_ref', cardinalityMin: '0', cardinalityMax: 'n', isRelativeIdentifier: false, role: 'filleul' },
        { id: 'lm1', entityId: 'e_a', associationId: 'a_match', cardinalityMin: '0', cardinalityMax: 'n', isRelativeIdentifier: false, role: 'domicile' },
        { id: 'lm2', entityId: 'e_a', associationId: 'a_match', cardinalityMin: '0', cardinalityMax: 'n', isRelativeIdentifier: false, role: 'exterieur' },
        { id: 'lm3', entityId: 'e_b', associationId: 'a_match', cardinalityMin: '0', cardinalityMax: 'n', isRelativeIdentifier: false },
      ],
      constraints: [
        {
          id: 'cif_ref',
          type: 'CIF',
          associationId: 'a_ref',
          sourceIds: ['e_a'],
          targetIds: ['e_a'],
          position: { x: 0, y: 180 },
        },
        {
          id: 'cif_match',
          type: 'CIF',
          associationId: 'a_match',
          sourceIds: ['e_a', 'e_a'],
          targetIds: ['e_b'],
          position: { x: 200, y: 180 },
        },
      ],
    };

    const mld = transformMcdToMld(mcd, baseDict);
    const parrainer = mld.tables.find((t) => t.name === 'parrainer')!;
    const parrainCol = parrainer.columns.find((c) => c.name === 'id_a_parrain')!;
    expect(parrainer.uniqueConstraints).toHaveLength(1);
    expect(parrainer.uniqueConstraints[0].columnIds).toEqual([parrainCol.id]);

    const rencontrer = mld.tables.find((t) => t.name === 'rencontrer')!;
    const domCol = rencontrer.columns.find((c) => c.name === 'id_a_domicile')!;
    const extCol = rencontrer.columns.find((c) => c.name === 'id_a_exterieur')!;
    expect(rencontrer.uniqueConstraints).toHaveLength(1);
    expect(rencontrer.uniqueConstraints[0].columnIds).toEqual([domCol.id, extCol.id]);
  });

  it('does not emit a truncated associative table when a table-per-subclass skipped parent participates in a ternary association', () => {
    const mcd: McdModel = {
      ...emptyMcd(),
      entities: [
        { id: 'e_pers', name: 'Personne', code: 'personne', position: { x: 0, y: 0 }, attributes: [{ dictionaryId: 'd_id_a', isIdentifier: true }] },
        { id: 'e_emp', name: 'Employe', code: 'employe', position: { x: 0, y: 120 }, attributes: [{ dictionaryId: 'd_extra_b', isIdentifier: false }] },
        { id: 'e_proj', name: 'Projet', code: 'projet', position: { x: 200, y: 0 }, attributes: [{ dictionaryId: 'd_id_b', isIdentifier: true }] },
        { id: 'e_role', name: 'Role', code: 'role', position: { x: 200, y: 120 }, attributes: [{ dictionaryId: 'd_id_c', isIdentifier: true }] },
      ],
      inheritances: [
        { id: 'i_tps', parentEntityId: 'e_pers', childEntityIds: ['e_emp'], constraint: 'T', position: { x: 0, y: 60 }, mappingStrategy: 'table-per-subclass' },
      ],
      associations: [
        { id: 'a_tern', name: 'Impliquer', code: 'impliquer', position: { x: 100, y: 60 }, attributes: [] },
      ],
      links: [
        { id: 'lt1', entityId: 'e_pers', associationId: 'a_tern', cardinalityMin: '0', cardinalityMax: 'n', isRelativeIdentifier: false },
        { id: 'lt2', entityId: 'e_proj', associationId: 'a_tern', cardinalityMin: '0', cardinalityMax: 'n', isRelativeIdentifier: false },
        { id: 'lt3', entityId: 'e_role', associationId: 'a_tern', cardinalityMin: '0', cardinalityMax: 'n', isRelativeIdentifier: false },
      ],
    };

    const mld = transformMcdToMld(mcd, baseDict);
    expect(mld.tables.find((t) => t.name === 'personne')).toBeUndefined();
    expect(mld.tables.find((t) => t.name === 'impliquer')).toBeUndefined();
    expect(mld.tables.map((t) => t.name).sort()).toEqual(['employe', 'projet', 'role']);
  });
});
