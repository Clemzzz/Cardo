import { inflateSync, unzipSync, zipSync } from 'fflate';
import { createEmptyProject, createId } from './persistence';
import { transformMcdToMld } from './mcdToMld';
import { inferMcdFromMld } from './mldToMcd';
import { WD_CMETAFILE_DEFLATED_B64, WD_CRESTRICT_DEFLATED_B64 } from './winDesignTemplates';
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
// 5. Native MFC CArchive Binary Exporter: MeriseProject -> Win'Design .MCD
// ---------------------------------------------------------------------------

function decodeDeflatedTemplate(b64: string): Uint8Array {
  const bin = atob(b64);
  const raw = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
  return inflateSync(raw);
}

let cachedCRestrictTemplate: Uint8Array | null = null;
let cachedCMetaFileTemplate: Uint8Array | null = null;

function getCRestrictTemplate(): Uint8Array {
  if (!cachedCRestrictTemplate) {
    cachedCRestrictTemplate = decodeDeflatedTemplate(WD_CRESTRICT_DEFLATED_B64);
  }
  return cachedCRestrictTemplate;
}

function getCMetaFileTemplate(): Uint8Array {
  if (!cachedCMetaFileTemplate) {
    cachedCMetaFileTemplate = decodeDeflatedTemplate(WD_CMETAFILE_DEFLATED_B64);
  }
  return cachedCMetaFileTemplate;
}

/**
 * Tracks MFC CArchive PIDs for a single sub-archive scope.
 * Each new CRuntimeClass tag (FF FF) assigns a 1-based PID, and each written
 * object instance also increments nextPid. Subsequent instances of the same
 * class emit (0x8000 | classPid) as u16 LE.
 */
class MfcPidTracker {
  private nextPid = 1;
  private classPids = new Map<string, number>();

  seedClass(className: string, classPid: number) {
    this.classPids.set(className, classPid);
  }

  setNextPid(pid: number) {
    this.nextPid = pid;
  }

  writeObjectHeader(buf: number[], className: string, schema = 0) {
    const existing = this.classPids.get(className);
    if (existing !== undefined) {
      pushU16(buf, 0x8000 | existing);
    } else {
      pushClassTag(buf, className, schema);
      this.classPids.set(className, this.nextPid++);
    }
    this.nextPid++;
  }
}

function pushBytes(buf: number[], bytes: ArrayLike<number>) {
  for (let i = 0; i < bytes.length; i++) buf.push(bytes[i]);
}

function pushZeros(buf: number[], count: number) {
  for (let i = 0; i < count; i++) buf.push(0x00);
}

function pushU64Timestamp(buf: number[], unixSec: number) {
  pushU32(buf, unixSec >>> 0);
  pushU32(buf, 0);
}

function mapLogicalToWdMcdCode(t: LogicalType): number {
  switch (t) {
    case 'INT':
    case 'BIGINT':
      return 0x0b;
    case 'DECIMAL':
      return 0x0b;
    case 'DATE':
    case 'DATETIME':
    case 'TIME':
      return 0x07;
    case 'BOOLEAN':
      return 0x05;
    default:
      return 0x0f; // Text / Varchar
  }
}

function writeProjectObjectEntry(
  buf: number[],
  pids: MfcPidTracker,
  objId: number,
  name: string,
  objType: number,
  unixSec: number,
  shortPropName?: string
) {
  pids.writeObjectHeader(buf, 'CProjectObject', 0);
  pushU32(buf, objId);
  pushCString(buf, name);
  pushU32(buf, objType);
  pushZeros(buf, 22);
  pushU32(buf, 1);
  pushU32(buf, 1);
  pushU32(buf, 1);
  pushZeros(buf, 41);
  pushU64Timestamp(buf, unixSec);
  pushU32(buf, 0);
  buf.push(0x01, 0x00, 0x01, 0x00);
  pushZeros(buf, 6);

  const tsStr = String(unixSec);

  if (objType === 0x00010004) {
    // Property CProjectObject (13 metadata pairs + 0 CCarEtendueVal)
    pushU16(buf, 13);
    pushU16(buf, 0x1f); pushCString(buf, '1');
    pushU16(buf, 0x60); pushCString(buf, '0');
    pushU16(buf, 0x0b); pushCString(buf, tsStr);
    pushU16(buf, 0x6e); pushCString(buf, '0');
    pushU16(buf, 0x05); pushCString(buf, '');
    pushU16(buf, 0x70); pushCString(buf, '0');
    pushU16(buf, 0x0a); pushCString(buf, 'WD_User');
    pushU16(buf, 0x7b); pushCString(buf, 'WD_User');
    pushU16(buf, 0x20); pushCString(buf, '1');
    pushU16(buf, 0x0c); pushCString(buf, tsStr);
    pushU16(buf, 0x6f); pushCString(buf, '0');
    pushU16(buf, 0x06); pushCString(buf, shortPropName ?? name);
    pushU16(buf, 0x25); pushCString(buf, '1');
    pushU16(buf, 0); // 0 CCarEtendueVal
  } else if (objType === 3) {
    // Patte CProjectObject (3 metadata pairs + 0 CCarEtendueVal)
    pushU16(buf, 3);
    pushU16(buf, 0x0b); pushCString(buf, tsStr);
    pushU16(buf, 0x0a); pushCString(buf, 'WD_User');
    pushU16(buf, 0x0c); pushCString(buf, tsStr);
    pushU16(buf, 0); // 0 CCarEtendueVal
  } else if (objType === 2) {
    // Relation CProjectObject (4 metadata pairs + 0 CCarEtendueVal)
    pushU16(buf, 4);
    pushU16(buf, 0x0b); pushCString(buf, tsStr);
    pushU16(buf, 0x0a); pushCString(buf, 'WD_User');
    pushU16(buf, 0x7b); pushCString(buf, 'WD_User');
    pushU16(buf, 0x0c); pushCString(buf, tsStr);
    pushU16(buf, 0); // 0 CCarEtendueVal
  } else {
    // Entity CProjectObject (4 metadata pairs + 0 CCarEtendueVal)
    pushU16(buf, 4);
    pushU16(buf, 0x0b); pushCString(buf, tsStr);
    pushU16(buf, 0x0a); pushCString(buf, 'WD_User');
    pushU16(buf, 0x7b); pushCString(buf, 'WD_User');
    pushU16(buf, 0x0c); pushCString(buf, tsStr);
    pushU16(buf, 0); // 0 CCarEtendueVal
  }
}

function writeViewerCommonOptions(
  buf: number[],
  pids: MfcPidTracker,
  kindCode: number,
  w: number,
  h: number,
  commentTag: string,
  hasTwoStyles: boolean
) {
  // COptionsGraphique (already registered as PID 3 inside CMetaFile)
  pids.writeObjectHeader(buf, 'COptionsGraphique', 0);
  pushU16(buf, 3);
  pushU16(buf, kindCode);
  if (commentTag) {
    pushCString(buf, commentTag);
  } else {
    buf.push(0x00);
  }
  pushZeros(buf, 4);
  buf.push(0xff, 0xff, 0xff, 0xff, 0x02, 0x7f, 0xb5, 0xc3);

  if (hasTwoStyles) {
    pushU16(buf, 2); // 2 CItemStyleGraphique
    pushU16(buf, 0x41);
    pids.writeObjectHeader(buf, 'CItemStyleGraphique', 0);
    pushU16(buf, 0x41);
    pushZeros(buf, 3);
    pushU32(buf, w);
    pushU16(buf, 0x42);
    pids.writeObjectHeader(buf, 'CItemStyleGraphique', 0);
    pushU16(buf, 0x42);
    pushZeros(buf, 3);
    pushU32(buf, h);
  } else {
    pushU16(buf, 1); // 1 CItemStyleGraphique (for Patte)
    pushU16(buf, 0x41);
    pids.writeObjectHeader(buf, 'CItemStyleGraphique', 0);
    pushU16(buf, 0x41);
    pushZeros(buf, 3);
    pushU32(buf, Math.max(w, 0x81));
  }
}

function writeViewerOverlayAndOuter(
  buf: number[],
  pids: MfcPidTracker,
  cx: number,
  cy: number,
  w: number,
  h: number,
  isProperty: boolean
) {
  pids.writeObjectHeader(buf, 'CViewerOverlayImgManager', 0);
  pushU32(buf, 2);
  pushU32(buf, 2);
  pushZeros(buf, 26);

  pids.writeObjectHeader(buf, 'CViewerOuterZoneManager', 0);
  if (isProperty) {
    pushZeros(buf, 92);
  } else {
    const hw = Math.max(10, Math.floor(w / 2));
    const hh = Math.max(10, Math.floor(h / 2));
    // 4 anchor zones (top, right, bottom, left) as 4 pairs of (x, y) u32
    pushU32(buf, cx); pushU32(buf, Math.max(0, cy - hh));
    pushU32(buf, cx); pushU32(buf, Math.max(0, cy - hh));
    pushU32(buf, cx + hw); pushU32(buf, cy);
    pushU32(buf, cx + hw); pushU32(buf, cy);
    pushU32(buf, cx); pushU32(buf, cy + hh);
    pushU32(buf, cx); pushU32(buf, cy + hh);
    pushU32(buf, Math.max(0, cx - hw)); pushU32(buf, cy);
    pushU32(buf, Math.max(0, cx - hw)); pushU32(buf, cy);
    pushZeros(buf, 24);
  }
}

function writeDomainObjectBase(
  buf: number[],
  pids: MfcPidTracker,
  objId: number,
  name: string,
  objType: number,
  commentTag = '',
  trailingZeros = 22
) {
  pushU32(buf, objId);
  pushCString(buf, name);
  pushU32(buf, objType);
  pushZeros(buf, 6);
  pushU32(buf, 1);
  pushU32(buf, objId);
  pushZeros(buf, 2);
  pushU32(buf, 1);
  pushZeros(buf, 6);
  pids.writeObjectHeader(buf, 'COptionsGraphique', 0);
  pushU16(buf, 3);
  pushU16(buf, 0);
  if (commentTag) {
    pushCString(buf, commentTag);
  } else {
    buf.push(0x00);
  }
  pushZeros(buf, 4);
  buf.push(0xff, 0xff, 0xff, 0xff, 0x10, 0x7f, 0xb5, 0xc3);
  pushU16(buf, 1);
  pushCString(buf, '00001:');
  if (commentTag) {
    pushCString(buf, commentTag);
  } else {
    buf.push(0x00);
  }
  pushZeros(buf, 28);
  pushU32(buf, 1);
  pushU32(buf, 1);
  pushZeros(buf, 12);
  pushU32(buf, 1);
  pushZeros(buf, trailingZeros);
}

export function exportWinDesignMcd(project: MeriseProject): Uint8Array {
  const buf: number[] = [];
  const modelName =
    project.metadata.name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 24) || 'MCD1';
  const fileName = `${modelName}.mcd`;
  const unixSec = Math.floor(Date.now() / 1000);
  const rootGuid = '{84371C63-FCDE-4A3C-A932-585D98F8D25B}';

  const dictMap = new Map(project.dictionary.map((d) => [d.id, d]));

  // Pre-assign stable Win'Design numeric IDs (1 = root diagram/CMetaFile, 2+ = objects)
  let nextId = 2;

  interface WdProp {
    id: number;
    parentId: number;
    fullName: string;
    shortName: string;
    isIdentifier: boolean;
    typeCode: number;
    length: number;
    x: number;
    y: number;
    w: number;
    h: number;
  }

  interface WdEnt {
    id: number;
    srcId: string;
    name: string;
    x: number;
    y: number;
    w: number;
    h: number;
    props: WdProp[];
    patteIds: number[];
  }

  interface WdPatte {
    id: number;
    name: string;
    relId: number;
    entId: number;
    min: string;
    max: string;
    isRelative: boolean;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
  }

  interface WdRel {
    id: number;
    srcId: string;
    name: string;
    x: number;
    y: number;
    w: number;
    h: number;
    props: WdProp[];
    pattes: WdPatte[];
  }

  const wdEnts: WdEnt[] = [];
  const entBySrcId = new Map<string, WdEnt>();

  const toWdCoord = (v: number, fallback: number) => {
    const n = Number.isFinite(v) ? Math.round(v) : fallback;
    return Math.max(40, Math.min(4000, n + 100));
  };

  project.mcd.entities.forEach((ent, idx) => {
    const eid = nextId++;
    const x = toWdCoord(ent.position?.x, 120 + (idx % 4) * 220);
    const y = toWdCoord(ent.position?.y, 120 + Math.floor(idx / 4) * 180);
    const props: WdProp[] = [];
    for (const attr of ent.attributes) {
      const entry = dictMap.get(attr.dictionaryId);
      if (!entry) continue;
      const pid = nextId++;
      props.push({
        id: pid,
        parentId: eid,
        fullName: `${ent.name}.${entry.code}`,
        shortName: entry.code,
        isIdentifier: Boolean(attr.isIdentifier),
        typeCode: mapLogicalToWdMcdCode(entry.logicalType),
        length: entry.length ?? (entry.logicalType === 'VARCHAR' ? 50 : 32),
        x: x + 6,
        y: y + 22 + props.length * 16,
        w: 90,
        h: 16,
      });
    }
    const w = Math.max(84, Math.min(260, ent.name.length * 9 + 30));
    const h = Math.max(40, 26 + props.length * 16);
    const wdEnt: WdEnt = { id: eid, srcId: ent.id, name: ent.name, x, y, w, h, props, patteIds: [] };
    wdEnts.push(wdEnt);
    entBySrcId.set(ent.id, wdEnt);
  });

  const wdRels: WdRel[] = [];
  let patteCounter = 1;
  project.mcd.associations.forEach((assoc, idx) => {
    const rid = nextId++;
    const x = toWdCoord(assoc.position?.x, 220 + (idx % 4) * 220);
    const y = toWdCoord(assoc.position?.y, 200 + Math.floor(idx / 4) * 180);
    const props: WdProp[] = [];
    for (const attr of assoc.attributes) {
      const entry = dictMap.get(attr.dictionaryId);
      if (!entry) continue;
      const pid = nextId++;
      props.push({
        id: pid,
        parentId: rid,
        fullName: `${assoc.name}.${entry.code}`,
        shortName: entry.code,
        isIdentifier: false,
        typeCode: mapLogicalToWdMcdCode(entry.logicalType),
        length: entry.length ?? (entry.logicalType === 'VARCHAR' ? 50 : 32),
        x: x + 6,
        y: y + 22 + props.length * 16,
        w: 80,
        h: 16,
      });
    }
    const w = Math.max(80, Math.min(240, assoc.name.length * 9 + 28));
    const h = Math.max(40, 26 + props.length * 16);
    const pattes: WdPatte[] = [];
    const links = project.mcd.links.filter((l) => l.associationId === assoc.id);
    for (const lnk of links) {
      const targetEnt = entBySrcId.get(lnk.entityId);
      if (!targetEnt) continue;
      const patId = nextId++;
      targetEnt.patteIds.push(patId);
      pattes.push({
        id: patId,
        name: `Pat_${patteCounter++}`,
        relId: rid,
        entId: targetEnt.id,
        min: lnk.cardinalityMin || '0',
        max: (lnk.cardinalityMax || 'n').slice(0, 1),
        isRelative: Boolean(lnk.isRelativeIdentifier),
        x1: Math.min(x + Math.floor(w / 2), targetEnt.x + Math.floor(targetEnt.w / 2)),
        y1: Math.min(y + Math.floor(h / 2), targetEnt.y + Math.floor(targetEnt.h / 2)),
        x2: Math.max(x + Math.floor(w / 2), targetEnt.x + Math.floor(targetEnt.w / 2)),
        y2: Math.max(y + Math.floor(h / 2), targetEnt.y + Math.floor(targetEnt.h / 2)),
      });
    }
    wdRels.push({ id: rid, srcId: assoc.id, name: assoc.name, x, y, w, h, props, pattes });
  });

  const maxObjId = nextId - 1;
  const allNonRootIds: number[] = [];
  for (const e of wdEnts) {
    allNonRootIds.push(e.id);
    for (const p of e.props) allNonRootIds.push(p.id);
  }
  for (const r of wdRels) {
    allNonRootIds.push(r.id);
    for (const pt of r.pattes) allNonRootIds.push(pt.id);
    for (const p of r.props) allNonRootIds.push(p.id);
  }

  // =========================================================================
  // BLOCK 1: Exact Win'Design File Header + CLanguageTarget
  // =========================================================================
  buf.push(0x6d, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x00);
  // Model serial matching CRestrictDroit template (+136..+138 = 6c a1 1b)
  buf.push(0x6c, 0xa1, 0x1b, 0x00, 0x01, 0x00);
  pushBytes(buf, writeLatin1(WD_HEADER_SIG));
  buf.push(0x01, 0x00);
  pushU32(buf, maxObjId);
  buf.push(0x00, 0x00, 0x00);
  pushCString(buf, modelName);
  buf.push(0x00, 0x00);
  pushU64Timestamp(buf, unixSec);
  pushU64Timestamp(buf, unixSec);
  pushCString(buf, '1');
  pushCString(buf, 'WD_User');
  pushZeros(buf, 4);
  pushU32(buf, 1);
  pushU32(buf, 0);
  pushU32(buf, 1);
  // CLanguageTarget (matches MCD1[162..252], exact 90 bytes)
  pushClassTag(buf, 'CLanguageTarget', 0);
  buf.push(0x6d, 0x01);
  pushZeros(buf, 13);
  pushU64Timestamp(buf, unixSec);
  pushZeros(buf, 18);
  buf.push(0x29, 0xab, 0x8e, 0x39, 0x59, 0x20, 0xa2, 0x48, 0x90, 0x54, 0x9f, 0x91, 0x27, 0x35, 0x77, 0x59);
  pushCString(buf, 'WD_User');
  buf.push(0x00, 0x00, 0x01, 0x00);

  // =========================================================================
  // BLOCK 2: CProjectVue #1 + CHeaderVueObject[] + CProjectObject[]
  // =========================================================================
  pushClassTag(buf, 'CProjectVue', 0);
  buf.push(0x01, 0x00);
  pushCString(buf, fileName);
  pushCString(buf, 'Modèle Conceptuel de Données');
  buf.push(0x00, 0x00, 0x00);
  pushU64Timestamp(buf, unixSec);
  pushU64Timestamp(buf, unixSec);
  pushCString(buf, '1');
  pushCString(buf, 'WD_User');
  pushZeros(buf, 10);
  pushU32(buf, 1);
  pushU32(buf, allNonRootIds.length);

  // CHeaderVueObject list (own fresh MFC PID scope)
  const headerPids = new MfcPidTracker();
  for (const id of allNonRootIds) {
    headerPids.writeObjectHeader(buf, 'CHeaderVueObject', 0);
    pushU32(buf, id);
    pushU16(buf, 0);
  }
  pushZeros(buf, 8);
  pushCString(buf, 'WD_User');
  pushU32(buf, 1);
  buf.push(0x00, 0x00, 0x01, 0x00);
  pushCString(buf, 'WD_User');
  pushZeros(buf, 3);
  pushCString(buf, modelName);
  pushCString(buf, modelName);
  pushZeros(buf, 6);
  pushU32(buf, 1);
  pushZeros(buf, 6);
  pushU32(buf, 1);
  pushZeros(buf, 4);

  // CProjectObject list (count = 1 root + allNonRootIds.length)
  const projObjPids = new MfcPidTracker();
  pushU16(buf, 1 + allNonRootIds.length);

  // Root CProjectObject (id = 1, matches MCD1[430..777])
  projObjPids.writeObjectHeader(buf, 'CProjectObject', 0);
  pushU32(buf, 1);
  pushCString(buf, rootGuid);
  buf.push(0x34, 0x00, 0x00, 0x00);
  pushZeros(buf, 21);
  pushU32(buf, 1);
  pushU32(buf, 1);
  pushU32(buf, 1);
  pushZeros(buf, 42);
  pushU64Timestamp(buf, unixSec);
  pushZeros(buf, 12);
  // 10 root metadata pairs
  const tsStr = String(unixSec);
  pushU16(buf, 10);
  pushU16(buf, 0x0b); pushCString(buf, tsStr);
  pushU16(buf, 0x08); pushCString(buf, '');
  pushU16(buf, 0x19); pushCString(buf, '1');
  pushU16(buf, 0x05); pushCString(buf, '');
  pushU16(buf, 0x0a); pushCString(buf, 'WD_User');
  pushU16(buf, 0x07); pushCString(buf, '');
  pushU16(buf, 0x7b); pushCString(buf, 'WD_User');
  pushU16(buf, 0x0c); pushCString(buf, tsStr);
  pushU16(buf, 0x06); pushCString(buf, '');
  pushU16(buf, 0x03); pushCString(buf, '');
  // 1 root CCarEtendueVal (Tag Meteo)
  pushU16(buf, 1);
  pushCString(buf, '2:{6B6FF03B-3C26-43AC-A9C8-7461D6E83FAF}');
  projObjPids.writeObjectHeader(buf, 'CCarEtendueVal', 0);
  buf.push(
    0x3b, 0xf0, 0x6f, 0x6b, 0x26, 0x3c, 0xac, 0x43,
    0xa9, 0xc8, 0x74, 0x61, 0xd6, 0xe8, 0x3f, 0xaf
  );
  pushCString(buf, '00052:');
  pushCString(buf, 'Tag  Meteo');
  pushCString(buf, '0');
  pushU32(buf, 1);
  pushZeros(buf, 9);
  pushU32(buf, 1);

  // All model CProjectObjects
  for (const e of wdEnts) {
    writeProjectObjectEntry(buf, projObjPids, e.id, e.name, 1, unixSec);
    for (const p of e.props) {
      writeProjectObjectEntry(buf, projObjPids, p.id, p.fullName, 0x00010004, unixSec, p.shortName);
    }
  }
  for (const r of wdRels) {
    writeProjectObjectEntry(buf, projObjPids, r.id, r.name, 2, unixSec);
    for (const pt of r.pattes) {
      writeProjectObjectEntry(buf, projObjPids, pt.id, pt.name, 3, unixSec);
    }
    for (const p of r.props) {
      writeProjectObjectEntry(buf, projObjPids, p.id, p.fullName, 0x00010004, unixSec, p.shortName);
    }
  }

  // =========================================================================
  // BLOCK 3: CProjectVue #2 + static CRestrictDroit template
  // =========================================================================
  pushU16(buf, 1);
  pushClassTag(buf, 'CProjectVue', 0);
  buf.push(0x01, 0x00);
  pushCString(buf, fileName);
  pushZeros(buf, 4);
  pushU64Timestamp(buf, unixSec);
  pushU64Timestamp(buf, unixSec);
  pushCString(buf, '1');
  pushCString(buf, 'WD_User');
  pushZeros(buf, 10);
  pushU32(buf, 1);
  pushZeros(buf, 12);
  pushCString(buf, 'WD_User');
  pushZeros(buf, 10);
  buf.push(0x02, 0x00, 0x27, 0x00);
  pushBytes(buf, getCRestrictTemplate());

  // =========================================================================
  // BLOCK 4: CVuePartielle + CParcoursDiagram + CMetaFile + CViewer*
  // =========================================================================
  const layer0Ids: number[] = [1]; // 1 = CMetaFile
  const layer1Ids: number[] = [];
  for (const e of wdEnts) {
    layer0Ids.push(e.id);
    for (const p of e.props) layer1Ids.push(p.id);
  }
  for (const r of wdRels) {
    layer0Ids.push(r.id);
    for (const pt of r.pattes) layer0Ids.push(pt.id);
    for (const p of r.props) layer1Ids.push(p.id);
  }
  const allViewerIds = [...layer0Ids, ...layer1Ids].sort((a, b) => a - b);

  pushClassTag(buf, 'CVuePartielle', 0);
  pushU32(buf, 1);
  pushCString(buf, fileName);
  pushCString(buf, 'Modèle Conceptuel de Données');
  pushZeros(buf, 6);
  pushU16(buf, 2);
  pushCString(buf, '00001:');
  buf.push(0x00);
  pushU64Timestamp(buf, unixSec);
  pushU32(buf, 0);
  pushU32(buf, 0x64); // zoom 100%
  pushZeros(buf, 16);
  buf.push(0xff, 0xff, 0xff, 0xff);
  pushU32(buf, 50);
  pushU32(buf, 50);
  pushZeros(buf, 3);

  // Layer 0 (shapes), Layer 1 (properties), Layer 2 (empty), Layer 3 (empty), Total sorted list
  pushU32(buf, layer0Ids.length);
  for (const id of layer0Ids) pushU32(buf, id);
  pushU32(buf, layer1Ids.length);
  for (const id of layer1Ids) pushU32(buf, id);
  pushU32(buf, 0);
  pushU32(buf, 0);
  pushU32(buf, allViewerIds.length);
  for (const id of allViewerIds) pushU32(buf, id);

  // CParcoursDiagram
  pushClassTag(buf, 'CParcoursDiagram', 0);
  pushU32(buf, 0);
  pushU32(buf, maxObjId);
  pushU32(buf, allViewerIds.length);

  // Always emit CMetaFile (viewerId = 1) FIRST so its static template & PIDs match MCD1/MCD2/MCD3-1
  pushBytes(buf, getCMetaFileTemplate());
  const viewerPids = new MfcPidTracker();
  viewerPids.seedClass('CMetaFile', 1);
  viewerPids.seedClass('COptionsGraphique', 3);
  viewerPids.setNextPid(5);

  // CViewerEntite + its CViewerPropriete
  for (const e of wdEnts) {
    pushU32(buf, e.id);
    viewerPids.writeObjectHeader(buf, 'CViewerEntite', 0);
    pushU32(buf, e.id);
    pushU16(buf, 0);
    pushU16(buf, e.x);
    pushU16(buf, e.y);
    pushU16(buf, e.x + e.w);
    pushU16(buf, e.y + e.h);
    pushU32(buf, 1);
    pushU32(buf, 0);
    pushU32(buf, 1);
    writeViewerCommonOptions(buf, viewerPids, 1, e.w, e.h, '', true);
    pushZeros(buf, 28);
    pushU32(buf, 1);
    pushU32(buf, 1);
    pushZeros(buf, 10);
    pushU32(buf, 1);
    pushZeros(buf, 8);
    pushU16(buf, 0x0e);
    pushU32(buf, e.id);
    pushZeros(buf, 12);
    const innerW = Math.max(16, e.w - 6);
    pushU32(buf, innerW); pushU32(buf, 0x0e);
    pushU32(buf, innerW); pushU32(buf, 0x0e);
    pushU32(buf, innerW); pushU32(buf, 0);
    pushU32(buf, innerW); pushU32(buf, 0);
    pushU32(buf, innerW); pushU32(buf, 0);
    pushU32(buf, innerW); pushU32(buf, 0);
    pushU32(buf, innerW); pushU32(buf, 0);
    pushU32(buf, innerW); pushU32(buf, 0);
    pushZeros(buf, 25);
    buf.push(0x01, 0x01, 0x5e, 0x0a, 0x00, 0x00);
    pushU16(buf, e.w);
    pushU16(buf, e.h);
    pushU32(buf, 1);
    pushU16(buf, 0);
    writeViewerOverlayAndOuter(buf, viewerPids, e.x + Math.floor(e.w / 2), e.y + Math.floor(e.h / 2), e.w, e.h, false);
    buf.push(0x13, 0x00);
    if (e.props.length > 0) {
      pushU32(buf, 1);
      pushU32(buf, e.x + e.w);
      pushU32(buf, e.x + e.w);
      pushU32(buf, e.x + e.w);
      pushU32(buf, 0);
    } else {
      pushZeros(buf, 20);
    }
    pushU32(buf, e.props.length);
    for (const p of e.props) pushU32(buf, p.id);
    pushU32(buf, e.patteIds.length);
    for (const pid of e.patteIds) pushU32(buf, pid);
    pushZeros(buf, 12);

    // Emit each CViewerPropriete for this entity
    for (const p of e.props) {
      pushU32(buf, p.id);
      viewerPids.writeObjectHeader(buf, 'CViewerPropriete', 0);
      pushU32(buf, p.id);
      pushU16(buf, 0);
      pushU16(buf, p.x);
      pushU16(buf, p.y);
      pushU16(buf, p.x + p.w);
      pushU16(buf, p.y + p.h);
      pushU32(buf, 1);
      pushU32(buf, 0);
      pushU16(buf, 1);
      pushU16(buf, 1);
      writeViewerCommonOptions(buf, viewerPids, 4, p.w, p.h, p.isIdentifier ? 'Identifiant' : '', true);
      pushZeros(buf, 28);
      pushU32(buf, 1);
      pushU32(buf, 1);
      pushZeros(buf, 10);
      pushU32(buf, 1);
      pushZeros(buf, 12);
      pushU32(buf, p.id);
      pushZeros(buf, 99);
      buf.push(0x01, 0x01, 0x5a, 0x1a, 0x00, 0x00);
      pushZeros(buf, 4);
      pushU32(buf, 1);
      pushU16(buf, 0);
      writeViewerOverlayAndOuter(buf, viewerPids, 0, 0, 0, 0, true);
      pushU32(buf, e.id);
    }
  }

  // CViewerRelation + its CViewerPropriete + CViewerPatte
  for (const r of wdRels) {
    pushU32(buf, r.id);
    viewerPids.writeObjectHeader(buf, 'CViewerRelation', 0);
    pushU32(buf, r.id);
    pushU16(buf, 0);
    pushU16(buf, r.x);
    pushU16(buf, r.y);
    pushU16(buf, r.x + r.w);
    pushU16(buf, r.y + r.h);
    pushU32(buf, 1);
    pushU32(buf, 0);
    pushU32(buf, 1);
    writeViewerCommonOptions(buf, viewerPids, 2, r.w, r.h, '', true);
    pushZeros(buf, 28);
    pushU32(buf, 1);
    pushU32(buf, 1);
    pushZeros(buf, 10);
    pushU32(buf, 1);
    pushZeros(buf, 8);
    pushU16(buf, 0x0e);
    pushU32(buf, r.id);
    pushZeros(buf, 12);
    const innerW = Math.max(16, r.w - 11);
    pushU32(buf, innerW); pushU32(buf, 0x0e);
    pushU32(buf, innerW); pushU32(buf, 0x0e);
    pushU32(buf, innerW); pushU32(buf, 0);
    pushU32(buf, innerW); pushU32(buf, 0);
    pushU32(buf, innerW); pushU32(buf, 0);
    pushU32(buf, innerW); pushU32(buf, 0);
    pushU32(buf, innerW); pushU32(buf, 0);
    pushU32(buf, innerW); pushU32(buf, 0);
    pushZeros(buf, 25);
    buf.push(0x01, 0x01, 0x56, 0x5a, 0x00, 0x00);
    pushU16(buf, r.w);
    pushU16(buf, r.h);
    pushU32(buf, 1);
    pushU16(buf, 0);
    writeViewerOverlayAndOuter(buf, viewerPids, r.x + Math.floor(r.w / 2), r.y + Math.floor(r.h / 2), r.w, r.h, false);
    buf.push(0x13, 0x00, 0x00, 0x00, 0x00, 0x00);
    pushU32(buf, r.x + r.w);
    pushU32(buf, r.x + r.w);
    pushU32(buf, r.x + r.w);
    pushU32(buf, 0);
    pushU32(buf, r.props.length);
    for (const p of r.props) pushU32(buf, p.id);
    pushU32(buf, r.pattes.length);
    for (const pt of r.pattes) pushU32(buf, pt.id);
    pushZeros(buf, 12);
    pushU16(buf, 0x1e);
    pushU16(buf, 0x1e);

    for (const p of r.props) {
      pushU32(buf, p.id);
      viewerPids.writeObjectHeader(buf, 'CViewerPropriete', 0);
      pushU32(buf, p.id);
      pushU16(buf, 0);
      pushU16(buf, p.x);
      pushU16(buf, p.y);
      pushU16(buf, p.x + p.w);
      pushU16(buf, p.y + p.h);
      pushU32(buf, 1);
      pushU32(buf, 0);
      pushU16(buf, 1);
      pushU16(buf, 1);
      writeViewerCommonOptions(buf, viewerPids, 4, p.w, p.h, '', true);
      pushZeros(buf, 28);
      pushU32(buf, 1);
      pushU32(buf, 1);
      pushZeros(buf, 10);
      pushU32(buf, 1);
      pushZeros(buf, 12);
      pushU32(buf, p.id);
      pushZeros(buf, 99);
      buf.push(0x01, 0x01, 0x5a, 0x1a, 0x00, 0x00);
      pushZeros(buf, 4);
      pushU32(buf, 1);
      pushU16(buf, 0);
      writeViewerOverlayAndOuter(buf, viewerPids, 0, 0, 0, 0, true);
      pushU32(buf, r.id);
    }

    for (const pt of r.pattes) {
      pushU32(buf, pt.id);
      viewerPids.writeObjectHeader(buf, 'CViewerPatte', 0);
      pushU32(buf, pt.id);
      pushU16(buf, 0);
      pushU16(buf, pt.x1);
      pushU16(buf, pt.y1);
      pushU16(buf, pt.x2);
      pushU16(buf, pt.y2);
      pushU32(buf, 1);
      pushU32(buf, 0);
      pushU32(buf, 1);
      writeViewerCommonOptions(buf, viewerPids, 3, Math.abs(pt.x2 - pt.x1), Math.abs(pt.y2 - pt.y1), '', false);
      pushZeros(buf, 28);
      pushU32(buf, 1);
      pushU32(buf, 1);
      pushZeros(buf, 10);
      pushU32(buf, 1);
      pushZeros(buf, 12);
      pushU32(buf, pt.id);
      pushZeros(buf, 96);
      buf.push(0x01, 0x01, 0x50, 0x6a, 0x00, 0x00);
      pushU32(buf, pt.relId);
      pushU32(buf, pt.entId);
      pushZeros(buf, 8);
      pushU16(buf, 50);
      pushU16(buf, 50);
      pushU16(buf, 50);
      pushU16(buf, 50);
      pushU16(buf, 1);
      pushU16(buf, 2);
      pushU16(buf, 0x0a);
      const mx = Math.floor((pt.x1 + pt.x2) / 2);
      const my = Math.floor((pt.y1 + pt.y2) / 2);
      pushU16(buf, pt.x1); pushU16(buf, pt.y1);
      pushU16(buf, pt.x2); pushU16(buf, pt.y2);
      pushU16(buf, mx); pushU16(buf, my);
      pushU16(buf, mx); pushU16(buf, my);
      pushU16(buf, mx); pushU16(buf, my);
      pushZeros(buf, 29);
      pushU16(buf, Math.max(0, mx - 20));
      pushU16(buf, Math.max(0, my - 10));
      pushU16(buf, mx + 20);
      pushU16(buf, my + 10);
      pushZeros(buf, 18);
    }
  }

  // =========================================================================
  // BLOCK 5: Domain Model (CObjDiagram + CEntite/CPropriete/CRelation/CPatte + CWdArchives)
  // =========================================================================
  const domainPids = new MfcPidTracker();
  pushU16(buf, 1 + allNonRootIds.length);

  // CObjDiagram (root, matches MCD1[19132..19401])
  domainPids.writeObjectHeader(buf, 'CObjDiagram', 0);
  pushU32(buf, 1);
  pushCString(buf, rootGuid);
  buf.push(0x34, 0x00, 0x00, 0x00);
  pushZeros(buf, 12);
  pushU32(buf, 1);
  pushZeros(buf, 6);
  domainPids.writeObjectHeader(buf, 'COptionsGraphique', 0);
  pushU16(buf, 3);
  pushZeros(buf, 7);
  buf.push(0xff, 0xff, 0xff, 0xff, 0x80, 0x7f, 0xb5, 0xc3);
  pushZeros(buf, 28);
  pushU32(buf, 1);
  pushU32(buf, 1);
  pushZeros(buf, 14);
  pushU32(buf, 1);
  pushZeros(buf, 20);
  domainPids.writeObjectHeader(buf, 'CRaccourci', 0);
  pushCString(buf, '???');
  pushCString(buf, '???');
  pushU64Timestamp(buf, unixSec);
  pushCString(buf, 'Diagramme1');
  pushU32(buf, 1);
  pushZeros(buf, 5);
  pushU32(buf, 3);
  buf.push(0x00);
  pushCString(buf, '1');
  pushZeros(buf, 4);

  // CEntite + CPropriete
  for (const e of wdEnts) {
    domainPids.writeObjectHeader(buf, 'CEntite', 0);
    writeDomainObjectBase(buf, domainPids, e.id, e.name, 1);
    pushU32(buf, 0x20); pushU32(buf, 0);
    pushU32(buf, 0x20); pushU32(buf, 0);
    pushU32(buf, 2);
    buf.push(0x00);
    pushU32(buf, e.props.length);
    for (const p of e.props) pushU32(buf, p.id);
    pushU32(buf, e.patteIds.length);
    for (const pid of e.patteIds) pushU32(buf, pid);
    pushZeros(buf, 12);

    for (const p of e.props) {
      domainPids.writeObjectHeader(buf, 'CPropriete', 0);
      writeDomainObjectBase(buf, domainPids, p.id, p.fullName, 4, p.isIdentifier ? 'Identifiant' : '', 23);
      buf.push(p.isIdentifier ? 0x01 : 0x00, 0x00, p.isIdentifier ? 0x01 : 0x00, 0x00);
      pushU32(buf, p.length);
      pushU32(buf, 0x016d);
      pushZeros(buf, 8);
      pushU32(buf, p.isIdentifier ? 1 : 0);
      pushZeros(buf, 36);
      domainPids.writeObjectHeader(buf, 'CDataType', 0);
      pushU32(buf, p.typeCode);
      pushZeros(buf, 6);
      pushU32(buf, 0x016d);
      pushU32(buf, p.length);
      pushZeros(buf, 25);
      pushU32(buf, e.id);
      pushZeros(buf, 5);
    }
  }

  // CRelation + CPatte + CPropriete
  for (const r of wdRels) {
    domainPids.writeObjectHeader(buf, 'CRelation', 0);
    writeDomainObjectBase(buf, domainPids, r.id, r.name, 2);
    pushU32(buf, 0x20); pushU32(buf, 0);
    pushU32(buf, 0x20); pushU32(buf, 0);
    pushU32(buf, 2);
    buf.push(0x00);
    pushU32(buf, r.props.length);
    for (const p of r.props) pushU32(buf, p.id);
    pushU32(buf, r.pattes.length);
    for (const pt of r.pattes) pushU32(buf, pt.id);
    pushZeros(buf, 12);

    for (const pt of r.pattes) {
      domainPids.writeObjectHeader(buf, 'CPatte', 0);
      writeDomainObjectBase(buf, domainPids, pt.id, pt.name, 3, '', 7);
      pushU32(buf, pt.max === 'n' || pt.max === 'N' ? 1 : 0);
      pushU32(buf, pt.relId);
      pushU32(buf, pt.entId);
      pushU32(buf, 0);
      buf.push(pt.max === '1' ? 0x4c : 0x50, 0x01);
      pushCString(buf, pt.min);
      pushCString(buf, pt.max);
      if (pt.max === '1') {
        buf.push(0x00, 0x00, 0x80, 0x3f); // 1.0f
      } else {
        pushZeros(buf, 4);
      }
      pushU32(buf, pt.isRelative ? 1 : 0);
      pushZeros(buf, 4);
    }

    for (const p of r.props) {
      domainPids.writeObjectHeader(buf, 'CPropriete', 0);
      writeDomainObjectBase(buf, domainPids, p.id, p.fullName, 4, '', 23);
      pushZeros(buf, 4);
      pushU32(buf, p.length);
      pushU32(buf, 0x016d);
      pushZeros(buf, 48);
      domainPids.writeObjectHeader(buf, 'CDataType', 0);
      pushU32(buf, p.typeCode);
      pushZeros(buf, 6);
      pushU32(buf, 0x016d);
      pushU32(buf, p.length);
      pushZeros(buf, 25);
      pushU32(buf, r.id);
      pushZeros(buf, 5);
    }
  }

  // Footer (0 CHistorizedObject + CWdArchives, matches MCD1[19401..19446])
  pushZeros(buf, 4);
  pushU32(buf, 1);
  pushZeros(buf, 16);
  pushClassTag(buf, 'CWdArchives', 1);
  buf.push(0x00, 0x00, 0x00, 0xff, 0xff, 0xff, 0xff, 0x00, 0x00, 0x00);

  return zipSync({ [fileName]: new Uint8Array(buf) });
}

function writeWdHeader(buf: number[], modelTypeFlag: number, modelName: string) {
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
