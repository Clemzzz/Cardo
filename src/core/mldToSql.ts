import type {
  LogicalType,
  McdConstraint,
  MldColumn,
  MldModel,
  MldTable,
  MpdModel,
  NamingConvention,
  SqlDialect,
} from './types';

export function mapLogicalTypeToSql(
  type: LogicalType,
  dialect: SqlDialect,
  length?: number,
  precision?: number
): string {
  const len = length && length > 0 ? length : undefined;
  const prec = precision != null && precision >= 0 ? precision : undefined;

  switch (dialect) {
    case 'postgresql':
      switch (type) {
        case 'INT': return 'INTEGER';
        case 'BIGINT': return 'BIGINT';
        case 'DECIMAL': return `NUMERIC(${len ?? 10}, ${prec ?? 2})`;
        case 'VARCHAR': return `VARCHAR(${len ?? 255})`;
        case 'TEXT': return 'TEXT';
        case 'BOOLEAN': return 'BOOLEAN';
        case 'DATE': return 'DATE';
        case 'DATETIME': return 'TIMESTAMP';
        case 'TIME': return 'TIME';
        case 'BLOB': return 'BYTEA';
        case 'UUID': return 'UUID';
      }
      break;
    case 'mysql':
      switch (type) {
        case 'INT': return 'INT';
        case 'BIGINT': return 'BIGINT';
        case 'DECIMAL': return `DECIMAL(${len ?? 10}, ${prec ?? 2})`;
        case 'VARCHAR': return `VARCHAR(${len ?? 255})`;
        case 'TEXT': return 'TEXT';
        case 'BOOLEAN': return 'TINYINT(1)';
        case 'DATE': return 'DATE';
        case 'DATETIME': return 'DATETIME';
        case 'TIME': return 'TIME';
        case 'BLOB': return 'LONGBLOB';
        case 'UUID': return 'CHAR(36)';
      }
      break;
    case 'sqlite':
      switch (type) {
        case 'INT':
        case 'BIGINT':
        case 'BOOLEAN':
          return 'INTEGER';
        case 'DECIMAL':
          return 'REAL';
        case 'VARCHAR':
        case 'TEXT':
        case 'DATE':
        case 'DATETIME':
        case 'TIME':
        case 'UUID':
          return 'TEXT';
        case 'BLOB':
          return 'BLOB';
      }
      break;
    case 'oracle':
      switch (type) {
        case 'INT': return 'NUMBER(10)';
        case 'BIGINT': return 'NUMBER(19)';
        case 'DECIMAL': return `NUMBER(${len ?? 10}, ${prec ?? 2})`;
        case 'VARCHAR': return `VARCHAR2(${len ?? 255})`;
        case 'TEXT': return 'CLOB';
        case 'BOOLEAN': return 'NUMBER(1)';
        case 'DATE': return 'DATE';
        case 'DATETIME': return 'TIMESTAMP';
        case 'TIME': return 'VARCHAR2(8)';
        case 'BLOB': return 'BLOB';
        case 'UUID': return 'VARCHAR2(36)';
      }
      break;
    case 'sqlserver':
      switch (type) {
        case 'INT': return 'INT';
        case 'BIGINT': return 'BIGINT';
        case 'DECIMAL': return `DECIMAL(${len ?? 10}, ${prec ?? 2})`;
        case 'VARCHAR': return `NVARCHAR(${len ?? 255})`;
        case 'TEXT': return 'NVARCHAR(MAX)';
        case 'BOOLEAN': return 'BIT';
        case 'DATE': return 'DATE';
        case 'DATETIME': return 'DATETIME2';
        case 'TIME': return 'TIME';
        case 'BLOB': return 'VARBINARY(MAX)';
        case 'UUID': return 'UNIQUEIDENTIFIER';
      }
      break;
  }
}

const SQL_RESERVED_WORDS = new Set([
  'add', 'all', 'alter', 'and', 'any', 'as', 'asc', 'authorization',
  'begin', 'between', 'both', 'by',
  'case', 'cast', 'check', 'collate', 'column', 'comment', 'commit', 'connect', 'constraint', 'create', 'cross',
  'current_date', 'current_time', 'current_timestamp', 'current_user', 'cursor',
  'database', 'date', 'declare', 'default', 'delete', 'desc', 'distinct', 'drop',
  'else', 'end', 'escape', 'except', 'exec', 'execute', 'exists',
  'false', 'fetch', 'file', 'for', 'foreign', 'from', 'full', 'function',
  'grant', 'group',
  'having',
  'identity', 'ilike', 'in', 'index', 'inner', 'insert', 'intersect', 'into', 'is',
  'join',
  'key',
  'lateral', 'leading', 'left', 'level', 'like', 'limit', 'localtime', 'localtimestamp', 'lock',
  'minus', 'mode', 'modify',
  'natural', 'nocache', 'not', 'null', 'number',
  'offset', 'on', 'online', 'only', 'option', 'or', 'order', 'outer', 'over',
  'partition', 'pctfree', 'percent', 'pragma', 'primary', 'prior', 'procedure', 'public',
  'range', 'recursive', 'references', 'rename', 'resource', 'return', 'returns', 'revoke', 'right', 'role',
  'rollback', 'row', 'rownum', 'rows',
  'savepoint', 'schema', 'select', 'sequence', 'session', 'session_user', 'set', 'share', 'similar', 'some',
  'start', 'sysdate', 'system_user',
  'table', 'then', 'time', 'timestamp', 'to', 'top', 'trailing', 'transaction', 'trigger', 'true', 'truncate',
  'uid', 'union', 'unique', 'update', 'user', 'using',
  'vacuum', 'validate', 'values', 'view',
  'when', 'where', 'window', 'with',
]);

function formatSqlCommentLines(text: string): string[] {
  return text.split(/\r?\n/).map((line) => `-- ${line}`);
}

function formatIdentifier(name: string, convention: NamingConvention, dialect: SqlDialect, quote: boolean): string {
  const ascii = name
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'OE')
    .replace(/æ/g, 'ae')
    .replace(/Æ/g, 'AE')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  const tokens = ascii
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .split('_')
    .filter(Boolean);

  let formatted = '';
  if (tokens.length > 0) {
    if (convention === 'snake_case') {
      formatted = tokens.map((t) => t.toLowerCase()).join('_');
    } else if (convention === 'UPPER_CASE') {
      formatted = tokens.map((t) => t.toUpperCase()).join('_');
    } else {
      formatted = tokens
        .map((t, i) => (i === 0 ? t.toLowerCase() : t.charAt(0).toUpperCase() + t.slice(1).toLowerCase()))
        .join('');
    }
  }

  if (!formatted) {
    formatted = 'ident';
  } else if (/^[0-9]/.test(formatted)) {
    formatted = `_${formatted}`;
  }

  const mustQuote = quote || SQL_RESERVED_WORDS.has(formatted.toLowerCase());
  if (!mustQuote) return formatted;
  if (dialect === 'mysql') return `\`${formatted}\``;
  if (dialect === 'sqlserver') return `[${formatted}]`;
  return `"${formatted}"`;
}

function buildCompositeFkClause(
  cols: MldColumn[],
  refTable: MldTable,
  refCols: MldColumn[],
  mpd: MpdModel
): string {
  const { dialect, options } = mpd;
  const colList = cols
    .map((c) => formatIdentifier(c.name, options.namingConvention, dialect, options.quoteIdentifiers))
    .join(', ');
  const refTblId = formatIdentifier(refTable.name, options.namingConvention, dialect, options.quoteIdentifiers);
  const refColList = refCols
    .map((c) => formatIdentifier(c.name, options.namingConvention, dialect, options.quoteIdentifiers))
    .join(', ');
  let clause = `FOREIGN KEY (${colList}) REFERENCES ${refTblId} (${refColList})`;
  const firstRef = cols[0].references;
  if (firstRef?.onDelete) {
    if (dialect === 'oracle') {
      if (firstRef.onDelete === 'CASCADE' || firstRef.onDelete === 'SET NULL') {
        clause += ` ON DELETE ${firstRef.onDelete}`;
      }
    } else if (dialect === 'sqlserver') {
      if (firstRef.onDelete !== 'RESTRICT') {
        clause += ` ON DELETE ${firstRef.onDelete}`;
      }
    } else {
      clause += ` ON DELETE ${firstRef.onDelete}`;
    }
  }
  if (firstRef?.onUpdate && dialect !== 'oracle') {
    if (dialect !== 'sqlserver' || firstRef.onUpdate !== 'RESTRICT') {
      clause += ` ON UPDATE ${firstRef.onUpdate}`;
    }
  }
  return clause;
}

export function generateSqlDdl(
  mld: MldModel,
  mpd: MpdModel,
  constraints: McdConstraint[] = []
): string {
  const { dialect, options, tableOptions } = mpd;
  const fmt = (n: string) => formatIdentifier(n, options.namingConvention, dialect, options.quoteIdentifiers);
  const tableMap = new Map(mld.tables.map((t) => [t.id, t]));

  // Kahn topological sort; remaining cyclic tables appended deterministically
  const deps = new Map<string, Set<string>>();
  const dependents = new Map<string, Set<string>>();
  for (const t of mld.tables) {
    deps.set(t.id, new Set());
    dependents.set(t.id, new Set());
  }
  for (const t of mld.tables) {
    for (const c of t.columns) {
      if (c.isForeignKey && c.references && c.references.tableId !== t.id && tableMap.has(c.references.tableId)) {
        deps.get(t.id)!.add(c.references.tableId);
        dependents.get(c.references.tableId)!.add(t.id);
      }
    }
  }

  const ordered: MldTable[] = [];
  const placed = new Set<string>();
  const queue = mld.tables.filter((t) => deps.get(t.id)!.size === 0);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (placed.has(cur.id)) continue;
    placed.add(cur.id);
    ordered.push(cur);
    for (const depId of dependents.get(cur.id) ?? []) {
      const set = deps.get(depId)!;
      set.delete(cur.id);
      if (set.size === 0 && !placed.has(depId)) {
        queue.push(tableMap.get(depId)!);
      }
    }
  }

  // Any remaining tables participate in a cycle
  for (const t of mld.tables) {
    if (!placed.has(t.id)) {
      placed.add(t.id);
      ordered.push(t);
    }
  }

  const lines: string[] = [];
  if (options.includeComments) {
    lines.push(`-- Script SQL généré par Cardo`);
    lines.push(`-- Dialecte cible : ${dialect.toUpperCase()}`);
    lines.push('');
  }

  if (options.includeDropStatements && ordered.length > 0) {
    for (const t of [...ordered].reverse()) {
      const tName = fmt(t.name);
      if (dialect === 'oracle') {
        lines.push(`DROP TABLE ${tName} CASCADE CONSTRAINTS;`);
      } else {
        lines.push(`DROP TABLE IF EXISTS ${tName};`);
      }
    }
    lines.push('');
  }

  const createdSoFar = new Set<string>();
  const deferredAlters: string[] = [];

  for (const table of ordered) {
    const tName = fmt(table.name);
    if (options.includeComments && table.comment) {
      lines.push(...formatSqlCommentLines(table.comment));
    }

    const bodyLines: string[] = [];

    for (const col of table.columns) {
      const cName = fmt(col.name);
      const sqlType = mapLogicalTypeToSql(col.logicalType, dialect, col.length, col.precision);
      const parts = [`  ${cName} ${sqlType}`];
      if (col.defaultValue !== undefined && col.defaultValue.trim() !== '') {
        parts.push(`DEFAULT ${col.defaultValue}`);
      }
      if (!col.nullable) parts.push('NOT NULL');
      if (col.isUnique && !col.isPrimaryKey) parts.push('UNIQUE');
      bodyLines.push(parts.join(' '));
    }

    const pkCols = table.columns.filter((c) => c.isPrimaryKey);
    if (pkCols.length > 0) {
      const pkName = fmt(`pk_${table.name}`);
      const pkList = pkCols.map((c) => fmt(c.name)).join(', ');
      bodyLines.push(`  CONSTRAINT ${pkName} PRIMARY KEY (${pkList})`);
    }

    for (const uq of table.uniqueConstraints) {
      const cols = uq.columnIds
        .map((cid) => table.columns.find((c) => c.id === cid))
        .filter((c): c is MldColumn => Boolean(c));
      if (cols.length > 0) {
        bodyLines.push(`  CONSTRAINT ${fmt(uq.name)} UNIQUE (${cols.map((c) => fmt(c.name)).join(', ')})`);
      }
    }

    // Group FK columns belonging to the same relationship (supports composite PK references)
    const fkGroups: { key: string; refTable: MldTable; cols: MldColumn[]; refCols: MldColumn[] }[] = [];
    const fkGroupMap = new Map<string, (typeof fkGroups)[number]>();

    for (const col of table.columns) {
      if (!col.isForeignKey || !col.references) continue;
      const refTable = tableMap.get(col.references.tableId);
      const refCol = refTable?.columns.find((c) => c.id === col.references!.columnId);
      if (!refTable || !refCol) continue;

      const linkPrefixMatch = col.id.match(/^(col_[^_]+_fk_[^_]+)_/);
      const groupKey = linkPrefixMatch ? `${linkPrefixMatch[1]}::${refTable.id}` : `${refTable.id}::${col.references.onDelete ?? ''}`;
      const existing = fkGroupMap.get(groupKey);
      if (existing && !existing.refCols.some((rc) => rc.id === refCol.id)) {
        existing.cols.push(col);
        existing.refCols.push(refCol);
      } else {
        const uniqueKey = existing ? `${groupKey}::${col.id}` : groupKey;
        const grp = { key: uniqueKey, refTable, cols: [col], refCols: [refCol] };
        fkGroups.push(grp);
        fkGroupMap.set(uniqueKey, grp);
      }
    }

    for (const grp of fkGroups) {
      const fkName = fmt(`fk_${table.name}_${grp.cols[0].name}`);
      const fkClause = buildCompositeFkClause(grp.cols, grp.refTable, grp.refCols, mpd);

      // Defer self-referencing or forward/cyclic FKs to ALTER TABLE (except SQLite which lacks ALTER ADD FK)
      const isCycleOrSelf = grp.refTable.id === table.id || !createdSoFar.has(grp.refTable.id);
      if (isCycleOrSelf && dialect !== 'sqlite') {
        deferredAlters.push(`ALTER TABLE ${tName} ADD CONSTRAINT ${fkName} ${fkClause};`);
      } else {
        bodyLines.push(`  CONSTRAINT ${fkName} ${fkClause}`);
      }
    }

    const opts = tableOptions[table.id];
    const suffixes: string[] = [];
    if (dialect === 'mysql' && opts?.engine) suffixes.push(`ENGINE=${opts.engine}`);
    if (opts?.tablespace) suffixes.push(`TABLESPACE ${opts.tablespace}`);
    if (opts?.customSqlSuffix) suffixes.push(opts.customSqlSuffix);
    const suffixStr = suffixes.length > 0 ? ` ${suffixes.join(' ')}` : '';

    lines.push(`CREATE TABLE ${tName} (`);
    lines.push(bodyLines.join(',\n'));
    lines.push(`)${suffixStr};`);
    lines.push('');

    createdSoFar.add(table.id);

    for (const idx of table.indexes) {
      const idxCols = idx.columnIds
        .map((cid) => table.columns.find((c) => c.id === cid))
        .filter((c): c is MldColumn => Boolean(c));
      if (idxCols.length === 0) continue;
      const uniq = idx.unique ? 'UNIQUE ' : '';
      lines.push(
        `CREATE ${uniq}INDEX ${fmt(idx.name)} ON ${tName} (${idxCols.map((c) => fmt(c.name)).join(', ')});`
      );
    }
    if (table.indexes.length > 0) lines.push('');
  }

  if (deferredAlters.length > 0) {
    if (options.includeComments) {
      lines.push('-- Clés étrangères différées (cycles ou références réflexives)');
    }
    lines.push(...deferredAlters);
    lines.push('');
  }

  const nonCifConstraints = constraints.filter((c) => c.type !== 'CIF');
  if (options.includeComments && nonCifConstraints.length > 0) {
    lines.push('-- Contraintes Merise 2 documentées (à appliquer côté applicatif ou triggers)');
    for (const c of nonCifConstraints) {
      lines.push(...formatSqlCommentLines(`Contrainte Merise 2 [${c.type}] : ${c.label || c.id}`));
    }
    lines.push('');
  }

  return lines.join('\n').trim() + '\n';
}
