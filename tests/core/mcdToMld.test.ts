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
});
