import type { FkAction, LogicalType, MldColumn, MldModel, MldTable } from './types';

function stripSqlComments(sql: string): string {
  let out = '';
  let i = 0;
  let inSingle = false;
  let inDouble = false;

  while (i < sql.length) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (inSingle) {
      out += ch;
      if (ch === "'" && sql[i - 1] !== '\\') inSingle = false;
      i++;
      continue;
    }
    if (inDouble) {
      out += ch;
      if (ch === '"' && sql[i - 1] !== '\\') inDouble = false;
      i++;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      out += ch;
      i++;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      out += ch;
      i++;
      continue;
    }
    if (ch === '-' && next === '-') {
      while (i < sql.length && sql[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < sql.length && !(sql[i] === '*' && sql[i + 1] === '/')) i++;
      i += 2;
      out += ' ';
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

function unquote(ident: string): string {
  const s = ident.trim();
  // Split schema.table outside of quotes first
  const parts: string[] = [];
  let cur = '';
  let quoteChar: string | null = null;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoteChar) {
      cur += ch;
      if ((quoteChar === '[' && ch === ']') || ch === quoteChar) quoteChar = null;
    } else if (ch === '"' || ch === '`' || ch === '[') {
      quoteChar = ch;
      cur += ch;
    } else if (ch === '.') {
      parts.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) parts.push(cur.trim());

  const target = parts[parts.length - 1] ?? s;
  if (
    (target.startsWith('`') && target.endsWith('`')) ||
    (target.startsWith('"') && target.endsWith('"')) ||
    (target.startsWith('[') && target.endsWith(']'))
  ) {
    return target.slice(1, -1).trim();
  }
  return target;
}

function extractBalancedBody(stmt: string, openIdx: number): string | null {
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  for (let i = openIdx; i < stmt.length; i++) {
    const ch = stmt[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (!inSingle && !inDouble) {
      if (ch === '(') depth++;
      else if (ch === ')') {
        depth--;
        if (depth === 0) return stmt.slice(openIdx + 1, i);
      }
    }
  }
  return null;
}

function splitTopLevel(input: string, sep = ','): string[] {
  const parts: string[] = [];
  let cur = '';
  let depth = 0;
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (!inSingle && !inDouble) {
      if (ch === '(') depth++;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (ch === sep && depth === 0) {
        if (cur.trim()) parts.push(cur.trim());
        cur = '';
        continue;
      }
    }
    cur += ch;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}

function mapSqlTypeToLogical(rawType: string): {
  logicalType: LogicalType;
  length?: number;
  precision?: number;
} {
  const upper = rawType.trim().toUpperCase();
  const parenMatch = upper.match(/^([A-Z0-9_ ]+?)\s*\(\s*(\d+)(?:\s*,\s*(\d+))?\s*\)/);
  const base = parenMatch ? parenMatch[1].trim() : upper;
  const n1 = parenMatch ? parseInt(parenMatch[2], 10) : undefined;
  const n2 = parenMatch && parenMatch[3] ? parseInt(parenMatch[3], 10) : undefined;

  if (base.includes('BIGINT')) return { logicalType: 'BIGINT' };
  if (base === 'TINYINT' && n1 === 1) return { logicalType: 'BOOLEAN' };
  if (base === 'NUMBER' && n1 === 1 && n2 === undefined) return { logicalType: 'BOOLEAN' };
  if (base === 'NUMBER' && n2 !== undefined) return { logicalType: 'DECIMAL', length: n1, precision: n2 };
  if (base === 'NUMBER' && n1 && n1 >= 15) return { logicalType: 'BIGINT' };
  if (base.includes('INT') || base === 'SERIAL' || base === 'NUMBER') return { logicalType: 'INT' };
  if (base.includes('DECIMAL') || base.includes('NUMERIC') || base.includes('FLOAT') || base.includes('DOUBLE') || base === 'REAL') {
    return { logicalType: 'DECIMAL', length: n1, precision: n2 };
  }
  if (base.includes('BOOL') || base === 'BIT') return { logicalType: 'BOOLEAN' };
  if (base.includes('UUID') || base === 'UNIQUEIDENTIFIER') return { logicalType: 'UUID' };
  if (base.includes('TIMESTAMP') || base.includes('DATETIME')) return { logicalType: 'DATETIME' };
  if (base === 'DATE') return { logicalType: 'DATE' };
  if (base === 'TIME') return { logicalType: 'TIME' };
  if (base.includes('BLOB') || base.includes('BYTEA') || base.includes('BINARY')) return { logicalType: 'BLOB' };
  if (/\(\s*MAX\s*\)$/i.test(upper)) return { logicalType: 'TEXT' };
  if (base.includes('TEXT') || base.includes('CLOB')) return { logicalType: 'TEXT' };
  if (base.includes('CHAR') || base.includes('VARYING')) return { logicalType: 'VARCHAR', length: n1 ?? 255 };
  return { logicalType: 'VARCHAR', length: n1 };
}

function parseFkAction(clause: string, kind: 'DELETE' | 'UPDATE'): FkAction | undefined {
  const re = new RegExp(`ON\\s+${kind}\\s+(CASCADE|RESTRICT|SET\\s+NULL|NO\\s+ACTION)`, 'i');
  const m = clause.match(re);
  if (!m) return undefined;
  return m[1].toUpperCase().replace(/\s+/g, ' ') as FkAction;
}

interface PendingFk {
  sourceTableName: string;
  sourceColName: string;
  refTableName: string;
  refColName: string;
  onDelete?: FkAction;
  onUpdate?: FkAction;
}

export function parseSqlToMld(sql: string): { mld: MldModel; warnings: string[] } {
  const cleaned = stripSqlComments(sql);
  const statements = splitTopLevel(cleaned, ';');
  const warnings: string[] = [];
  const tables: MldTable[] = [];
  const pendingFks: PendingFk[] = [];
  const pendingPks: { tableName: string; colNames: string[] }[] = [];
  const pendingUniques: { tableName: string; colNames: string[] }[] = [];

  for (const stmt of statements) {
    const trimmed = stmt.trim();
    if (!trimmed) continue;

    // CREATE TABLE
    const createHead = trimmed.match(
      /^CREATE\s+(?:TEMP(?:ORARY)?\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?((?:`[^`]+`|"[^"]+"|\[[^\]]+\]|[\w]+)(?:\.(?:`[^`]+`|"[^"]+"|\[[^\]]+\]|[\w]+))?)\s*\(/i
    );
    if (createHead) {
      const openIdx = trimmed.indexOf('(', createHead[0].length - 1);
      const body = extractBalancedBody(trimmed, openIdx);
      if (body === null) {
        warnings.push(`Parenthèse non fermée dans CREATE TABLE : ${trimmed.slice(0, 60)}`);
        continue;
      }
      const tableName = unquote(createHead[1]).toLowerCase();
      const tableId = `tbl_sql_${tableName}`;
      const items = splitTopLevel(body, ',');
      const columns: MldColumn[] = [];
      const pkColNames = new Set<string>();
      const uniqueGroups: string[][] = [];

      for (const rawItem of items) {
        const item = rawItem.trim();
        if (!item) continue;

        const withoutConstraint = item.replace(/^CONSTRAINT\s+[`"[\]\w]+\s+/i, '').trim();

        // Table-level PRIMARY KEY
        const pkMatch = withoutConstraint.match(/^PRIMARY\s+KEY\s*\(([^)]+)\)/i);
        if (pkMatch) {
          for (const cn of splitTopLevel(pkMatch[1], ',')) {
            pkColNames.add(unquote(cn).toLowerCase());
          }
          continue;
        }

        // Table-level FOREIGN KEY
        const fkMatch = withoutConstraint.match(
          /^FOREIGN\s+KEY\s*\(([^)]+)\)\s*REFERENCES\s+([`"[\]\w.]+)\s*\(([^)]+)\)([\s\S]*)/i
        );
        if (fkMatch) {
          const srcCols = splitTopLevel(fkMatch[1], ',').map((c) => unquote(c).toLowerCase());
          const refTableName = unquote(fkMatch[2]).toLowerCase();
          const refCols = splitTopLevel(fkMatch[3], ',').map((c) => unquote(c).toLowerCase());
          const rest = fkMatch[4] ?? '';
          const onDelete = parseFkAction(rest, 'DELETE');
          const onUpdate = parseFkAction(rest, 'UPDATE');
          for (let i = 0; i < srcCols.length; i++) {
            pendingFks.push({
              sourceTableName: tableName,
              sourceColName: srcCols[i],
              refTableName,
              refColName: refCols[i] ?? refCols[0],
              onDelete,
              onUpdate,
            });
          }
          continue;
        }

        // Table-level UNIQUE
        const uqMatch = withoutConstraint.match(/^UNIQUE(?:\s+KEY|\s+INDEX)?(?:\s+[`"[\]\w]+)?\s*\(([^)]+)\)/i);
        if (uqMatch) {
          uniqueGroups.push(splitTopLevel(uqMatch[1], ',').map((c) => unquote(c).toLowerCase()));
          continue;
        }

        // Table-level CHECK / INDEX / KEY -> ignore gracefully
        if (/^(CHECK|INDEX|KEY)\b/i.test(withoutConstraint)) {
          continue;
        }

        // Column definition (supports quoted identifiers & multi-word types like CHARACTER VARYING(100))
        const colMatch = item.match(
          /^(`[^`]+`|"[^"]+"|\[[^\]]+\]|[\w]+)\s+((?:CHARACTER\s+VARYING|DOUBLE\s+PRECISION|TIME\s+WITHOUT\s+TIME\s+ZONE|TIMESTAMP\s+WITHOUT\s+TIME\s+ZONE|TIMESTAMP\s+WITH\s+TIME\s+ZONE|[A-Za-z0-9_]+)(?:\s*\(\s*\d+(?:\s*,\s*\d+)?\s*\)|(?:\s*\(\s*MAX\s*\)))?)([\s\S]*)/i
        );
        if (!colMatch) {
          warnings.push(`Définition ignorée dans ${tableName} : ${item.slice(0, 60)}`);
          continue;
        }

        const colName = unquote(colMatch[1]).toLowerCase();
        const typeSpec = colMatch[2];
        const rest = colMatch[3] ?? '';
        const { logicalType, length, precision } = mapSqlTypeToLogical(typeSpec);
        const isPk = /\bPRIMARY\s+KEY\b/i.test(rest);
        const isNotNull = isPk || /\bNOT\s+NULL\b/i.test(rest);
        const isUnique = /\bUNIQUE\b/i.test(rest);
        const defMatch = rest.match(/\bDEFAULT\s+('(?:[^']|'')*'|[A-Za-z0-9_.+-]+)/i);

        const col: MldColumn = {
          id: `col_${tableName}_${colName}`,
          name: colName,
          logicalType,
          length,
          precision,
          isPrimaryKey: isPk,
          isForeignKey: false,
          isUnique,
          nullable: !isNotNull,
          defaultValue: defMatch ? defMatch[1] : undefined,
        };
        columns.push(col);

        // Inline REFERENCES
        const inlineRef = rest.match(/\bREFERENCES\s+([`"[\]\w.]+)\s*\(([^)]+)\)([\s\S]*)/i);
        if (inlineRef) {
          pendingFks.push({
            sourceTableName: tableName,
            sourceColName: colName,
            refTableName: unquote(inlineRef[1]).toLowerCase(),
            refColName: unquote(inlineRef[2]).toLowerCase(),
            onDelete: parseFkAction(inlineRef[3] ?? '', 'DELETE'),
            onUpdate: parseFkAction(inlineRef[3] ?? '', 'UPDATE'),
          });
        }
      }

      for (const col of columns) {
        if (pkColNames.has(col.name)) {
          col.isPrimaryKey = true;
          col.nullable = false;
        }
      }

      const uniqueConstraints = uniqueGroups
        .map((grp, idx) => {
          const colIds = grp
            .map((cn) => columns.find((c) => c.name === cn)?.id)
            .filter((id): id is string => Boolean(id));
          if (colIds.length === 1) {
            const c = columns.find((col) => col.id === colIds[0]);
            if (c) c.isUnique = true;
            return null;
          }
          return colIds.length > 1
            ? { id: `uq_${tableName}_${idx}`, name: `uq_${tableName}_${idx + 1}`, columnIds: colIds }
            : null;
        })
        .filter((u): u is NonNullable<typeof u> => u !== null);

      const idx = tables.length;
      tables.push({
        id: tableId,
        name: tableName,
        sourceKind: 'entity',
        position: { x: (idx % 3) * 320 + 60, y: Math.floor(idx / 3) * 260 + 60 },
        columns,
        indexes: [],
        uniqueConstraints,
      });
      continue;
    }

    // ALTER TABLE ... ADD CONSTRAINT ... FOREIGN KEY
    const alterFk = trimmed.match(
      /^ALTER\s+TABLE\s+([`"[\]\w.]+)\s+ADD\s+(?:CONSTRAINT\s+[`"[\]\w]+\s+)?FOREIGN\s+KEY\s*\(([^)]+)\)\s*REFERENCES\s+([`"[\]\w.]+)\s*\(([^)]+)\)([\s\S]*)/i
    );
    if (alterFk) {
      const sourceTableName = unquote(alterFk[1]).toLowerCase();
      const srcCols = splitTopLevel(alterFk[2], ',').map((c) => unquote(c).toLowerCase());
      const refTableName = unquote(alterFk[3]).toLowerCase();
      const refCols = splitTopLevel(alterFk[4], ',').map((c) => unquote(c).toLowerCase());
      const rest = alterFk[5] ?? '';
      const onDelete = parseFkAction(rest, 'DELETE');
      const onUpdate = parseFkAction(rest, 'UPDATE');
      for (let i = 0; i < srcCols.length; i++) {
        pendingFks.push({
          sourceTableName,
          sourceColName: srcCols[i],
          refTableName,
          refColName: refCols[i] ?? refCols[0],
          onDelete,
          onUpdate,
        });
      }
      continue;
    }

    // ALTER TABLE ... ADD CONSTRAINT ... PRIMARY KEY / UNIQUE
    const alterPk = trimmed.match(
      /^ALTER\s+TABLE\s+((?:`[^`]+`|"[^"]+"|\[[^\]]+\]|[\w]+)(?:\.(?:`[^`]+`|"[^"]+"|\[[^\]]+\]|[\w]+))?)\s+ADD\s+(?:CONSTRAINT\s+(?:`[^`]+`|"[^"]+"|\[[^\]]+\]|[\w]+)\s+)?PRIMARY\s+KEY\s*\(([^)]+)\)/i
    );
    if (alterPk) {
      pendingPks.push({
        tableName: unquote(alterPk[1]).toLowerCase(),
        colNames: splitTopLevel(alterPk[2], ',').map((c) => unquote(c).toLowerCase()),
      });
      continue;
    }

    const alterUq = trimmed.match(
      /^ALTER\s+TABLE\s+((?:`[^`]+`|"[^"]+"|\[[^\]]+\]|[\w]+)(?:\.(?:`[^`]+`|"[^"]+"|\[[^\]]+\]|[\w]+))?)\s+ADD\s+(?:CONSTRAINT\s+(?:`[^`]+`|"[^"]+"|\[[^\]]+\]|[\w]+)\s+)?UNIQUE\s*\(([^)]+)\)/i
    );
    if (alterUq) {
      pendingUniques.push({
        tableName: unquote(alterUq[1]).toLowerCase(),
        colNames: splitTopLevel(alterUq[2], ',').map((c) => unquote(c).toLowerCase()),
      });
      continue;
    }

    // Ignore DROP / CREATE INDEX silently; warn on everything else
    if (/^(DROP\s+TABLE|CREATE\s+(?:UNIQUE\s+)?INDEX|SET\b|USE\b)/i.test(trimmed)) {
      continue;
    }

    warnings.push(`Instruction SQL non prise en charge ignorée : ${trimmed.slice(0, 60)}`);
  }

  // Resolve pending PKs, UNIQUEs and FKs
  const tablesByName = new Map(tables.map((t) => [t.name, t]));
  for (const pk of pendingPks) {
    const tbl = tablesByName.get(pk.tableName);
    if (!tbl) continue;
    for (const cn of pk.colNames) {
      const col = tbl.columns.find((c) => c.name === cn);
      if (col) {
        col.isPrimaryKey = true;
        col.nullable = false;
      }
    }
  }
  for (const uq of pendingUniques) {
    const tbl = tablesByName.get(uq.tableName);
    if (!tbl) continue;
    const colIds = uq.colNames
      .map((cn) => tbl.columns.find((c) => c.name === cn)?.id)
      .filter((id): id is string => Boolean(id));
    if (colIds.length === 1) {
      const col = tbl.columns.find((c) => c.id === colIds[0]);
      if (col) col.isUnique = true;
    } else if (colIds.length > 1) {
      tbl.uniqueConstraints.push({
        id: `uq_${tbl.name}_${tbl.uniqueConstraints.length + 1}`,
        name: `uq_${tbl.name}_${tbl.uniqueConstraints.length + 1}`,
        columnIds: colIds,
      });
    }
  }
  for (const fk of pendingFks) {
    const srcTable = tablesByName.get(fk.sourceTableName);
    const refTable = tablesByName.get(fk.refTableName);
    if (!srcTable || !refTable) {
      warnings.push(
        `Clé étrangère ignorée : ${fk.sourceTableName}.${fk.sourceColName} -> ${fk.refTableName}.${fk.refColName} (table introuvable).`
      );
      continue;
    }
    const srcCol = srcTable.columns.find((c) => c.name === fk.sourceColName);
    const refCol = refTable.columns.find((c) => c.name === fk.refColName);
    if (!srcCol || !refCol) continue;
    srcCol.isForeignKey = true;
    srcCol.references = {
      tableId: refTable.id,
      columnId: refCol.id,
      onDelete: fk.onDelete,
      onUpdate: fk.onUpdate,
    };
  }

  return {
    mld: {
      tables,
      lastGeneratedAt: new Date().toISOString(),
      isStale: false,
      manualOverrides: {},
    },
    warnings,
  };
}
