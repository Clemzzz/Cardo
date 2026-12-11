import type {
  DataDictionaryEntry,
  McdAttributeRef,
  McdEntity,
  McdInheritance,
  McdModel,
  MldColumn,
  MldModel,
  MldTable,
} from './types';

function isMaxOne(max: string): boolean {
  return max.trim() === '1';
}

function makeColumnFromRef(
  tablePrefix: string,
  ref: McdAttributeRef,
  dictMap: Map<string, DataDictionaryEntry>,
  forceNullable?: boolean
): MldColumn | null {
  const entry = dictMap.get(ref.dictionaryId);
  if (!entry) return null;
  const nullable = forceNullable
    ? true
    : ref.isIdentifier
      ? false
      : (ref.nullableOverride ?? entry.nullable);
  return {
    id: `col_${tablePrefix}_${entry.code}`,
    name: entry.code,
    logicalType: entry.logicalType,
    length: entry.length,
    precision: entry.precision,
    isPrimaryKey: ref.isIdentifier,
    isForeignKey: false,
    isUnique: false,
    nullable,
    defaultValue: entry.defaultValue,
    comment: entry.comment,
  };
}

function uniqueColumnName(existing: MldColumn[], baseName: string, role?: string): string {
  const preferred = role && role.trim() ? `${baseName}_${role.trim().toLowerCase().replace(/\s+/g, '_')}` : baseName;
  if (!existing.some((c) => c.name === preferred)) return preferred;
  let i = 2;
  while (existing.some((c) => c.name === `${preferred}_${i}`)) i++;
  return `${preferred}_${i}`;
}

export function transformMcdToMld(
  mcd: McdModel,
  dictionary: DataDictionaryEntry[],
  previousMld?: MldModel
): MldModel {
  const dictMap = new Map(dictionary.map((d) => [d.id, d]));
  const entityMap = new Map(mcd.entities.map((e) => [e.id, e]));

  // Build inheritance maps
  const childToInheritance = new Map<string, McdInheritance>();
  const parentToInheritances = new Map<string, McdInheritance[]>();
  for (const inh of mcd.inheritances) {
    const list = parentToInheritances.get(inh.parentEntityId) ?? [];
    list.push(inh);
    parentToInheritances.set(inh.parentEntityId, list);
    for (const cid of inh.childEntityIds) {
      if (!childToInheritance.has(cid)) {
        childToInheritance.set(cid, inh);
      }
    }
  }

  // Topological order of entities (parents before children)
  const orderedEntities: McdEntity[] = [];
  const visited = new Set<string>();
  const visiting = new Set<string>();

  function visitEntity(entityId: string) {
    if (visited.has(entityId) || visiting.has(entityId)) return;
    visiting.add(entityId);
    const parentInh = childToInheritance.get(entityId);
    if (parentInh && entityMap.has(parentInh.parentEntityId)) {
      visitEntity(parentInh.parentEntityId);
    }
    visiting.delete(entityId);
    visited.add(entityId);
    const ent = entityMap.get(entityId);
    if (ent) orderedEntities.push(ent);
  }

  for (const ent of mcd.entities) {
    visitEntity(ent.id);
  }

  const tablesById = new Map<string, MldTable>();
  // Maps an MCD entity ID -> target MldTable ID(s) that represent it
  const entityToTableId = new Map<string, string>();
  // Track effective columns of each entity (including inherited ones for table-per-subclass)
  const effectiveEntityCols = new Map<string, MldColumn[]>();
  const skippedParentIds = new Set<string>();

  // Identify parents whose children all use table-per-subclass
  for (const [parentId, inhs] of parentToInheritances.entries()) {
    if (inhs.length > 0 && inhs.every((i) => i.mappingStrategy === 'table-per-subclass')) {
      skippedParentIds.add(parentId);
    }
  }

  // Step 1: Materialize entities & inheritance in topological order
  for (const entity of orderedEntities) {
    const ownCols: MldColumn[] = [];
    for (const ref of entity.attributes) {
      const col = makeColumnFromRef(entity.id, ref, dictMap);
      if (col && !ownCols.some((c) => c.name === col.name)) {
        ownCols.push(col);
      }
    }

    const parentInh = childToInheritance.get(entity.id);

    if (!parentInh) {
      effectiveEntityCols.set(entity.id, ownCols);
      if (!skippedParentIds.has(entity.id)) {
        const tableId = `tbl_${entity.id}`;
        const table: MldTable = {
          id: tableId,
          name: entity.code || entity.name.toLowerCase(),
          sourceMcdId: entity.id,
          sourceKind: 'entity',
          position: { ...entity.position },
          columns: ownCols.map((c) => ({ ...c })),
          indexes: [],
          uniqueConstraints: [],
          comment: entity.comment,
        };
        tablesById.set(tableId, table);
        entityToTableId.set(entity.id, tableId);
      }
      continue;
    }

    const strategy = parentInh.mappingStrategy;
    const parentId = parentInh.parentEntityId;
    const parentEntity = entityMap.get(parentId);
    const parentTableId = entityToTableId.get(parentId);
    const parentEffectiveCols = effectiveEntityCols.get(parentId) ?? [];

    if (strategy === 'single-table' && parentTableId && tablesById.has(parentTableId)) {
      const parentTable = tablesById.get(parentTableId)!;
      const discName = `type_${parentEntity?.code || 'entite'}`;
      if (!parentTable.columns.some((c) => c.name === discName)) {
        parentTable.columns.push({
          id: `col_${parentId}_${discName}`,
          name: discName,
          logicalType: 'VARCHAR',
          length: 60,
          isPrimaryKey: false,
          isForeignKey: false,
          isUnique: false,
          nullable: false,
        });
      }
      for (const ref of entity.attributes) {
        const col = makeColumnFromRef(entity.id, ref, dictMap, true);
        if (col && !parentTable.columns.some((c) => c.name === col.name)) {
          col.isPrimaryKey = false;
          parentTable.columns.push(col);
        }
      }
      effectiveEntityCols.set(entity.id, parentTable.columns.map((c) => ({ ...c })));
      entityToTableId.set(entity.id, parentTableId);
    } else if (strategy === 'table-per-subclass') {
      const mergedCols: MldColumn[] = parentEffectiveCols.map((c) => ({
        ...c,
        id: `col_${entity.id}_${c.name}`,
      }));
      for (const col of ownCols) {
        if (!mergedCols.some((c) => c.name === col.name)) {
          mergedCols.push({ ...col, isPrimaryKey: false });
        }
      }
      effectiveEntityCols.set(entity.id, mergedCols);
      if (!skippedParentIds.has(entity.id)) {
        const tableId = `tbl_${entity.id}`;
        tablesById.set(tableId, {
          id: tableId,
          name: entity.code || entity.name.toLowerCase(),
          sourceMcdId: entity.id,
          sourceKind: 'inheritance',
          position: { ...entity.position },
          columns: mergedCols.map((c) => ({ ...c })),
          indexes: [],
          uniqueConstraints: [],
          comment: entity.comment,
        });
        entityToTableId.set(entity.id, tableId);
      }
    } else {
      // table-per-class (default)
      const parentTable = parentTableId ? tablesById.get(parentTableId) : undefined;
      const parentPks = parentTable
        ? parentTable.columns.filter((c) => c.isPrimaryKey)
        : parentEffectiveCols.filter((c) => c.isPrimaryKey);

      const childCols: MldColumn[] = parentPks.map((pk) => ({
        id: `col_${entity.id}_pk_${pk.name}`,
        name: pk.name,
        logicalType: pk.logicalType,
        length: pk.length,
        precision: pk.precision,
        isPrimaryKey: true,
        isForeignKey: Boolean(parentTable),
        isUnique: false,
        nullable: false,
        references: parentTable
          ? { tableId: parentTable.id, columnId: pk.id, onDelete: 'CASCADE' }
          : undefined,
      }));

      for (const col of ownCols) {
        if (!childCols.some((c) => c.name === col.name)) {
          childCols.push({ ...col, isPrimaryKey: false });
        }
      }

      effectiveEntityCols.set(entity.id, childCols);
      if (!skippedParentIds.has(entity.id)) {
        const tableId = `tbl_${entity.id}`;
        tablesById.set(tableId, {
          id: tableId,
          name: entity.code || entity.name.toLowerCase(),
          sourceMcdId: entity.id,
          sourceKind: 'inheritance',
          position: { ...entity.position },
          columns: childCols.map((c) => ({ ...c })),
          indexes: [],
          uniqueConstraints: [],
          comment: entity.comment,
        });
        entityToTableId.set(entity.id, tableId);
      }
    }
  }

  // Step 2: Materialize associations
  for (const assoc of mcd.associations) {
    const links = mcd.links.filter((l) => l.associationId === assoc.id);
    if (links.length < 2) continue;

    const isBinary = links.length === 2;
    const isReflexive = isBinary && links[0].entityId === links[1].entityId;
    const l0MaxOne = isMaxOne(links[0].cardinalityMax);
    const l1MaxOne = isMaxOne(links[1].cardinalityMax);

    if (isBinary && (l0MaxOne || l1MaxOne)) {
      // FK migration
      let fkSide = links[0];
      let refSide = links[1];
      let isUnique = false;

      if (l0MaxOne && !l1MaxOne) {
        fkSide = links[0];
        refSide = links[1];
      } else if (!l0MaxOne && l1MaxOne) {
        fkSide = links[1];
        refSide = links[0];
      } else {
        // Both max === 1: prefer the 1,1 side to host the FK
        isUnique = true;
        if (links[1].cardinalityMin === '1' && links[0].cardinalityMin === '0') {
          fkSide = links[1];
          refSide = links[0];
        } else {
          fkSide = links[0];
          refSide = links[1];
        }
      }

      const fkTableId = entityToTableId.get(fkSide.entityId);
      const refTableId = entityToTableId.get(refSide.entityId);
      const fkTable = fkTableId ? tablesById.get(fkTableId) : undefined;
      const refTable = refTableId ? tablesById.get(refTableId) : undefined;
      if (!fkTable || !refTable) continue;

      const refPks = refTable.columns.filter((c) => c.isPrimaryKey);
      const fkNullable = fkSide.isRelativeIdentifier ? false : fkSide.cardinalityMin === '0';
      const migratedColIds: string[] = [];

      for (const pk of refPks) {
        const colName = uniqueColumnName(
          fkTable.columns,
          pk.name,
          isReflexive ? fkSide.role || 'ref' : fkSide.role
        );
        const colId = `col_${fkSide.entityId}_fk_${fkSide.id}_${colName}`;
        fkTable.columns.push({
          id: colId,
          name: colName,
          logicalType: pk.logicalType,
          length: pk.length,
          precision: pk.precision,
          isPrimaryKey: fkSide.isRelativeIdentifier,
          isForeignKey: true,
          isUnique: isUnique && refPks.length === 1,
          nullable: fkNullable,
          references: {
            tableId: refTable.id,
            columnId: pk.id,
            onDelete: fkSide.isRelativeIdentifier ? 'CASCADE' : 'RESTRICT',
          },
        });
        migratedColIds.push(colId);
      }

      if (isUnique && migratedColIds.length > 1) {
        fkTable.uniqueConstraints.push({
          id: `uq_${fkSide.id}`,
          name: `uq_${fkTable.name}_${refTable.name}`,
          columnIds: migratedColIds,
        });
      }

      // Migrate association attributes to FK side
      for (const attrRef of assoc.attributes) {
        const col = makeColumnFromRef(assoc.id, attrRef, dictMap, fkNullable);
        if (col) {
          col.name = uniqueColumnName(fkTable.columns, col.name);
          col.isPrimaryKey = false;
          fkTable.columns.push(col);
        }
      }
    } else {
      // Associative table (n-n, reflexive n-n, or n-ary)
      const tableId = `tbl_${assoc.id}`;
      const assocCols: MldColumn[] = [];
      const entityToMigratedColIds = new Map<string, string[]>();

      const entityCounts = new Map<string, number>();
      for (const l of links) {
        entityCounts.set(l.entityId, (entityCounts.get(l.entityId) ?? 0) + 1);
      }

      for (let i = 0; i < links.length; i++) {
        const link = links[i];
        const refTableId = entityToTableId.get(link.entityId);
        const refTable = refTableId ? tablesById.get(refTableId) : undefined;
        if (!refTable) continue;

        const repeated = (entityCounts.get(link.entityId) ?? 0) > 1;
        const roleSuffix = link.role || (repeated ? `${i + 1}` : undefined);
        const refPks = refTable.columns.filter((c) => c.isPrimaryKey);
        const migratedIds: string[] = [];

        for (const pk of refPks) {
          const colName = uniqueColumnName(assocCols, pk.name, roleSuffix);
          const colId = `col_${assoc.id}_fk_${link.id}_${colName}`;
          assocCols.push({
            id: colId,
            name: colName,
            logicalType: pk.logicalType,
            length: pk.length,
            precision: pk.precision,
            isPrimaryKey: true,
            isForeignKey: true,
            isUnique: false,
            nullable: false,
            references: {
              tableId: refTable.id,
              columnId: pk.id,
              onDelete: 'CASCADE',
            },
          });
          migratedIds.push(colId);
        }
        entityToMigratedColIds.set(link.entityId, migratedIds);
      }

      for (const attrRef of assoc.attributes) {
        const col = makeColumnFromRef(assoc.id, attrRef, dictMap);
        if (col) {
          col.name = uniqueColumnName(assocCols, col.name);
          col.isPrimaryKey = false;
          assocCols.push(col);
        }
      }

      // CIF constraints on this association -> UNIQUE on determining FKs
      const uniqueConstraints = mcd.constraints
        .filter((c) => c.type === 'CIF' && c.associationId === assoc.id && c.sourceIds.length > 0)
        .map((c, idx) => {
          const colIds = c.sourceIds.flatMap((eid) => entityToMigratedColIds.get(eid) ?? []);
          return {
            id: `uq_${c.id}_${idx}`,
            name: `uq_${assoc.code || assoc.id}_cif_${idx + 1}`,
            columnIds: colIds,
          };
        })
        .filter((uq) => uq.columnIds.length > 0);

      tablesById.set(tableId, {
        id: tableId,
        name: assoc.code || assoc.name.toLowerCase(),
        sourceMcdId: assoc.id,
        sourceKind: 'association',
        position: { ...assoc.position },
        columns: assocCols,
        indexes: [],
        uniqueConstraints,
        comment: assoc.comment,
      });
    }
  }

  // Step 3: Preserve manual overrides, previous positions, and manual tables
  const prevTablesById = new Map((previousMld?.tables ?? []).map((t) => [t.id, t]));
  const overrides = previousMld?.manualOverrides ?? {};
  const finalTables: MldTable[] = [];

  for (const table of tablesById.values()) {
    const ov = overrides[table.id];
    const prev = prevTablesById.get(table.id);

    if (ov?.position) {
      table.position = { ...ov.position };
    } else if (prev?.position) {
      table.position = { ...prev.position };
    }

    if (ov?.indexes && ov.indexes.length > 0) {
      table.indexes = ov.indexes.map((idx) => ({ ...idx, columnIds: [...idx.columnIds] }));
    }

    if (ov?.fkActions) {
      for (const col of table.columns) {
        if (col.isForeignKey && col.references) {
          const act = ov.fkActions[col.name] ?? ov.fkActions[col.id];
          if (act) {
            col.references = {
              ...col.references,
              onDelete: act.onDelete ?? col.references.onDelete,
              onUpdate: act.onUpdate ?? col.references.onUpdate,
            };
          }
        }
      }
    }

    finalTables.push(table);
  }

  // Re-append manual tables
  for (const prevTbl of previousMld?.tables ?? []) {
    if (prevTbl.sourceKind === 'manual' && !tablesById.has(prevTbl.id)) {
      finalTables.push(prevTbl);
    }
  }

  return {
    tables: finalTables,
    lastGeneratedAt: new Date().toISOString(),
    isStale: false,
    manualOverrides: { ...overrides },
  };
}
