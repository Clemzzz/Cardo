import { describe, it, expect } from 'vitest';
import { validateProject } from '../../src/core/validator';
import { importMctOperationsIntoMot } from '../../src/core/mctToMot';
import { createSampleProject } from '../../src/core/sampleProject';
import { createEmptyProject } from '../../src/core/persistence';

describe('validateProject & importMctOperationsIntoMot', () => {
  it('returns zero errors on the built-in sample project', () => {
    const sample = createSampleProject();
    const diags = validateProject(sample);
    const errors = diags.filter((d) => d.severity === 'error');
    expect(errors).toEqual([]);
  });

  it('detects dictionary duplicates and unused entries', () => {
    const p = createEmptyProject();
    p.dictionary = [
      { id: 'd1', code: 'nom', label: 'Nom 1', logicalType: 'VARCHAR', length: 50, nullable: false },
      { id: 'd2', code: 'nom', label: 'Nom 2', logicalType: 'VARCHAR', length: 50, nullable: false },
    ];
    const diags = validateProject(p);
    expect(diags.some((d) => d.code === 'DICT_DUPLICATE_CODE' && d.severity === 'error')).toBe(true);
    expect(diags.some((d) => d.code === 'DICT_UNUSED' && d.severity === 'warning')).toBe(true);
  });

  it('detects MCD errors: missing identifier, <2 links, invalid relative id, multiple inheritance, cycle, non-total subclass strategy', () => {
    const p = createEmptyProject();
    p.dictionary = [{ id: 'd1', code: 'id_a', label: 'ID', logicalType: 'INT', nullable: false }];
    p.mcd.entities = [
      { id: 'e1', name: 'A', code: 'a', position: { x: 0, y: 0 }, attributes: [{ dictionaryId: 'd1', isIdentifier: true }] },
      { id: 'e2', name: 'B', code: 'b', position: { x: 100, y: 0 }, attributes: [{ dictionaryId: 'd1', isIdentifier: true }] },
      { id: 'e3', name: 'C', code: 'c', position: { x: 200, y: 0 }, attributes: [{ dictionaryId: 'd1', isIdentifier: true }] },
      { id: 'e4', name: 'SansId', code: 'sans_id', position: { x: 300, y: 0 }, attributes: [] },
    ];
    p.mcd.associations = [{ id: 'a1', name: 'Solo', code: 'solo', position: { x: 50, y: 50 }, attributes: [] }];
    p.mcd.links = [
      { id: 'l1', entityId: 'e2', associationId: 'a1', cardinalityMin: '0', cardinalityMax: 'n', isRelativeIdentifier: true },
    ];
    p.mcd.inheritances = [
      { id: 'i1', parentEntityId: 'e1', childEntityIds: ['e2'], constraint: 'NONE', position: { x: 0, y: 0 }, mappingStrategy: 'table-per-subclass' },
      { id: 'i2', parentEntityId: 'e2', childEntityIds: ['e1'], constraint: 'T', position: { x: 0, y: 0 }, mappingStrategy: 'table-per-class' },
      { id: 'i3', parentEntityId: 'e3', childEntityIds: ['e2'], constraint: 'T', position: { x: 0, y: 0 }, mappingStrategy: 'table-per-class' },
    ];

    const codes = new Set(validateProject(p).map((d) => d.code));
    expect(codes.has('MCD_ENTITY_NO_ID')).toBe(true);
    expect(codes.has('MCD_ASSOC_TOO_FEW_LINKS')).toBe(true);
    expect(codes.has('MCD_RELATIVE_ID_INVALID_CARD')).toBe(true);
    expect(codes.has('MCD_INHERITANCE_CYCLE')).toBe(true);
    expect(codes.has('MCD_MULTIPLE_INHERITANCE')).toBe(true);
    expect(codes.has('MCD_SUBCLASS_NOT_TOTAL')).toBe(true);
  });

  it('detects MLD, MCC, MCT, and MOT issues including broken CRUD and MCT links', () => {
    const p = createEmptyProject();
    p.mld.tables = [
      {
        id: 't1',
        name: 'bad_table',
        sourceKind: 'manual',
        position: { x: 0, y: 0 },
        columns: [
          {
            id: 'c1',
            name: 'fk_missing',
            logicalType: 'INT',
            isPrimaryKey: false,
            isForeignKey: true,
            isUnique: false,
            nullable: false,
            references: { tableId: 'tbl_deleted', columnId: 'col_deleted' },
          },
        ],
        indexes: [],
        uniqueConstraints: [],
      },
    ];
    p.mcc.actors = [{ id: 'act1', name: 'Acteur', kind: 'internal', position: { x: 0, y: 0 } }];
    p.mcc.flows = [{ id: 'f1', number: 'F1', label: '', sourceActorId: 'act1', targetActorId: 'act1' }];
    p.mct.events = [{ id: 'ev1', name: 'Orphelin', kind: 'trigger', position: { x: 0, y: 0 } }];
    p.mct.operations = [{ id: 'op1', name: 'Op sans règle', actions: [], emissionRules: [], position: { x: 0, y: 0 } }];
    p.mct.syncs = [{ id: 'sy1', expression: 'a', inputEventIds: ['ev1'], operationId: 'op1', position: { x: 0, y: 0 } }];
    p.mot.tasks = [
      {
        id: 'tk1',
        phaseId: 'missing_phase',
        workstationId: '',
        linkedMctOperationId: 'op_deleted',
        name: 'Tâche cassée',
        mode: 'manual',
        actions: [],
        emissionRules: [],
        triggerEvents: [],
        resultEvents: [],
        crudLinks: [{ entityId: 'ent_deleted', ops: ['C'] }],
      },
    ];

    const codes = new Set(validateProject(p).map((d) => d.code));
    expect(codes.has('MLD_TABLE_NO_PK')).toBe(true);
    expect(codes.has('MLD_BROKEN_FK')).toBe(true);
    expect(codes.has('MCC_FLOW_NO_LABEL')).toBe(true);
    expect(codes.has('MCC_SELF_LOOP')).toBe(true);
    expect(codes.has('MCT_OP_NO_EMISSION')).toBe(true);
    expect(codes.has('MCT_SYNC_SINGLE_INPUT')).toBe(true);
    expect(codes.has('MOT_TASK_NO_PHASE')).toBe(true);
    expect(codes.has('MOT_TASK_NO_WORKSTATION')).toBe(true);
    expect(codes.has('MOT_BROKEN_CRUD_ENTITY')).toBe(true);
    expect(codes.has('MOT_BROKEN_MCT_LINK')).toBe(true);
  });

  it('reports MOT_TASK_NO_PHASE error when a MOT task has empty or non-existent phaseId', () => {
    const p = createEmptyProject();
    p.mot.phases = [{ id: 'ph_1', periodLabel: 'Matin', order: 1 }];
    p.mot.workstations = [{ id: 'ws_1', name: 'Comptabilité', order: 1 }];
    p.mot.tasks = [
      {
        id: 'tk_ok',
        phaseId: 'ph_1',
        workstationId: 'ws_1',
        name: 'Tâche valide',
        mode: 'manual',
        actions: [],
        emissionRules: [],
        triggerEvents: [],
        resultEvents: [],
        crudLinks: [],
      },
      {
        id: 'tk_empty_phase',
        phaseId: '',
        workstationId: 'ws_1',
        name: 'Sans phase',
        mode: 'manual',
        actions: [],
        emissionRules: [],
        triggerEvents: [],
        resultEvents: [],
        crudLinks: [],
      },
      {
        id: 'tk_deleted_phase',
        phaseId: 'ph_deleted',
        workstationId: 'ws_1',
        name: 'Phase supprimée',
        mode: 'automated',
        actions: [],
        emissionRules: [],
        triggerEvents: [],
        resultEvents: [],
        crudLinks: [],
      },
    ];

    const phaseDiags = validateProject(p).filter((d) => d.code === 'MOT_TASK_NO_PHASE');
    expect(phaseDiags).toHaveLength(2);
    expect(phaseDiags.map((d) => d.targetId)).toEqual(['tk_empty_phase', 'tk_deleted_phase']);
    expect(phaseDiags.every((d) => d.severity === 'error' && d.model === 'mot')).toBe(true);
  });

  it('imports MCT operations into MOT without duplicating already-linked operations', () => {
    const sample = createSampleProject();
    // sample already has task_1 linked to op_valider
    const mot1 = importMctOperationsIntoMot(sample.mct, sample.mot);
    expect(mot1.tasks.filter((t) => t.linkedMctOperationId === 'op_valider')).toHaveLength(1);

    // Add a second MCT operation and import
    sample.mct.operations.push({
      id: 'op_facturer',
      name: 'Émettre la facture',
      actions: ['Générer PDF facture'],
      emissionRules: [{ id: 'r_f', condition: 'Toujours', resultEventIds: [] }],
      position: { x: 0, y: 0 },
    });
    const mot2 = importMctOperationsIntoMot(sample.mct, sample.mot);
    expect(mot2.tasks.some((t) => t.linkedMctOperationId === 'op_facturer')).toBe(true);
  });

  it('warns when a table-per-subclass parent entity is referenced by an association', () => {
    const sample = createSampleProject();
    sample.mcd.inheritances[0].mappingStrategy = 'table-per-subclass';
    const diags = validateProject(sample);
    expect(diags.some((d) => d.code === 'MCD_SUBCLASS_PARENT_REFERENCED')).toBe(true);
  });
});
