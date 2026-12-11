import type {
  DataDictionaryEntry,
  McdAssociation,
  McdEntity,
  McdLink,
  McdModel,
  MldColumn,
  MldModel,
  MldTable,
} from './types';

function toTitleCase(code: string): string {
  return code
    .split('_')
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join('');
}

export function inferMcdFromMld(mld: MldModel): {
  mcd: McdModel;
  dictionary: DataDictionaryEntry[];
} {
  const referencedTableIds = new Set<string>();
  for (const t of mld.tables) {
    for (const c of t.columns) {
      if (c.isForeignKey && c.references) {
        referencedTableIds.add(c.references.tableId);
      }
    }
  }

  const dictionary: DataDictionaryEntry[] = [];
  const dictKeyToId = new Map<string, string>();

  function getOrCreateDictEntry(col: MldColumn): string {
    const key = `${col.name}|${col.logicalType}|${col.length ?? ''}|${col.precision ?? ''}`;
    const existing = dictKeyToId.get(key);
    if (existing) return existing;
    const id = `dict_rev_${dictionary.length + 1}_${col.name}`;
    dictionary.push({
      id,
      code: col.name,
      label: toTitleCase(col.name),
      logicalType: col.logicalType,
      length: col.length,
      precision: col.precision,
      nullable: col.nullable,
      defaultValue: col.defaultValue,
    });
    dictKeyToId.set(key, id);
    return id;
  }

  const associativeTables = new Set<string>();
  for (const t of mld.tables) {
    const pks = t.columns.filter((c) => c.isPrimaryKey);
    const allPkAreFk = pks.length >= 2 && pks.every((c) => c.isForeignKey && c.references);
    if (allPkAreFk && !referencedTableIds.has(t.id)) {
      associativeTables.add(t.id);
    }
  }

  const entities: McdEntity[] = [];
  const associations: McdAssociation[] = [];
  const links: McdLink[] = [];
  const tableIdToEntityId = new Map<string, string>();

  // 1. Create entities for non-associative tables
  const entityTables = mld.tables.filter((t) => !associativeTables.has(t.id));
  entityTables.forEach((table, idx) => {
    const entityId = `ent_rev_${table.name}`;
    tableIdToEntityId.set(table.id, entityId);
    const ownCols = table.columns.filter((c) => !c.isForeignKey);
    const attributes = ownCols.map((col) => ({
      dictionaryId: getOrCreateDictEntry(col),
      isIdentifier: col.isPrimaryKey,
    }));

    entities.push({
      id: entityId,
      name: toTitleCase(table.name),
      code: table.name,
      position: { x: (idx % 3) * 360 + 80, y: Math.floor(idx / 3) * 280 + 80 },
      attributes,
    });
  });

  // 2. Create associations for associative tables (n-n / n-ary)
  mld.tables
    .filter((t) => associativeTables.has(t.id))
    .forEach((table, idx) => {
      const assocId = `assoc_rev_${table.name}`;
      const nonFkCols = table.columns.filter((c) => !c.isForeignKey);
      const attributes = nonFkCols.map((col) => ({
        dictionaryId: getOrCreateDictEntry(col),
        isIdentifier: false,
      }));

      associations.push({
        id: assocId,
        name: toTitleCase(table.name),
        code: table.name,
        position: { x: idx * 300 + 240, y: 380 },
        attributes,
      });

      const fkCols = table.columns.filter((c) => c.isForeignKey && c.references);
      fkCols.forEach((fk, fIdx) => {
        const targetEntityId = tableIdToEntityId.get(fk.references!.tableId);
        if (!targetEntityId) return;
        links.push({
          id: `lnk_rev_${table.name}_${fIdx}`,
          entityId: targetEntityId,
          associationId: assocId,
          cardinalityMin: '0',
          cardinalityMax: 'n',
          isRelativeIdentifier: false,
        });
      });
    });

  // 3. Create binary associations for FKs on entity tables
  entityTables.forEach((table: MldTable) => {
    const srcEntityId = tableIdToEntityId.get(table.id);
    if (!srcEntityId) return;
    const fkCols = table.columns.filter((c) => c.isForeignKey && c.references);

    fkCols.forEach((fk, fIdx) => {
      const refEntityId = tableIdToEntityId.get(fk.references!.tableId);
      if (!refEntityId) return;

      const srcEnt = entities.find((e) => e.id === srcEntityId)!;
      const refEnt = entities.find((e) => e.id === refEntityId)!;
      const assocId = `assoc_rev_${table.name}_${fk.name}_${fIdx}`;

      associations.push({
        id: assocId,
        name: `Lier_${toTitleCase(table.name)}_${toTitleCase(refEnt.code)}`,
        code: `lier_${table.name}_${refEnt.code}`,
        position: {
          x: Math.round((srcEnt.position.x + refEnt.position.x) / 2),
          y: Math.round((srcEnt.position.y + refEnt.position.y) / 2) + 40,
        },
        attributes: [],
      });

      const isRelative = fk.isPrimaryKey;
      links.push({
        id: `lnk_rev_src_${assocId}`,
        entityId: srcEntityId,
        associationId: assocId,
        cardinalityMin: fk.nullable && !isRelative ? '0' : '1',
        cardinalityMax: '1',
        isRelativeIdentifier: isRelative,
      });
      links.push({
        id: `lnk_rev_ref_${assocId}`,
        entityId: refEntityId,
        associationId: assocId,
        cardinalityMin: '0',
        cardinalityMax: fk.isUnique ? '1' : 'n',
        isRelativeIdentifier: false,
      });
    });
  });

  return {
    mcd: {
      entities,
      associations,
      links,
      inheritances: [],
      constraints: [],
      notes: [],
    },
    dictionary,
  };
}
