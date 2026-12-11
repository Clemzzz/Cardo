import { unzipSync, zipSync } from 'fflate';
import { createEmptyProject, createId } from './persistence';
import { transformMcdToMld } from './mcdToMld';
import { inferMcdFromMld } from './mldToMcd';
import type {
  DataDictionaryEntry,
  LogicalType,
  McdAssociation,
  McdEntity,
  McdLink,
  MeriseProject,
  MldColumn,
  MldModel,
  MldTable,
} from './types';

export interface WinDesignWorkspaceEntry {
  type: number;
  filename: string;
  label: string;
}

export interface WinDesignWorkspace {
  name: string;
  files: WinDesignWorkspaceEntry[];
}

const WD_HEADER_SIG =
  'XcCBBsoHvqrRBa5gQbmKUiobAatRxpc4NZqQq/5Q4f/tT/9ITIxS8APHywyJiC89T/z16mUaTD5K+1B3RwLGigg==';

// ---------------------------------------------------------------------------
// 1. Workspace (.WS) — exact Win'Design plain-text format
// ---------------------------------------------------------------------------

export function parseWinDesignWorkspace(text: string): WinDesignWorkspace {
  const nameMatch = text.match(/@nom\s+"([^"]*)"/);
  const name = nameMatch ? nameMatch[1] : 'Workspace';
  const files: WinDesignWorkspaceEntry[] = [];
  const lineRe = /@i\s+\d+\s+@t\s+(\d+)\s+@f\s+"([^"]+)"\s+@n\s+"([^"]+)"/g;
  let m: RegExpExecArray | null;
  while ((m = lineRe.exec(text)) !== null) {
    files.push({ type: parseInt(m[1], 10), filename: m[2], label: m[3] });
  }
  return { name, files };
}

export function exportWinDesignWorkspace(
  projectName: string,
  files: { filename: string; label: string; type?: number }[]
): string {
  const lines = ['@vernum 3', '@code WD_WORKSPACE', `@nom "${projectName.replace(/"/g, "'")}"`];
  for (const f of files) {
    lines.push(`@i 1 @t ${f.type ?? 103} @f "${f.filename}" @n "${f.label}" @o`);
  }
  return lines.join('\r\n') + '\r\n';
}

// ---------------------------------------------------------------------------
// 2. Binary helpers (MFC CArchive / Latin-1 CString)
// ---------------------------------------------------------------------------

function readLatin1(bytes: Uint8Array, offset: number, length: number): string {
  let s = '';
  for (let i = 0; i < length && offset + i < bytes.length; i++) {
    s += String.fromCharCode(bytes[offset + i]);
  }
  return s;
}

function writeLatin1(str: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < str.length; i++) {
    out.push(str.charCodeAt(i) & 0xff);
  }
  return out;
}

function readU16(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readU32(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

function pushU16(buf: number[], v: number) {
  buf.push(v & 0xff, (v >>> 8) & 0xff);
}

function pushU32(buf: number[], v: number) {
  buf.push(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff);
}

function pushCString(buf: number[], s: string) {
  const bytes = writeLatin1(s);
  if (bytes.length < 255) {
    buf.push(bytes.length);
  } else {
    buf.push(0xff);
    pushU16(buf, bytes.length);
  }
  for (const b of bytes) buf.push(b);
}

function pushClassTag(buf: number[], className: string, schema = 0) {
  buf.push(0xff, 0xff);
  pushU16(buf, schema);
  pushU16(buf, className.length);
  for (const b of writeLatin1(className)) buf.push(b);
}

function findBytes(haystack: Uint8Array, needle: string, from = 0): number {
  const n = writeLatin1(needle);
  outer: for (let i = from; i <= haystack.length - n.length; i++) {
    for (let j = 0; j < n.length; j++) {
      if (haystack[i + j] !== n[j]) continue outer;
    }
    return i;
  }
  return -1;
}

function mapWdTypeToLogical(raw: string): { logicalType: LogicalType; length?: number } {
  const u = raw.toUpperCase();
  if (u.includes('DATE') || u.includes('TIME')) return { logicalType: 'DATE' };
  if (u.includes('BOOL')) return { logicalType: 'BOOLEAN' };
  if (u.includes('DOUBLE') || u.includes('FLOAT') || u.includes('DEC')) return { logicalType: 'DECIMAL', length: 10 };
  if (u.includes('NUMBER') || u.includes('INT') || u.includes('LONG')) return { logicalType: 'INT' };
  if (u.includes('CLOB') || u.includes('MEMO')) return { logicalType: 'TEXT' };
  if (u.includes('BLOB') || u.includes('RAW')) return { logicalType: 'BLOB' };
  return { logicalType: 'VARCHAR', length: 100 };
}

function mapLogicalToWdMcdType(t: LogicalType): string {
  switch (t) {
    case 'INT':
    case 'BIGINT':
      return 'DB_DOUBLE';
    case 'DECIMAL':
      return 'DB_DOUBLE';
    case 'DATE':
    case 'DATETIME':
    case 'TIME':
      return 'DB_DATE';
    case 'BOOLEAN':
      return 'DB_BOOL';
    default:
      return 'DB_TEXT';
  }
}

function mapLogicalToWdOracleType(t: LogicalType): string {
  switch (t) {
    case 'INT':
    case 'BIGINT':
    case 'DECIMAL':
    case 'BOOLEAN':
      return 'NUMBER';
    case 'DATE':
    case 'DATETIME':
    case 'TIME':
      return 'DATE';
    case 'TEXT':
      return 'CLOB';
    case 'BLOB':
      return 'BLOB';
    default:
      return 'VARCHAR2';
  }
}

function unwrapZipPayload(bytes: Uint8Array): Uint8Array {
  if (bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const entries = unzipSync(bytes);
    const firstKey = Object.keys(entries)[0];
    if (!firstKey) throw new Error('Archive Win\'Design vide.');
    return entries[firstKey];
  }
  return bytes;
}

interface ScannedRecord {
  offset: number;
  objId: number;
  name: string;
  sectionEnd: number;
}

/**
 * Scans MFC CArchive object headers starting at `startOffset`:
 * Each Win'Design model object (CEntite, CPropriete, CRelation, CPatte, CTable, CAttribut, CPatteCle)
 * begins with either a new class tag `FF FF 00 00 <len> <ClassName>` or a 2-byte back-ref `<lo> 80`,
 * followed immediately by `<uint32 objId><uint8 nameLen><ASCII name>` and `0x03 0x80 0x03` ~45 bytes later.
 */
function scanNamedRecords(data: Uint8Array, startOffset: number): ScannedRecord[] {
  const records: ScannedRecord[] = [];
  const validName = /^[A-Za-z_][A-Za-z0-9_.\- ]{1,80}$/;

  for (let i = startOffset; i < data.length - 40; i++) {
    // Anchor on the distinctive Win'Design CObject base marker: 03 80 03 00
    // Wait: let's scan directly for `<uint32 objId><len><name>` right after either `FF FF 00 00 <clen> <CName>` or `<tagLo> 80`
    let objStart = -1;
    if (data[i] === 0xff && data[i + 1] === 0xff && data[i + 2] === 0x00 && data[i + 3] === 0x00) {
      const clen = readU16(data, i + 4);
      if (clen >= 4 && clen <= 32 && i + 6 + clen + 6 < data.length) {
        const cname = readLatin1(data, i + 6, clen);
        if (/^C[A-Za-z0-9_]+$/.test(cname)) {
          objStart = i + 6 + clen;
        }
      }
    } else if (data[i + 1] === 0x80 && data[i] >= 0x04 && data[i] <= 0xfe) {
      objStart = i + 2;
    }

    if (objStart < 0 || objStart + 6 >= data.length) continue;

    const objId = readU32(data, objStart);
    const nameLen = data[objStart + 4];
    if (objId === 0 || objId > 50000 || nameLen < 2 || nameLen > 80 || objStart + 5 + nameLen + 10 >= data.length) {
      continue;
    }

    const name = readLatin1(data, objStart + 5, nameLen);
    if (!validName.test(name)) continue;

    // Confirm Win'Design object signature: `FF FF FF FF` appears within 80 bytes after name
    const afterName = objStart + 5 + nameLen;
    let hasWdMarker = false;
    for (let k = afterName; k < Math.min(afterName + 80, data.length - 4); k++) {
      if (data[k] === 0xff && data[k + 1] === 0xff && data[k + 2] === 0xff && data[k + 3] === 0xff) {
        hasWdMarker = true;
        break;
      }
    }
    if (!hasWdMarker) continue;

    // Avoid duplicate match if previous record ended at the same objStart
    if (records.length > 0 && Math.abs(records[records.length - 1].offset - objStart) < 8) continue;

    records.push({ offset: objStart, objId, name, sectionEnd: data.length });
    i = afterName + 20;
  }

  for (let idx = 0; idx < records.length - 1; idx++) {
    records[idx].sectionEnd = records[idx + 1].offset;
  }
  return records;
}

// ---------------------------------------------------------------------------
// 3. Importer: Win'Design .MCD -> MeriseProject
// ---------------------------------------------------------------------------

export function importWinDesignMcd(bytes: Uint8Array, filename = 'Import.mcd'): MeriseProject {
  const data = unwrapZipPayload(bytes);
  const entStart = findBytes(data, 'CEntite');
  const relStart = findBytes(data, 'CRelation');
  const scanFrom = entStart >= 0 ? Math.max(0, entStart - 6) : 0;

  const records = scanNamedRecords(data, scanFrom);
  const project = createEmptyProject(filename.replace(/\.[^.]+$/, ''));

  const entityByWdId = new Map<number, McdEntity>();
  const entityByName = new Map<string, McdEntity>();
  const assocByWdId = new Map<number, McdAssociation>();
  const assocByName = new Map<string, McdAssociation>();
  const dictByCode = new Map<string, DataDictionaryEntry>();

  const getOrCreateDict = (code: string, logicalType: LogicalType, length?: number): string => {
    const clean = code.toLowerCase().replace(/[^a-z0-9_]/g, '_');
    const existing = dictByCode.get(clean);
    if (existing) return existing.id;
    const entry: DataDictionaryEntry = {
      id: createId('dict'),
      code: clean,
      label: code,
      logicalType,
      length,
      nullable: true,
    };
    dictByCode.set(clean, entry);
    project.dictionary.push(entry);
    return entry.id;
  };

  // Pass 1: Separate Entities, Relations, Properties ("OWNER.PROP"), and Pattes
  const patteCandidates: ScannedRecord[] = [];

  for (const rec of records) {
    const slice = data.subarray(rec.offset, rec.sectionEnd);
    const sliceText = readLatin1(slice, 0, slice.length);

    if (rec.name.includes('.')) {
      // Property: OWNER.PROP_NAME
      const [ownerName, propName] = rec.name.split('.', 2);
      const isId = sliceText.includes('Identifiant');
      const typeMatch = sliceText.match(/DB_(?:TEXT|DOUBLE|DATE|INTEGER|LONG|BOOL|VARCHAR)/i);
      const { logicalType, length } = mapWdTypeToLogical(typeMatch ? typeMatch[0] : 'DB_TEXT');
      const dictId = getOrCreateDict(propName, logicalType, length);
      if (isId) {
        const d = project.dictionary.find((e) => e.id === dictId);
        if (d) d.nullable = false;
      }

      const ent = entityByName.get(ownerName);
      if (ent && !ent.attributes.some((a) => a.dictionaryId === dictId)) {
        ent.attributes.push({ dictionaryId: dictId, isIdentifier: isId });
        continue;
      }
      const assoc = assocByName.get(ownerName);
      if (assoc && !assoc.attributes.some((a) => a.dictionaryId === dictId)) {
        assoc.attributes.push({ dictionaryId: dictId, isIdentifier: false });
      }
      continue;
    }

    // Before CRelation offset -> Entity; at or after CRelation -> Relation or Patte
    const isRelationRegion = relStart >= 0 && rec.offset >= relStart - 6;

    if (!isRelationRegion) {
      if (!entityByName.has(rec.name)) {
        const idx = project.mcd.entities.length;
        const ent: McdEntity = {
          id: `ent_wd_${rec.objId}`,
          name: rec.name,
          code: rec.name.toLowerCase(),
          position: { x: (idx % 4) * 300 + 60, y: Math.floor(idx / 4) * 260 + 60 },
          attributes: [],
          color: '#0071E3',
        };
        project.mcd.entities.push(ent);
        entityByWdId.set(rec.objId, ent);
        entityByName.set(rec.name, ent);
      }
    } else {
      // Distinguish CPatte (has cardinality bytes near tail) vs CRelation
      const hasCardBytes = /[\x01][01][\x01][1nN]/.test(sliceText.slice(-64));
      if (hasCardBytes) {
        patteCandidates.push(rec);
      } else if (!assocByName.has(rec.name)) {
        const idx = project.mcd.associations.length;
        const assoc: McdAssociation = {
          id: `assoc_wd_${rec.objId}`,
          name: rec.name,
          code: rec.name.toLowerCase(),
          position: { x: (idx % 3) * 320 + 200, y: Math.floor(idx / 3) * 220 + 160 },
          attributes: [],
        };
        project.mcd.associations.push(assoc);
        assocByWdId.set(rec.objId, assoc);
        assocByName.set(rec.name, assoc);
      }
    }
  }

  // Pass 2: Decode CPatte links (relationId, entityId, cardMin, cardMax, isRelative)
  for (const patte of patteCandidates) {
    const slice = data.subarray(patte.offset, patte.sectionEnd);
    // Find `\x01 <'0'|'1'> \x01 <'1'|'n'|'N'>` in tail
    let cardIdx = -1;
    for (let k = Math.max(0, slice.length - 64); k < slice.length - 4; k++) {
      if (
        slice[k] === 0x01 &&
        (slice[k + 1] === 0x30 || slice[k + 1] === 0x31) &&
        slice[k + 2] === 0x01 &&
        (slice[k + 3] === 0x31 || slice[k + 3] === 0x6e || slice[k + 3] === 0x4e)
      ) {
        cardIdx = k;
        break;
      }
    }
    if (cardIdx < 14) continue;

    const relId = readU32(slice, cardIdx - 14);
    const entId = readU32(slice, cardIdx - 10);
    const cardMin = String.fromCharCode(slice[cardIdx + 1]) as '0' | '1';
    const cardMax = String.fromCharCode(slice[cardIdx + 3]).toLowerCase();
    const relFlagOffset = cardIdx + 12;
    const isRelative = relFlagOffset < slice.length && slice[relFlagOffset] === 1;

    const ent = entityByWdId.get(entId);
    const assoc = assocByWdId.get(relId);
    if (!ent || !assoc) continue;

    const link: McdLink = {
      id: `lnk_wd_${patte.objId}`,
      entityId: ent.id,
      associationId: assoc.id,
      cardinalityMin: cardMin,
      cardinalityMax: cardMax,
      isRelativeIdentifier: isRelative && cardMin === '1' && cardMax === '1',
    };
    project.mcd.links.push(link);
  }

  project.mld = transformMcdToMld(project.mcd, project.dictionary);
  return project;
}

// ---------------------------------------------------------------------------
// 4. Importer: Win'Design .MLR -> MeriseProject
// ---------------------------------------------------------------------------

export function importWinDesignMlr(bytes: Uint8Array, filename = 'Import.mlr'): MeriseProject {
  const data = unwrapZipPayload(bytes);
  const tblStart = findBytes(data, 'CTable');
  const fkStart = findBytes(data, 'CPatteCle');
  const scanFrom = tblStart >= 0 ? Math.max(0, tblStart - 6) : 0;

  const records = scanNamedRecords(data, scanFrom);
  const tables: MldTable[] = [];
  const tableByName = new Map<string, MldTable>();

  for (const rec of records) {
    const slice = data.subarray(rec.offset, rec.sectionEnd);
    const sliceText = readLatin1(slice, 0, slice.length);
    const inFkRegion = fkStart >= 0 && rec.offset >= fkStart - 6;

    if (rec.name.includes('.')) {
      const [tblName, colName] = rec.name.split('.', 2);
      // Skip primary key constraint object `TABLE.PK_TABLE`
      if (colName.toUpperCase().startsWith('PK_')) continue;
      const tbl = tableByName.get(tblName);
      if (!tbl) continue;

      const isPk = /\x02PK\x00/.test(sliceText) || sliceText.includes('PK_');
      const typeMatch = sliceText.match(/VARCHAR2|NVARCHAR2|NUMBER|DATE|CLOB|BLOB|CHAR|FLOAT|INT/i);
      const { logicalType, length } = mapWdTypeToLogical(typeMatch ? typeMatch[0] : 'VARCHAR2');

      if (!tbl.columns.some((c) => c.name.toLowerCase() === colName.toLowerCase())) {
        const col: MldColumn = {
          id: `col_wd_${rec.objId}`,
          name: colName.toLowerCase(),
          logicalType,
          length,
          isPrimaryKey: isPk,
          isForeignKey: false,
          isUnique: false,
          nullable: !isPk,
        };
        tbl.columns.push(col);
      }
      continue;
    }

    if (!inFkRegion && !rec.name.toUpperCase().startsWith('FK_') && !rec.name.toUpperCase().startsWith('PK_')) {
      if (!tableByName.has(rec.name)) {
        const idx = tables.length;
        const tbl: MldTable = {
          id: `tbl_wd_${rec.objId}`,
          name: rec.name.toLowerCase(),
          sourceKind: 'entity',
          position: { x: (idx % 4) * 300 + 60, y: Math.floor(idx / 4) * 240 + 60 },
          columns: [],
          indexes: [],
          uniqueConstraints: [],
        };
        tables.push(tbl);
        tableByName.set(rec.name, tbl);
      }
    }
  }

  // Link FKs by matching PK column names across tables if CPatteCle names match FK_<CHILD>_<PARENT>
  for (const rec of records) {
    if (!rec.name.toUpperCase().startsWith('FK_')) continue;
    for (const child of tables) {
      const childUpper = child.name.toUpperCase();
      if (!rec.name.toUpperCase().startsWith(`FK_${childUpper}_`)) continue;
      const rest = rec.name.slice(`FK_${childUpper}_`.length).toUpperCase();
      const parent = tables.find(
        (t) => t.id !== child.id && (t.name.toUpperCase() === rest || t.name.toUpperCase().endsWith(rest))
      );
      if (!parent) continue;
      const parentPk = parent.columns.find((c) => c.isPrimaryKey);
      if (!parentPk) continue;
      const matchingCol = child.columns.find((c) => c.name === parentPk.name);
      if (matchingCol && !matchingCol.isForeignKey) {
        matchingCol.isForeignKey = true;
        matchingCol.references = { tableId: parent.id, columnId: parentPk.id, onDelete: 'RESTRICT' };
      }
    }
  }

  const mld: MldModel = {
    tables,
    lastGeneratedAt: new Date().toISOString(),
    isStale: false,
    manualOverrides: {},
  };

  const project = createEmptyProject(filename.replace(/\.[^.]+$/, ''));
  const { mcd, dictionary } = inferMcdFromMld(mld);
  project.dictionary = dictionary;
  project.mcd = mcd;
  project.mld = mld;
  return project;
}

// ---------------------------------------------------------------------------
// 5. Experimental Binary Exporters: MeriseProject -> Win'Design .MCD / .MLR
// ---------------------------------------------------------------------------

function writeWdHeader(buf: number[], modelTypeFlag: number, modelName: string) {
  // Observed header in IUT Win'Design files:
  // 6D 01 00 00 00 00 00 <modelTypeFlag: 01=MCD, 03=MLR> 00 77 D0 1C 00 <sub: 46/01> 00 <88-byte b64 sig>
  buf.push(0x6d, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, modelTypeFlag, 0x00, 0x77, 0xd0, 0x1c, 0x00);
  buf.push(modelTypeFlag === 1 ? 0x46 : 0x01, 0x00);
  for (const b of writeLatin1(WD_HEADER_SIG)) buf.push(b);
  buf.push(0x03, 0x00, 0x43, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00);
  pushCString(buf, modelName);
  buf.push(0x00, 0x00);
  pushClassTag(buf, 'CLanguageTarget', 0);
  pushCString(buf, modelTypeFlag === 3 ? 'Oracle' : '');
  pushCString(buf, 'WD_User');
  pushClassTag(buf, 'CProjectVue', 0);
  pushCString(buf, 'Modèle global');
}

function writeWdObjectBody(buf: number[], objId: number, name: string, commentTag = '') {
  pushU32(buf, objId);
  pushCString(buf, name);
  // Base CProjectObject padding matching Win'Design MFC CArchive structure
  buf.push(0x01, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00);
  pushU32(buf, 1);
  pushU32(buf, 1);
  buf.push(0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00);
  buf.push(0x03, 0x80, 0x03, 0x00, 0x00, 0x00);
  if (commentTag) {
    pushCString(buf, commentTag);
  } else {
    buf.push(0x00);
  }
  buf.push(0x00, 0x00, 0x00, 0xff, 0xff, 0xff, 0xff, 0x10, 0x7d, 0xb5, 0xc3, 0x01, 0x00);
  pushCString(buf, '00001:');
  if (commentTag) {
    pushCString(buf, commentTag);
  }
  buf.push(0x00, 0x00, 0x00, 0x00);
}

export function exportWinDesignMcd(project: MeriseProject): Uint8Array {
  const buf: number[] = [];
  const modelName = project.metadata.name.replace(/[^A-Za-z0-9_ -]/g, '').slice(0, 32) || 'MCD1';
  writeWdHeader(buf, 1, modelName);

  const dictMap = new Map(project.dictionary.map((d) => [d.id, d]));
  let nextId = 4;
  const entWdIds = new Map<string, number>();
  const assocWdIds = new Map<string, number>();

  let firstEnt = true;
  let firstProp = true;

  for (const ent of project.mcd.entities) {
    const eid = nextId++;
    entWdIds.set(ent.id, eid);
    if (firstEnt) {
      pushClassTag(buf, 'CEntite', 0);
      firstEnt = false;
    } else {
      buf.push(0x16, 0x80);
    }
    writeWdObjectBody(buf, eid, ent.name);

    for (const attr of ent.attributes) {
      const entry = dictMap.get(attr.dictionaryId);
      if (!entry) continue;
      const pid = nextId++;
      if (firstProp) {
        pushClassTag(buf, 'CPropriete', 0);
        firstProp = false;
      } else {
        buf.push(0x17, 0x80);
      }
      writeWdObjectBody(buf, pid, `${ent.name}.${entry.code}`, attr.isIdentifier ? 'Identifiant' : '');
      pushClassTag(buf, 'CDataType', 0);
      pushCString(buf, mapLogicalToWdMcdType(entry.logicalType));
      pushU32(buf, entry.length ?? 0);
    }
  }

  let firstRel = true;
  let firstPatte = true;

  for (const assoc of project.mcd.associations) {
    const rid = nextId++;
    assocWdIds.set(assoc.id, rid);
    if (firstRel) {
      pushClassTag(buf, 'CRelation', 0);
      firstRel = false;
    } else {
      buf.push(0x19, 0x80);
    }
    writeWdObjectBody(buf, rid, assoc.name);

    for (const attr of assoc.attributes) {
      const entry = dictMap.get(attr.dictionaryId);
      if (!entry) continue;
      const pid = nextId++;
      if (firstProp) {
        pushClassTag(buf, 'CPropriete', 0);
        firstProp = false;
      } else {
        buf.push(0x17, 0x80);
      }
      writeWdObjectBody(buf, pid, `${assoc.name}.${entry.code}`);
      pushClassTag(buf, 'CDataType', 0);
      pushCString(buf, mapLogicalToWdMcdType(entry.logicalType));
      pushU32(buf, entry.length ?? 0);
    }

    const links = project.mcd.links.filter((l) => l.associationId === assoc.id);
    links.forEach((lnk, idx) => {
      const eid = entWdIds.get(lnk.entityId);
      if (!eid) return;
      const patteId = nextId++;
      if (firstPatte) {
        pushClassTag(buf, 'CPatte', 0);
        firstPatte = false;
      } else {
        buf.push(0x1a, 0x80);
      }
      writeWdObjectBody(buf, patteId, `${assoc.name}_${idx + 1}`);
      // Exact observed tail layout: <relId:u32><entId:u32><0:u32><flags:2><01 min><01 max><8 zeros><isRel:u32>
      pushU32(buf, rid);
      pushU32(buf, eid);
      pushU32(buf, 0);
      buf.push(lnk.cardinalityMax === '1' ? 0x4c : 0x50, 0x01);
      pushCString(buf, lnk.cardinalityMin);
      pushCString(buf, lnk.cardinalityMax.slice(0, 1) || 'n');
      for (let z = 0; z < 8; z++) buf.push(0x00);
      pushU32(buf, lnk.isRelativeIdentifier ? 1 : 0);
    });
  }

  pushClassTag(buf, 'CWdArchives', 1);
  pushU32(buf, 0);

  const innerName = `${modelName}.mcd`;
  return zipSync({ [innerName]: new Uint8Array(buf) });
}

export function exportWinDesignMlr(project: MeriseProject): Uint8Array {
  const buf: number[] = [];
  const modelName = project.metadata.name.replace(/[^A-Za-z0-9_ -]/g, '').slice(0, 32) || 'MLR1';
  writeWdHeader(buf, 3, modelName);

  let nextId = 4;
  let firstTable = true;
  let firstAttr = true;
  let firstFk = true;

  const tableMap = new Map(project.mld.tables.map((t) => [t.id, t]));

  for (const tbl of project.mld.tables) {
    const tid = nextId++;
    if (firstTable) {
      pushClassTag(buf, 'CTable', 0);
      firstTable = false;
    } else {
      buf.push(0x16, 0x80);
    }
    writeWdObjectBody(buf, tid, tbl.name);

    for (const col of tbl.columns) {
      const cid = nextId++;
      if (firstAttr) {
        pushClassTag(buf, 'CAttribut', 0);
        firstAttr = false;
      } else {
        buf.push(0x18, 0x80);
      }
      writeWdObjectBody(buf, cid, `${tbl.name}.${col.name}`, col.isPrimaryKey ? 'PK' : '');
      pushClassTag(buf, 'CDataType', 0);
      pushCString(buf, mapLogicalToWdOracleType(col.logicalType));
      pushU32(buf, col.length ?? 0);
    }
  }

  for (const tbl of project.mld.tables) {
    for (const col of tbl.columns) {
      if (!col.isForeignKey || !col.references) continue;
      const parent = tableMap.get(col.references.tableId);
      if (!parent) continue;
      const fkId = nextId++;
      if (firstFk) {
        pushClassTag(buf, 'CPatteCle', 0);
        firstFk = false;
      } else {
        buf.push(0x1b, 0x80);
      }
      writeWdObjectBody(buf, fkId, `FK_${tbl.name.toUpperCase()}_${parent.name.toUpperCase()}`);
    }
  }

  pushClassTag(buf, 'CWdArchives', 1);
  pushU32(buf, 0);

  const innerName = `${modelName}.mlr`;
  return zipSync({ [innerName]: new Uint8Array(buf) });
}

export function exportWinDesignBundleZip(project: MeriseProject): Uint8Array {
  const base =
    project.metadata.name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 24) || 'Projet';

  const mcdFile = `${base}.mcd`;
  const mlrFile = `${base}.mlr`;
  const wsContent = exportWinDesignWorkspace(base, [
    { filename: mcdFile, label: `${base}_MCD`, type: 103 },
    { filename: mlrFile, label: `${base}_MLR`, type: 103 },
  ]);

  return zipSync({
    [`${base}.ws`]: new Uint8Array(writeLatin1(wsContent)),
    [mcdFile]: exportWinDesignMcd(project),
    [mlrFile]: exportWinDesignMlr(project),
  });
}
