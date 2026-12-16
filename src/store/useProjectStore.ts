import { create } from 'zustand';
import { createEmptyProject, createId } from '../core/persistence';
import {
  getActiveProjectId,
  getLatestSavedProject,
  loadSavedProject,
  saveProjectToLibrary,
  setActiveProjectId,
} from '../core/projectLibrary';
import { createSampleProject } from '../core/sampleProject';
import { transformMcdToMld } from '../core/mcdToMld';
import { parseSqlToMld } from '../core/sqlToMld';
import { inferMcdFromMld } from '../core/mldToMcd';
import { importMctOperationsIntoMot } from '../core/mctToMot';
import { getTheme, setTheme, subscribeTheme } from '../ui/theme';
import { getViewportCenterPosition } from '../ui/utils/viewportCenter';
import { cancelLayoutAnimation, type AutoLayoutView } from '../ui/utils/autoLayout';
import type {
  CrudOperation,
  DataDictionaryEntry,
  LogicalType,
  MccActor,
  MccActorKind,
  MccFlow,
  McdAssociation,
  McdConstraint,
  McdConstraintType,
  McdEntity,
  McdInheritance,
  McdLink,
  McdNote,
  MctEvent,
  MctEventKind,
  MctOperation,
  MctSync,
  MeriseProject,
  MldIndex,
  MldTable,
  MotExecutionMode,
  MotPhase,
  MotTask,
  MotWorkstation,
  MpdModel,
  MpdTableOptions,
  Position,
  SqlDialect,
} from '../core/types';

export type ActiveView = 'dictionary' | 'mcd' | 'mld' | 'mpd' | 'mcc' | 'mct' | 'mot';

export type SelectedItemKind =
  | 'dictionary'
  | 'mcd-entity'
  | 'mcd-association'
  | 'mcd-link'
  | 'mcd-inheritance'
  | 'mcd-constraint'
  | 'mcd-note'
  | 'mld-table'
  | 'mcc-actor'
  | 'mcc-flow'
  | 'mct-event'
  | 'mct-sync'
  | 'mct-operation'
  | 'mot-task';

export interface SelectedItem {
  kind: SelectedItemKind;
  id: string;
}

const MAX_HISTORY = 50;
const LOCAL_SAVE_DEBOUNCE_MS = 350;
const LOCAL_SAVE_MAX_WAIT_MS = 2000;
const REMOTE_SAVE_DEBOUNCE_MS = 1500;
const REMOTE_SAVE_MAX_WAIT_MS = 5000;
const POSITION_GESTURE_WINDOW_MS = 400;
const EDIT_COALESCE_WINDOW_MS = 500;

interface HistoryEntry {
  before: MeriseProject;
  after: MeriseProject;
}

let pendingPersistProject: MeriseProject | null = null;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let firstPersistDirtyAt: number | null = null;
let persistUnloadBound = false;

function cancelPendingPersist(): void {
  if (persistTimer !== null) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  pendingPersistProject = null;
  firstPersistDirtyAt = null;
}

function flushPendingPersist(): void {
  if (persistTimer !== null) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  const toSave = pendingPersistProject;
  pendingPersistProject = null;
  firstPersistDirtyAt = null;
  if (toSave) {
    saveProjectToLibrary(toSave);
  }
}

function ensurePersistUnloadHook(): void {
  if (persistUnloadBound || typeof window === 'undefined') return;
  persistUnloadBound = true;
  window.addEventListener('pagehide', flushPendingPersist);
  window.addEventListener('beforeunload', flushPendingPersist);
}

function schedulePersist(
  project: MeriseProject,
  debounceMs = LOCAL_SAVE_DEBOUNCE_MS,
  maxWaitMs = LOCAL_SAVE_MAX_WAIT_MS
): void {
  ensurePersistUnloadHook();
  pendingPersistProject = project;
  const now = Date.now();
  if (firstPersistDirtyAt === null) {
    firstPersistDirtyAt = now;
  }

  if (now - firstPersistDirtyAt >= maxWaitMs) {
    flushPendingPersist();
    return;
  }

  if (persistTimer !== null) {
    clearTimeout(persistTimer);
  }
  const remainingMaxWait = Math.max(50, maxWaitMs - (now - firstPersistDirtyAt));
  const delay = Math.min(debounceMs, remainingMaxWait);
  persistTimer = setTimeout(() => {
    flushPendingPersist();
  }, delay);
}

function createSampleProjectCopy(): MeriseProject {
  const sample = createSampleProject();
  const now = new Date().toISOString();
  return {
    ...sample,
    metadata: {
      ...sample.metadata,
      id: createId('proj'),
      createdAt: now,
      updatedAt: now,
    },
  };
}

function loadInitialProjectState(): { project: MeriseProject; isPersisted: boolean } {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { project: createSampleProjectCopy(), isPersisted: false };
  }
  try {
    const activeId = getActiveProjectId();
    if (activeId) {
      const active = loadSavedProject(activeId);
      if (active) return { project: active, isPersisted: true };
    }
    const latest = getLatestSavedProject();
    if (latest) {
      const loaded = loadSavedProject(latest.id);
      if (loaded) {
        setActiveProjectId(loaded.metadata.id);
        return { project: loaded, isPersisted: true };
      }
    }
    return { project: createEmptyProject(), isPersisted: false };
  } catch {
    return { project: createEmptyProject(), isPersisted: false };
  }
}

function cloneDeep<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function cloneProject(p: MeriseProject): MeriseProject {
  return cloneDeep(p);
}

function applyCollectionDelta<T extends { id: string }>(current: T[], from: T[], to: T[]): T[] {
  const fromJson = JSON.stringify(from);
  const toJson = JSON.stringify(to);
  if (fromJson === toJson) {
    return cloneDeep(current);
  }
  if (JSON.stringify(current) === fromJson) {
    return cloneDeep(to);
  }

  const fromMap = new Map(from.map((item) => [item.id, item]));
  const toMap = new Map(to.map((item) => [item.id, item]));

  const removedIds = new Set<string>();
  for (const id of fromMap.keys()) {
    if (!toMap.has(id)) {
      removedIds.add(id);
    }
  }

  const modifiedMap = new Map<string, T>();
  for (const [id, toItem] of toMap.entries()) {
    const fromItem = fromMap.get(id);
    if (fromItem !== undefined && JSON.stringify(fromItem) !== JSON.stringify(toItem)) {
      modifiedMap.set(id, toItem);
    }
  }

  const result: T[] = [];
  for (const item of current) {
    if (removedIds.has(item.id)) continue;
    const modified = modifiedMap.get(item.id);
    if (modified !== undefined) {
      result.push(cloneDeep(modified));
    } else {
      result.push(cloneDeep(item));
    }
  }

  for (let toIdx = 0; toIdx < to.length; toIdx++) {
    const toItem = to[toIdx];
    if (fromMap.has(toItem.id)) continue;
    if (result.some((r) => r.id === toItem.id)) continue;

    let inserted = false;
    for (let prevIdx = toIdx - 1; prevIdx >= 0; prevIdx--) {
      const anchorIdx = result.findIndex((r) => r.id === to[prevIdx].id);
      if (anchorIdx !== -1) {
        result.splice(anchorIdx + 1, 0, cloneDeep(toItem));
        inserted = true;
        break;
      }
    }
    if (!inserted) {
      for (let nextIdx = toIdx + 1; nextIdx < to.length; nextIdx++) {
        const anchorIdx = result.findIndex((r) => r.id === to[nextIdx].id);
        if (anchorIdx !== -1) {
          result.splice(anchorIdx, 0, cloneDeep(toItem));
          inserted = true;
          break;
        }
      }
    }
    if (!inserted) {
      result.push(cloneDeep(toItem));
    }
  }

  return result;
}

function applyRecordDelta<T extends Record<string, any>>(current: T, from: T, to: T): T {
  const fromJson = JSON.stringify(from);
  const toJson = JSON.stringify(to);
  if (fromJson === toJson) {
    return cloneDeep(current);
  }
  if (JSON.stringify(current) === fromJson) {
    return cloneDeep(to);
  }

  const result: Record<string, any> = cloneDeep(current);
  for (const key of Object.keys(from)) {
    if (!(key in to)) {
      delete result[key];
    }
  }
  for (const key of Object.keys(to)) {
    if (!(key in from) || JSON.stringify(from[key]) !== JSON.stringify(to[key])) {
      result[key] = to[key] === undefined ? undefined : cloneDeep(to[key]);
    }
  }
  return result as T;
}

export function applyProjectDelta(
  current: MeriseProject,
  from: MeriseProject,
  to: MeriseProject
): MeriseProject {
  if (current === from || JSON.stringify(current) === JSON.stringify(from)) {
    return cloneProject(to);
  }

  const nextMcd: MeriseProject['mcd'] = {
    ...cloneDeep(current.mcd),
    entities: applyCollectionDelta(current.mcd.entities, from.mcd.entities, to.mcd.entities),
    associations: applyCollectionDelta(current.mcd.associations, from.mcd.associations, to.mcd.associations),
    links: applyCollectionDelta(current.mcd.links, from.mcd.links, to.mcd.links),
    inheritances: applyCollectionDelta(current.mcd.inheritances, from.mcd.inheritances, to.mcd.inheritances),
    constraints: applyCollectionDelta(current.mcd.constraints, from.mcd.constraints, to.mcd.constraints),
    notes: applyCollectionDelta(current.mcd.notes, from.mcd.notes, to.mcd.notes),
  };

  const nextMetadata = applyRecordDelta(current.metadata, from.metadata, to.metadata);
  nextMetadata.updatedAt = new Date().toISOString();

  const nextMldScalar = cloneDeep(current.mld);
  for (const key of Object.keys(to.mld) as (keyof MeriseProject['mld'])[]) {
    if (key === 'tables' || key === 'manualOverrides' || key === 'isStale') continue;
    if (JSON.stringify(from.mld[key]) !== JSON.stringify(to.mld[key])) {
      (nextMldScalar as any)[key] = cloneDeep(to.mld[key]);
    }
  }
  let nextIsStale = current.mld.isStale;
  if (from.mld.isStale !== to.mld.isStale) {
    if (!to.mld.isStale && JSON.stringify(nextMcd) !== JSON.stringify(to.mcd)) {
      nextIsStale = current.mld.isStale;
    } else {
      nextIsStale = to.mld.isStale;
    }
  }

  const nextMld: MeriseProject['mld'] = {
    ...nextMldScalar,
    isStale: nextIsStale,
    tables: applyCollectionDelta(current.mld.tables, from.mld.tables, to.mld.tables),
    manualOverrides: applyRecordDelta(
      current.mld.manualOverrides,
      from.mld.manualOverrides,
      to.mld.manualOverrides
    ),
  };

  const nextMpd: MeriseProject['mpd'] = {
    ...cloneDeep(current.mpd),
    dialect: from.mpd.dialect !== to.mpd.dialect ? to.mpd.dialect : current.mpd.dialect,
    options: applyRecordDelta(current.mpd.options, from.mpd.options, to.mpd.options),
    tableOptions: applyRecordDelta(current.mpd.tableOptions, from.mpd.tableOptions, to.mpd.tableOptions),
  };

  const nextMcc: MeriseProject['mcc'] = {
    ...cloneDeep(current.mcc),
    actors: applyCollectionDelta(current.mcc.actors, from.mcc.actors, to.mcc.actors),
    flows: applyCollectionDelta(current.mcc.flows, from.mcc.flows, to.mcc.flows),
  };

  const nextMct: MeriseProject['mct'] = {
    ...cloneDeep(current.mct),
    events: applyCollectionDelta(current.mct.events, from.mct.events, to.mct.events),
    syncs: applyCollectionDelta(current.mct.syncs, from.mct.syncs, to.mct.syncs),
    operations: applyCollectionDelta(current.mct.operations, from.mct.operations, to.mct.operations),
  };

  const nextMot: MeriseProject['mot'] = {
    ...cloneDeep(current.mot),
    workstations: applyCollectionDelta(current.mot.workstations, from.mot.workstations, to.mot.workstations),
    phases: applyCollectionDelta(current.mot.phases, from.mot.phases, to.mot.phases),
    tasks: applyCollectionDelta(current.mot.tasks, from.mot.tasks, to.mot.tasks),
  };

  return {
    ...cloneDeep(current),
    metadata: nextMetadata,
    dictionary: applyCollectionDelta(current.dictionary, from.dictionary, to.dictionary),
    mcd: nextMcd,
    mld: nextMld,
    mpd: nextMpd,
    mcc: nextMcc,
    mct: nextMct,
    mot: nextMot,
  };
}

function toCode(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase() || 'element';
}

interface ProjectStoreState {
  project: MeriseProject;
  isPersisted: boolean;
  past: MeriseProject[];
  future: MeriseProject[];
  canUndo: boolean;
  canRedo: boolean;
  activeView: ActiveView;
  selectedItem: SelectedItem | null;
  theme: 'dark' | 'light';

  setActiveView: (view: ActiveView) => void;
  setSelectedItem: (item: SelectedItem | null) => void;
  toggleTheme: () => void;
  undo: () => void;
  redo: () => void;
  deleteSelectedItem: () => void;
  duplicateSelectedItem: () => void;
  nudgeSelectedItem: (dx: number, dy: number) => void;

  // Project lifecycle
  updateMetadata: (patch: Partial<MeriseProject['metadata']>) => void;
  loadProject: (project: MeriseProject) => void;
  openSavedProject: (id: string) => boolean;
  applyRemoteProject: (project: MeriseProject, options?: { skipClone?: boolean }) => void;
  flushRemotePersistence: () => void;
  resetToSample: () => void;
  resetToEmpty: () => void;

  // Dictionary
  addDictionaryEntry: (partial?: Partial<DataDictionaryEntry>) => string;
  updateDictionaryEntry: (id: string, patch: Partial<DataDictionaryEntry>) => void;
  deleteDictionaryEntry: (id: string) => void;
  duplicateDictionaryEntry: (id: string) => string | null;

  // MCD
  addMcdEntity: (name?: string, position?: Position) => string;
  updateMcdEntity: (id: string, patch: Partial<McdEntity>) => void;
  deleteMcdEntity: (id: string) => void;
  addAttributeToMcdEntity: (entityId: string, dictionaryId: string, isIdentifier?: boolean) => void;
  quickAddAttributeToMcdEntity: (
    entityId: string,
    code: string,
    logicalType: LogicalType,
    isIdentifier?: boolean,
    details?: Partial<Pick<DataDictionaryEntry, 'label' | 'length' | 'precision' | 'nullable'>>
  ) => void;
  removeAttributeFromMcdEntity: (entityId: string, dictionaryId: string) => void;
  toggleMcdEntityIdentifier: (entityId: string, dictionaryId: string) => void;

  addMcdAssociation: (name?: string, position?: Position) => string;
  updateMcdAssociation: (id: string, patch: Partial<McdAssociation>) => void;
  deleteMcdAssociation: (id: string) => void;
  addAttributeToMcdAssociation: (assocId: string, dictionaryId: string) => void;
  quickAddAttributeToMcdAssociation: (
    assocId: string,
    code: string,
    logicalType: LogicalType,
    details?: Partial<Pick<DataDictionaryEntry, 'label' | 'length' | 'precision' | 'nullable'>>
  ) => void;
  removeAttributeFromMcdAssociation: (assocId: string, dictionaryId: string) => void;

  addMcdLink: (entityId: string, associationId: string, entityHandle?: string, associationHandle?: string) => string;
  connectMcdEntitiesWithAssociation: (
    sourceEntityId: string,
    targetEntityId: string,
    sourceHandle?: string,
    targetHandle?: string
  ) => string | null;
  updateMcdLink: (id: string, patch: Partial<McdLink>) => void;
  deleteMcdLink: (id: string) => void;

  addMcdInheritance: (parentEntityId: string, childEntityIds: string[], position?: Position) => string;
  updateMcdInheritance: (id: string, patch: Partial<McdInheritance>) => void;
  deleteMcdInheritance: (id: string) => void;

  addMcdConstraint: (type: McdConstraintType, position?: Position) => string;
  updateMcdConstraint: (id: string, patch: Partial<McdConstraint>) => void;
  deleteMcdConstraint: (id: string) => void;

  addMcdNote: (text?: string, position?: Position) => string;
  updateMcdNote: (id: string, patch: Partial<McdNote>) => void;
  deleteMcdNote: (id: string) => void;
  applyMcdPositions: (positions: Record<string, Position>) => void;

  // MLD
  syncMldFromMcd: () => void;
  addManualMldTable: (name?: string, position?: Position) => string;
  updateMldTable: (id: string, patch: Partial<MldTable>) => void;
  deleteMldTable: (id: string) => void;
  addMldIndex: (tableId: string, index: MldIndex) => void;
  deleteMldIndex: (tableId: string, indexId: string) => void;
  applyMldPositions: (positions: Record<string, Position>) => void;

  // MPD & SQL Reverse
  setMpdDialect: (dialect: SqlDialect) => void;
  updateMpdOptions: (patch: Partial<MpdModel['options']>) => void;
  updateMpdTableOptions: (tableId: string, patch: Partial<MpdTableOptions>) => void;
  importSql: (sql: string, mode: 'replace-data' | 'new-project') => { tableCount: number; warnings: string[] };

  // MCC
  addMccActor: (name?: string, kind?: MccActorKind, position?: Position) => string;
  updateMccActor: (id: string, patch: Partial<MccActor>) => void;
  deleteMccActor: (id: string) => void;
  addMccFlow: (sourceActorId: string, targetActorId: string, label?: string, sourceHandle?: string, targetHandle?: string) => string;
  updateMccFlow: (id: string, patch: Partial<MccFlow>) => void;
  deleteMccFlow: (id: string) => void;
  applyMccPositions: (positions: Record<string, Position>) => void;

  // MCT
  addMctEvent: (name?: string, kind?: MctEventKind, position?: Position) => string;
  updateMctEvent: (id: string, patch: Partial<MctEvent>) => void;
  deleteMctEvent: (id: string) => void;
  addMctSync: (operationId: string, inputEventIds?: string[], position?: Position) => string;
  updateMctSync: (id: string, patch: Partial<MctSync>) => void;
  deleteMctSync: (id: string) => void;
  addMctOperation: (name?: string, position?: Position) => string;
  updateMctOperation: (id: string, patch: Partial<MctOperation>) => void;
  deleteMctOperation: (id: string) => void;
  applyMctPositions: (positions: Record<string, Position>) => void;
  applyViewLayout: (view: AutoLayoutView, positions: Record<string, Position>) => void;
  toggleNodePinned: (kind: SelectedItemKind, id: string) => void;

  // MOT
  importMctToMot: () => void;
  addMotWorkstation: (name?: string) => string;
  updateMotWorkstation: (id: string, patch: Partial<MotWorkstation>) => void;
  deleteMotWorkstation: (id: string) => void;
  addMotPhase: (periodLabel?: string) => string;
  updateMotPhase: (id: string, patch: Partial<MotPhase>) => void;
  deleteMotPhase: (id: string) => void;
  addMotTask: (phaseId: string, workstationId: string, name?: string, mode?: MotExecutionMode) => string;
  updateMotTask: (id: string, patch: Partial<MotTask>) => void;
  deleteMotTask: (id: string) => void;
  toggleMotCrud: (taskId: string, entityId: string, op: CrudOperation) => void;
}

export const useProjectStore = create<ProjectStoreState>((set, get) => {
  let pastEntries: HistoryEntry[] = [];
  let futureEntries: HistoryEntry[] = [];
  let lastCoalesceKey: string | null = null;
  let lastCoalesceAt = 0;

  function resetHistoryTracking() {
    pastEntries = [];
    futureEntries = [];
    lastCoalesceKey = null;
    lastCoalesceAt = 0;
  }

  function commit(
    updater: (draft: MeriseProject) => void,
    options: {
      markMldStale?: boolean;
      recordHistory?: boolean;
      coalesceKey?: string;
      coalesceWindowMs?: number;
      debounceSave?: boolean;
    } = {}
  ) {
    const {
      markMldStale = false,
      recordHistory = true,
      coalesceKey,
      coalesceWindowMs = EDIT_COALESCE_WINDOW_MS,
      debounceSave = Boolean(coalesceKey) || !recordHistory,
    } = options;
    const prev = get().project;
    const next = cloneProject(prev);
    updater(next);
    next.metadata.updatedAt = new Date().toISOString();
    if (markMldStale) {
      next.mld.isStale = true;
    }

    const wasPersisted = get().isPersisted;
    if (!wasPersisted || !debounceSave) {
      cancelPendingPersist();
      saveProjectToLibrary(next);
    } else {
      schedulePersist(next, LOCAL_SAVE_DEBOUNCE_MS, LOCAL_SAVE_MAX_WAIT_MS);
    }

    if (recordHistory) {
      const now = Date.now();
      const canCoalesce =
        Boolean(coalesceKey) &&
        coalesceKey === lastCoalesceKey &&
        now - lastCoalesceAt <= coalesceWindowMs &&
        pastEntries.length > 0;

      if (canCoalesce) {
        const top = pastEntries[pastEntries.length - 1];
        top.after = prev === top.after ? next : applyProjectDelta(top.after, prev, next);
        lastCoalesceAt = now;
        futureEntries = [];
        set({ project: next, isPersisted: true, future: [], canUndo: true, canRedo: false });
      } else {
        pastEntries = [...pastEntries, { before: prev, after: next }].slice(-MAX_HISTORY);
        futureEntries = [];
        lastCoalesceKey = coalesceKey ?? null;
        lastCoalesceAt = coalesceKey ? now : 0;
        const past = [...get().past, prev].slice(-MAX_HISTORY);
        set({ project: next, isPersisted: true, past, future: [], canUndo: true, canRedo: false });
      }
    } else {
      set({ project: next, isPersisted: true });
    }
  }

  const initial = loadInitialProjectState();

  return {
    project: initial.project,
    isPersisted: initial.isPersisted,
    past: [],
    future: [],
    canUndo: false,
    canRedo: false,
    activeView: 'mcd',
    selectedItem: null,
    theme: getTheme(),

    setActiveView: (activeView) => set({ activeView }),
    setSelectedItem: (selectedItem) => set({ selectedItem }),
    toggleTheme: () =>
      set((s) => {
        const next = s.theme === 'dark' ? 'light' : 'dark';
        setTheme(next);
        return { theme: next };
      }),

    undo: () => {
      cancelLayoutAnimation();
      lastCoalesceKey = null;
      lastCoalesceAt = 0;
      const { past, project, future } = get();
      if (past.length === 0 && pastEntries.length === 0) return;

      let restored: MeriseProject;
      if (pastEntries.length > 0) {
        const entry = pastEntries[pastEntries.length - 1];
        pastEntries = pastEntries.slice(0, -1);
        futureEntries = [entry, ...futureEntries].slice(0, MAX_HISTORY);
        restored = applyProjectDelta(project, entry.after, entry.before);
      } else {
        restored = cloneProject(past[past.length - 1]);
      }

      const newPast = past.slice(0, -1);
      const newFuture = [project, ...future].slice(0, MAX_HISTORY);
      cancelPendingPersist();
      if (get().isPersisted) saveProjectToLibrary(restored);
      set({
        project: restored,
        past: newPast,
        future: newFuture,
        canUndo: pastEntries.length > 0 || newPast.length > 0,
        canRedo: true,
      });
    },

    redo: () => {
      cancelLayoutAnimation();
      lastCoalesceKey = null;
      lastCoalesceAt = 0;
      const { past, project, future } = get();
      if (future.length === 0 && futureEntries.length === 0) return;

      let reapplied: MeriseProject;
      if (futureEntries.length > 0) {
        const entry = futureEntries[0];
        futureEntries = futureEntries.slice(1);
        pastEntries = [...pastEntries, entry].slice(-MAX_HISTORY);
        reapplied = applyProjectDelta(project, entry.before, entry.after);
      } else {
        reapplied = cloneProject(future[0]);
      }

      const newFuture = future.slice(1);
      const newPast = [...past, project].slice(-MAX_HISTORY);
      cancelPendingPersist();
      if (get().isPersisted) saveProjectToLibrary(reapplied);
      set({
        project: reapplied,
        past: newPast,
        future: newFuture,
        canUndo: true,
        canRedo: futureEntries.length > 0 || newFuture.length > 0,
      });
    },

    deleteSelectedItem: () => {
      const s = get();
      const sel = s.selectedItem;
      if (!sel) return;
      switch (sel.kind) {
        case 'dictionary':
          s.deleteDictionaryEntry(sel.id);
          set({ selectedItem: null });
          break;
        case 'mcd-entity':
          s.deleteMcdEntity(sel.id);
          break;
        case 'mcd-association':
          s.deleteMcdAssociation(sel.id);
          break;
        case 'mcd-link':
          s.deleteMcdLink(sel.id);
          break;
        case 'mcd-inheritance':
          s.deleteMcdInheritance(sel.id);
          break;
        case 'mcd-constraint':
          s.deleteMcdConstraint(sel.id);
          break;
        case 'mcd-note':
          s.deleteMcdNote(sel.id);
          break;
        case 'mld-table':
          s.deleteMldTable(sel.id);
          break;
        case 'mcc-actor':
          s.deleteMccActor(sel.id);
          break;
        case 'mcc-flow':
          s.deleteMccFlow(sel.id);
          break;
        case 'mct-event':
          s.deleteMctEvent(sel.id);
          break;
        case 'mct-sync':
          s.deleteMctSync(sel.id);
          break;
        case 'mct-operation':
          s.deleteMctOperation(sel.id);
          break;
        case 'mot-task':
          s.deleteMotTask(sel.id);
          break;
      }
    },

    duplicateSelectedItem: () => {
      const s = get();
      const sel = s.selectedItem;
      if (!sel) return;

      if (sel.kind === 'mcd-entity') {
        const orig = s.project.mcd.entities.find((e) => e.id === sel.id);
        if (!orig) return;
        const id = createId('ent');
        const newName = `${orig.name}_copie`;
        commit(
          (d) => {
            d.mcd.entities.push({
              ...orig,
              id,
              name: newName,
              code: toCode(newName),
              position: { x: orig.position.x + 40, y: orig.position.y + 40 },
              attributes: orig.attributes.map((a) => ({ ...a })),
            });
          },
          { markMldStale: true }
        );
        set({ selectedItem: { kind: 'mcd-entity', id } });
      } else if (sel.kind === 'mcd-association') {
        const orig = s.project.mcd.associations.find((a) => a.id === sel.id);
        if (!orig) return;
        const id = createId('assoc');
        const newName = `${orig.name}_copie`;
        commit(
          (d) => {
            d.mcd.associations.push({
              ...orig,
              id,
              name: newName,
              code: toCode(newName),
              position: { x: orig.position.x + 40, y: orig.position.y + 40 },
              attributes: orig.attributes.map((a) => ({ ...a })),
            });
          },
          { markMldStale: true }
        );
        set({ selectedItem: { kind: 'mcd-association', id } });
      } else if (sel.kind === 'mcd-note') {
        const orig = s.project.mcd.notes.find((n) => n.id === sel.id);
        if (!orig) return;
        s.addMcdNote(orig.text, { x: orig.position.x + 40, y: orig.position.y + 40 });
      } else if (sel.kind === 'mcc-actor') {
        const orig = s.project.mcc.actors.find((a) => a.id === sel.id);
        if (!orig) return;
        s.addMccActor(`${orig.name} (copie)`, orig.kind, { x: orig.position.x + 40, y: orig.position.y + 40 });
      } else if (sel.kind === 'mct-event') {
        const orig = s.project.mct.events.find((e) => e.id === sel.id);
        if (!orig) return;
        s.addMctEvent(`${orig.name} (copie)`, orig.kind, { x: orig.position.x + 40, y: orig.position.y + 40 });
      } else if (sel.kind === 'mct-operation') {
        const orig = s.project.mct.operations.find((o) => o.id === sel.id);
        if (!orig) return;
        const id = createId('op');
        commit((d) => {
          d.mct.operations.push({
            ...orig,
            id,
            name: `${orig.name} (copie)`,
            actions: [...orig.actions],
            emissionRules: orig.emissionRules.map((r) => ({ ...r, id: createId('rule'), resultEventIds: [] })),
            position: { x: orig.position.x + 40, y: orig.position.y + 40 },
          });
        });
        set({ selectedItem: { kind: 'mct-operation', id } });
      } else if (sel.kind === 'mot-task') {
        const orig = s.project.mot.tasks.find((t) => t.id === sel.id);
        if (!orig) return;
        s.addMotTask(orig.phaseId, orig.workstationId, `${orig.name} (copie)`, orig.mode);
      }
    },

    nudgeSelectedItem: (dx, dy) => {
      const s = get();
      const sel = s.selectedItem;
      if (!sel) return;

      if (
        sel.kind === 'mcd-entity' ||
        sel.kind === 'mcd-association' ||
        sel.kind === 'mcd-inheritance' ||
        sel.kind === 'mcd-constraint' ||
        sel.kind === 'mcd-note'
      ) {
        const list =
          sel.kind === 'mcd-entity'
            ? s.project.mcd.entities
            : sel.kind === 'mcd-association'
              ? s.project.mcd.associations
              : sel.kind === 'mcd-inheritance'
                ? s.project.mcd.inheritances
                : sel.kind === 'mcd-constraint'
                  ? s.project.mcd.constraints
                  : s.project.mcd.notes;
        const item = list.find((x) => x.id === sel.id);
        if (item) {
          s.applyMcdPositions({ [sel.id]: { x: item.position.x + dx, y: item.position.y + dy } });
        }
      } else if (sel.kind === 'mld-table') {
        const item = s.project.mld.tables.find((t) => t.id === sel.id);
        if (item) {
          s.applyMldPositions({ [sel.id]: { x: item.position.x + dx, y: item.position.y + dy } });
        }
      } else if (sel.kind === 'mcc-actor') {
        const item = s.project.mcc.actors.find((a) => a.id === sel.id);
        if (item) {
          s.applyMccPositions({ [sel.id]: { x: item.position.x + dx, y: item.position.y + dy } });
        }
      } else if (sel.kind === 'mct-event' || sel.kind === 'mct-sync' || sel.kind === 'mct-operation') {
        const list =
          sel.kind === 'mct-event'
            ? s.project.mct.events
            : sel.kind === 'mct-sync'
              ? s.project.mct.syncs
              : s.project.mct.operations;
        const item = list.find((x) => x.id === sel.id);
        if (item) {
          s.applyMctPositions({ [sel.id]: { x: item.position.x + dx, y: item.position.y + dy } });
        }
      }
    },

    updateMetadata: (patch) =>
      commit(
        (d) => {
          Object.assign(d.metadata, patch);
        },
        { coalesceKey: 'edit:metadata' }
      ),

    loadProject: (project) => {
      flushPendingPersist();
      resetHistoryTracking();
      const copy = cloneProject(project);
      if (!copy.metadata.id || copy.metadata.id === 'proj_gestion_commandes') {
        copy.metadata.id = createId('proj');
      }
      copy.metadata.updatedAt = new Date().toISOString();
      saveProjectToLibrary(copy);
      set({
        project: copy,
        isPersisted: true,
        past: [],
        future: [],
        canUndo: false,
        canRedo: false,
        selectedItem: null,
      });
    },

    openSavedProject: (id) => {
      flushPendingPersist();
      const loaded = loadSavedProject(id);
      if (!loaded) return false;
      resetHistoryTracking();
      setActiveProjectId(loaded.metadata.id);
      set({
        project: loaded,
        isPersisted: true,
        past: [],
        future: [],
        canUndo: false,
        canRedo: false,
        selectedItem: null,
      });
      return true;
    },

    applyRemoteProject: (project, options) => {
      cancelLayoutAnimation();
      const next = options?.skipClone ? project : cloneProject(project);
      schedulePersist(next, REMOTE_SAVE_DEBOUNCE_MS, REMOTE_SAVE_MAX_WAIT_MS);
      set({ project: next, isPersisted: true });
    },

    flushRemotePersistence: () => {
      flushPendingPersist();
    },

    resetToSample: () => {
      flushPendingPersist();
      resetHistoryTracking();
      const sample = createSampleProjectCopy();
      set({
        project: sample,
        isPersisted: false,
        past: [],
        future: [],
        canUndo: false,
        canRedo: false,
        selectedItem: null,
      });
    },

    resetToEmpty: () => {
      flushPendingPersist();
      resetHistoryTracking();
      const empty = createEmptyProject();
      set({
        project: empty,
        isPersisted: false,
        past: [],
        future: [],
        canUndo: false,
        canRedo: false,
        selectedItem: null,
      });
    },

    // Dictionary
    addDictionaryEntry: (partial) => {
      const id = createId('dict');
      commit(
        (d) => {
          const idx = d.dictionary.length + 1;
          d.dictionary.push({
            id,
            code: partial?.code ?? `attribut_${idx}`,
            label: partial?.label ?? `Attribut ${idx}`,
            logicalType: partial?.logicalType ?? 'VARCHAR',
            length: partial?.length ?? 100,
            precision: partial?.precision,
            nullable: partial?.nullable ?? true,
            defaultValue: partial?.defaultValue,
            domain: partial?.domain,
            comment: partial?.comment,
          });
        },
        { markMldStale: true }
      );
      return id;
    },

    updateDictionaryEntry: (id, patch) =>
      commit(
        (d) => {
          const entry = d.dictionary.find((e) => e.id === id);
          if (entry) Object.assign(entry, patch);
        },
        { markMldStale: true, coalesceKey: `edit:dictionary:${id}` }
      ),

    deleteDictionaryEntry: (id) =>
      commit(
        (d) => {
          d.dictionary = d.dictionary.filter((e) => e.id !== id);
          for (const ent of d.mcd.entities) {
            ent.attributes = ent.attributes.filter((a) => a.dictionaryId !== id);
          }
          for (const assoc of d.mcd.associations) {
            assoc.attributes = assoc.attributes.filter((a) => a.dictionaryId !== id);
          }
        },
        { markMldStale: true }
      ),

    duplicateDictionaryEntry: (id) => {
      const orig = get().project.dictionary.find((e) => e.id === id);
      if (!orig) return null;
      const newId = createId('dict');
      commit(
        (d) => {
          d.dictionary.push({ ...orig, id: newId, code: `${orig.code}_copie`, label: `${orig.label} (copie)` });
        },
        { markMldStale: true }
      );
      return newId;
    },

    // MCD
    addMcdEntity: (name = 'NouvelleEntite', position) => {
      const id = createId('ent');
      const pkDictId = createId('dict');
      const code = toCode(name);
      commit(
        (d) => {
          const idx = d.mcd.entities.length;
          const existingPositions = [
            ...d.mcd.entities.map((e) => e.position),
            ...d.mcd.associations.map((a) => a.position),
            ...d.mcd.inheritances.map((i) => i.position),
            ...d.mcd.constraints.map((c) => c.position),
            ...d.mcd.notes.map((n) => n.position),
          ];
          const resolvedPos =
            position ??
            getViewportCenterPosition('mcd', { width: 180, height: 90, existingPositions }) ?? {
              x: 100 + (idx % 4) * 260,
              y: 100 + Math.floor(idx / 4) * 200,
            };
          d.dictionary.push({
            id: pkDictId,
            code: `id_${code}`,
            label: `Identifiant ${name}`,
            logicalType: 'INT',
            nullable: false,
            domain: 'Identifiant',
          });
          d.mcd.entities.push({
            id,
            name,
            code,
            position: resolvedPos,
            attributes: [{ dictionaryId: pkDictId, isIdentifier: true }],
            color: '#3b82f6',
          });
        },
        { markMldStale: true }
      );
      set({ selectedItem: { kind: 'mcd-entity', id } });
      return id;
    },

    updateMcdEntity: (id, patch) =>
      commit(
        (d) => {
          const ent = d.mcd.entities.find((e) => e.id === id);
          if (ent) Object.assign(ent, patch);
        },
        { markMldStale: true, coalesceKey: `edit:mcd-entity:${id}` }
      ),

    deleteMcdEntity: (id) => {
      commit(
        (d) => {
          d.mcd.entities = d.mcd.entities.filter((e) => e.id !== id);
          d.mcd.links = d.mcd.links.filter((l) => l.entityId !== id);
          d.mcd.inheritances = d.mcd.inheritances
            .filter((i) => i.parentEntityId !== id)
            .map((i) => ({ ...i, childEntityIds: i.childEntityIds.filter((c) => c !== id) }))
            .filter((i) => i.childEntityIds.length > 0);
          d.mcd.constraints = d.mcd.constraints.map((c) => ({
            ...c,
            sourceIds: c.sourceIds.filter((s) => s !== id),
            targetIds: c.targetIds.filter((t) => t !== id),
          }));
        },
        { markMldStale: true }
      );
      if (get().selectedItem?.id === id) set({ selectedItem: null });
    },

    addAttributeToMcdEntity: (entityId, dictionaryId, isIdentifier = false) =>
      commit(
        (d) => {
          const ent = d.mcd.entities.find((e) => e.id === entityId);
          if (ent && !ent.attributes.some((a) => a.dictionaryId === dictionaryId)) {
            ent.attributes.push({ dictionaryId, isIdentifier });
          }
        },
        { markMldStale: true }
      ),

    quickAddAttributeToMcdEntity: (entityId, code, logicalType, isIdentifier = false, details) =>
      commit(
        (d) => {
          const ent = d.mcd.entities.find((e) => e.id === entityId);
          if (!ent) return;
          const cleanCode = toCode(code);
          let dict = d.dictionary.find((e) => e.code === cleanCode);
          if (!dict) {
            dict = {
              id: createId('dict'),
              code: cleanCode,
              label: details?.label?.trim() || code,
              logicalType,
              length:
                details && 'length' in details
                  ? details.length
                  : logicalType === 'VARCHAR'
                    ? 100
                    : logicalType === 'DECIMAL'
                      ? 10
                      : undefined,
              precision:
                details && 'precision' in details
                  ? details.precision
                  : logicalType === 'DECIMAL'
                    ? 2
                    : undefined,
              nullable: details?.nullable ?? !isIdentifier,
            };
            d.dictionary.push(dict);
          }
          if (!ent.attributes.some((a) => a.dictionaryId === dict!.id)) {
            ent.attributes.push({ dictionaryId: dict.id, isIdentifier });
          }
        },
        { markMldStale: true }
      ),

    removeAttributeFromMcdEntity: (entityId, dictionaryId) =>
      commit(
        (d) => {
          const ent = d.mcd.entities.find((e) => e.id === entityId);
          if (ent) ent.attributes = ent.attributes.filter((a) => a.dictionaryId !== dictionaryId);
        },
        { markMldStale: true }
      ),

    toggleMcdEntityIdentifier: (entityId, dictionaryId) =>
      commit(
        (d) => {
          const ent = d.mcd.entities.find((e) => e.id === entityId);
          const attr = ent?.attributes.find((a) => a.dictionaryId === dictionaryId);
          if (attr) attr.isIdentifier = !attr.isIdentifier;
        },
        { markMldStale: true }
      ),

    addMcdAssociation: (name = 'Associer', position) => {
      const id = createId('assoc');
      commit(
        (d) => {
          const idx = d.mcd.associations.length;
          const existingPositions = [
            ...d.mcd.entities.map((e) => e.position),
            ...d.mcd.associations.map((a) => a.position),
            ...d.mcd.inheritances.map((i) => i.position),
            ...d.mcd.constraints.map((c) => c.position),
            ...d.mcd.notes.map((n) => n.position),
          ];
          const resolvedPos =
            position ??
            getViewportCenterPosition('mcd', { width: 130, height: 48, existingPositions }) ?? {
              x: 240 + (idx % 3) * 260,
              y: 240 + Math.floor(idx / 3) * 160,
            };
          d.mcd.associations.push({
            id,
            name,
            code: toCode(name),
            position: resolvedPos,
            attributes: [],
          });
        },
        { markMldStale: true }
      );
      set({ selectedItem: { kind: 'mcd-association', id } });
      return id;
    },

    updateMcdAssociation: (id, patch) =>
      commit(
        (d) => {
          const assoc = d.mcd.associations.find((a) => a.id === id);
          if (assoc) Object.assign(assoc, patch);
        },
        { markMldStale: true, coalesceKey: `edit:mcd-association:${id}` }
      ),

    deleteMcdAssociation: (id) => {
      commit(
        (d) => {
          d.mcd.associations = d.mcd.associations.filter((a) => a.id !== id);
          d.mcd.links = d.mcd.links.filter((l) => l.associationId !== id);
          d.mcd.constraints = d.mcd.constraints.filter((c) => c.associationId !== id);
        },
        { markMldStale: true }
      );
      if (get().selectedItem?.id === id) set({ selectedItem: null });
    },

    addAttributeToMcdAssociation: (assocId, dictionaryId) =>
      commit(
        (d) => {
          const assoc = d.mcd.associations.find((a) => a.id === assocId);
          if (assoc && !assoc.attributes.some((a) => a.dictionaryId === dictionaryId)) {
            assoc.attributes.push({ dictionaryId, isIdentifier: false });
          }
        },
        { markMldStale: true }
      ),

    quickAddAttributeToMcdAssociation: (assocId, code, logicalType, details) =>
      commit(
        (d) => {
          const assoc = d.mcd.associations.find((a) => a.id === assocId);
          if (!assoc) return;
          const cleanCode = toCode(code);
          let dict = d.dictionary.find((e) => e.code === cleanCode);
          if (!dict) {
            dict = {
              id: createId('dict'),
              code: cleanCode,
              label: details?.label?.trim() || code,
              logicalType,
              length:
                details && 'length' in details
                  ? details.length
                  : logicalType === 'VARCHAR'
                    ? 100
                    : logicalType === 'DECIMAL'
                      ? 10
                      : undefined,
              precision:
                details && 'precision' in details
                  ? details.precision
                  : logicalType === 'DECIMAL'
                    ? 2
                    : undefined,
              nullable: details?.nullable ?? true,
            };
            d.dictionary.push(dict);
          }
          if (!assoc.attributes.some((a) => a.dictionaryId === dict!.id)) {
            assoc.attributes.push({ dictionaryId: dict.id, isIdentifier: false });
          }
        },
        { markMldStale: true }
      ),

    removeAttributeFromMcdAssociation: (assocId, dictionaryId) =>
      commit(
        (d) => {
          const assoc = d.mcd.associations.find((a) => a.id === assocId);
          if (assoc) assoc.attributes = assoc.attributes.filter((a) => a.dictionaryId !== dictionaryId);
        },
        { markMldStale: true }
      ),

    addMcdLink: (entityId, associationId, entityHandle, associationHandle) => {
      const id = createId('lnk');
      commit(
        (d) => {
          d.mcd.links.push({
            id,
            entityId,
            associationId,
            cardinalityMin: '0',
            cardinalityMax: 'n',
            isRelativeIdentifier: false,
            entityHandle,
            associationHandle,
          });
        },
        { markMldStale: true }
      );
      set({ selectedItem: { kind: 'mcd-link', id } });
      return id;
    },

    connectMcdEntitiesWithAssociation: (sourceEntityId, targetEntityId, sourceHandle, targetHandle) => {
      const state = get();
      const srcEnt = state.project.mcd.entities.find((e) => e.id === sourceEntityId);
      const tgtEnt = state.project.mcd.entities.find((e) => e.id === targetEntityId);
      if (!srcEnt || !tgtEnt) return null;

      const assocId = createId('assoc');
      const link1Id = createId('lnk');
      const link2Id = createId('lnk');
      const isReflexive = sourceEntityId === targetEntityId;

      commit(
        (d) => {
          const name = `Assoc_${d.mcd.associations.length + 1}`;
          let x = isReflexive
            ? Math.round(srcEnt.position.x + 240)
            : Math.round((srcEnt.position.x + 90 + tgtEnt.position.x + 90) / 2 - 65);
          let y = isReflexive
            ? Math.round(srcEnt.position.y + 20)
            : Math.round((srcEnt.position.y + 45 + tgtEnt.position.y + 45) / 2 - 24);

          const existingPositions = [
            ...d.mcd.entities.map((e) => e.position),
            ...d.mcd.associations.map((a) => a.position),
            ...d.mcd.inheritances.map((i) => i.position),
            ...d.mcd.constraints.map((c) => c.position),
            ...d.mcd.notes.map((n) => n.position),
          ];
          for (let step = 0; step < 12; step++) {
            const overlaps = existingPositions.some((p) => Math.abs(p.x - x) < 24 && Math.abs(p.y - y) < 24);
            if (!overlaps) break;
            y += 44;
          }

          d.mcd.associations.push({
            id: assocId,
            name,
            code: toCode(name),
            position: { x, y },
            attributes: [],
          });

          d.mcd.links.push(
            {
              id: link1Id,
              entityId: sourceEntityId,
              associationId: assocId,
              cardinalityMin: '0',
              cardinalityMax: 'n',
              isRelativeIdentifier: false,
              entityHandle: sourceHandle,
            },
            {
              id: link2Id,
              entityId: targetEntityId,
              associationId: assocId,
              cardinalityMin: '0',
              cardinalityMax: 'n',
              isRelativeIdentifier: false,
              entityHandle: targetHandle,
            }
          );
        },
        { markMldStale: true }
      );

      set({ selectedItem: { kind: 'mcd-association', id: assocId } });
      return assocId;
    },

    updateMcdLink: (id, patch) =>
      commit(
        (d) => {
          const link = d.mcd.links.find((l) => l.id === id);
          if (link) Object.assign(link, patch);
        },
        { markMldStale: true, coalesceKey: `edit:mcd-link:${id}` }
      ),

    deleteMcdLink: (id) => {
      commit(
        (d) => {
          d.mcd.links = d.mcd.links.filter((l) => l.id !== id);
        },
        { markMldStale: true }
      );
      if (get().selectedItem?.id === id) set({ selectedItem: null });
    },

    addMcdInheritance: (parentEntityId, childEntityIds, position) => {
      const id = createId('inh');
      commit(
        (d) => {
          const existingPositions = [
            ...d.mcd.entities.map((e) => e.position),
            ...d.mcd.associations.map((a) => a.position),
            ...d.mcd.inheritances.map((i) => i.position),
            ...d.mcd.constraints.map((c) => c.position),
            ...d.mcd.notes.map((n) => n.position),
          ];
          d.mcd.inheritances.push({
            id,
            parentEntityId,
            childEntityIds,
            constraint: 'XT',
            position:
              position ??
              getViewportCenterPosition('mcd', { width: 46, height: 40, existingPositions }) ?? {
                x: 200,
                y: 200,
              },
            mappingStrategy: 'table-per-class',
          });
        },
        { markMldStale: true }
      );
      set({ selectedItem: { kind: 'mcd-inheritance', id } });
      return id;
    },

    updateMcdInheritance: (id, patch) =>
      commit(
        (d) => {
          const inh = d.mcd.inheritances.find((i) => i.id === id);
          if (inh) Object.assign(inh, patch);
        },
        { markMldStale: true, coalesceKey: `edit:mcd-inheritance:${id}` }
      ),

    deleteMcdInheritance: (id) => {
      commit(
        (d) => {
          d.mcd.inheritances = d.mcd.inheritances.filter((i) => i.id !== id);
        },
        { markMldStale: true }
      );
      if (get().selectedItem?.id === id) set({ selectedItem: null });
    },

    addMcdConstraint: (type, position) => {
      const id = createId('cst');
      commit(
        (d) => {
          const existingPositions = [
            ...d.mcd.entities.map((e) => e.position),
            ...d.mcd.associations.map((a) => a.position),
            ...d.mcd.inheritances.map((i) => i.position),
            ...d.mcd.constraints.map((c) => c.position),
            ...d.mcd.notes.map((n) => n.position),
          ];
          d.mcd.constraints.push({
            id,
            type,
            sourceIds: [],
            targetIds: [],
            position:
              position ??
              getViewportCenterPosition('mcd', { width: 40, height: 40, existingPositions }) ?? {
                x: 320,
                y: 260,
              },
            label: `Contrainte ${type}`,
          });
        },
        { markMldStale: true }
      );
      set({ selectedItem: { kind: 'mcd-constraint', id } });
      return id;
    },

    updateMcdConstraint: (id, patch) =>
      commit(
        (d) => {
          const c = d.mcd.constraints.find((item) => item.id === id);
          if (c) Object.assign(c, patch);
        },
        { markMldStale: true, coalesceKey: `edit:mcd-constraint:${id}` }
      ),

    deleteMcdConstraint: (id) => {
      commit(
        (d) => {
          d.mcd.constraints = d.mcd.constraints.filter((c) => c.id !== id);
        },
        { markMldStale: true }
      );
      if (get().selectedItem?.id === id) set({ selectedItem: null });
    },

    addMcdNote: (text = 'Note de modélisation...', position) => {
      const id = createId('note');
      commit((d) => {
        const existingPositions = [
          ...d.mcd.entities.map((e) => e.position),
          ...d.mcd.associations.map((a) => a.position),
          ...d.mcd.inheritances.map((i) => i.position),
          ...d.mcd.constraints.map((c) => c.position),
          ...d.mcd.notes.map((n) => n.position),
        ];
        d.mcd.notes.push({
          id,
          text,
          position:
            position ??
            getViewportCenterPosition('mcd', { width: 200, height: 60, existingPositions }) ?? {
              x: 140,
              y: 360,
            },
        });
      });
      set({ selectedItem: { kind: 'mcd-note', id } });
      return id;
    },

    updateMcdNote: (id, patch) =>
      commit(
        (d) => {
          const n = d.mcd.notes.find((item) => item.id === id);
          if (n) Object.assign(n, patch);
        },
        { coalesceKey: `edit:mcd-note:${id}` }
      ),

    deleteMcdNote: (id) => {
      commit((d) => {
        d.mcd.notes = d.mcd.notes.filter((n) => n.id !== id);
      });
      if (get().selectedItem?.id === id) set({ selectedItem: null });
    },

    applyMcdPositions: (positions) => {
      const mcd = get().project.mcd;
      const changed = (p: Position, next?: Position) =>
        Boolean(next && (p.x !== next.x || p.y !== next.y));
      const hasChange =
        mcd.entities.some((e) => changed(e.position, positions[e.id])) ||
        mcd.associations.some((a) => changed(a.position, positions[a.id])) ||
        mcd.inheritances.some((i) => changed(i.position, positions[i.id])) ||
        mcd.constraints.some((c) => changed(c.position, positions[c.id])) ||
        mcd.notes.some((n) => changed(n.position, positions[n.id]));
      if (!hasChange) return;

      commit(
        (d) => {
          for (const e of d.mcd.entities) if (positions[e.id]) e.position = { ...positions[e.id] };
          for (const a of d.mcd.associations) if (positions[a.id]) a.position = { ...positions[a.id] };
          for (const i of d.mcd.inheritances) if (positions[i.id]) i.position = { ...positions[i.id] };
          for (const c of d.mcd.constraints) if (positions[c.id]) c.position = { ...positions[c.id] };
          for (const n of d.mcd.notes) if (positions[n.id]) n.position = { ...positions[n.id] };
        },
        {
          coalesceKey: 'pos:mcd',
          coalesceWindowMs: POSITION_GESTURE_WINDOW_MS,
          debounceSave: true,
        }
      );
    },

    // MLD
    syncMldFromMcd: () =>
      commit((d) => {
        d.mld = transformMcdToMld(d.mcd, d.dictionary, d.mld);
      }),

    addManualMldTable: (name = 'table_manuelle', position) => {
      const id = createId('tbl_man');
      commit((d) => {
        const existingPositions = d.mld.tables.map((t) => t.position);
        const resolvedPos =
          position ??
          getViewportCenterPosition('mld', { width: 220, height: 100, existingPositions }) ?? {
            x: 120 + d.mld.tables.length * 40,
            y: 120,
          };
        d.mld.tables.push({
          id,
          name: toCode(name),
          sourceKind: 'manual',
          position: resolvedPos,
          columns: [
            {
              id: createId('col'),
              name: `id_${toCode(name)}`,
              logicalType: 'INT',
              isPrimaryKey: true,
              isForeignKey: false,
              isUnique: false,
              nullable: false,
            },
          ],
          indexes: [],
          uniqueConstraints: [],
        });
      });
      set({ selectedItem: { kind: 'mld-table', id } });
      return id;
    },

    updateMldTable: (id, patch) =>
      commit(
        (d) => {
          const tbl = d.mld.tables.find((t) => t.id === id);
          if (!tbl) return;
          Object.assign(tbl, patch);
          if (patch.position) {
            d.mld.manualOverrides[id] = {
              ...d.mld.manualOverrides[id],
              position: { ...patch.position },
            };
          }
          if (patch.columns) {
            const fkActions: Record<string, { onDelete?: any; onUpdate?: any }> = {};
            for (const c of tbl.columns) {
              if (c.isForeignKey && c.references) {
                fkActions[c.name] = { onDelete: c.references.onDelete, onUpdate: c.references.onUpdate };
              }
            }
            d.mld.manualOverrides[id] = { ...d.mld.manualOverrides[id], fkActions };
          }
        },
        { coalesceKey: `edit:mld-table:${id}` }
      ),

    deleteMldTable: (id) => {
      commit((d) => {
        d.mld.tables = d.mld.tables.filter((t) => t.id !== id);
        delete d.mld.manualOverrides[id];
      });
      if (get().selectedItem?.id === id) set({ selectedItem: null });
    },

    addMldIndex: (tableId, index) =>
      commit((d) => {
        const tbl = d.mld.tables.find((t) => t.id === tableId);
        if (!tbl) return;
        tbl.indexes.push(index);
        d.mld.manualOverrides[tableId] = {
          ...d.mld.manualOverrides[tableId],
          indexes: tbl.indexes.map((i) => ({ ...i })),
        };
      }),

    deleteMldIndex: (tableId, indexId) =>
      commit((d) => {
        const tbl = d.mld.tables.find((t) => t.id === tableId);
        if (!tbl) return;
        tbl.indexes = tbl.indexes.filter((i) => i.id !== indexId);
        d.mld.manualOverrides[tableId] = {
          ...d.mld.manualOverrides[tableId],
          indexes: tbl.indexes.map((i) => ({ ...i })),
        };
      }),

    applyMldPositions: (positions) => {
      const hasChange = get().project.mld.tables.some(
        (t) => positions[t.id] && (t.position.x !== positions[t.id].x || t.position.y !== positions[t.id].y)
      );
      if (!hasChange) return;

      commit(
        (d) => {
          for (const t of d.mld.tables) {
            if (positions[t.id]) {
              t.position = { ...positions[t.id] };
              d.mld.manualOverrides[t.id] = {
                ...d.mld.manualOverrides[t.id],
                position: { ...positions[t.id] },
              };
            }
          }
        },
        {
          coalesceKey: 'pos:mld',
          coalesceWindowMs: POSITION_GESTURE_WINDOW_MS,
          debounceSave: true,
        }
      );
    },

    // MPD & SQL Reverse
    setMpdDialect: (dialect) =>
      commit((d) => {
        d.mpd.dialect = dialect;
      }),

    updateMpdOptions: (patch) =>
      commit(
        (d) => {
          Object.assign(d.mpd.options, patch);
        },
        { coalesceKey: 'edit:mpd-options' }
      ),

    updateMpdTableOptions: (tableId, patch) =>
      commit(
        (d) => {
          d.mpd.tableOptions[tableId] = { ...d.mpd.tableOptions[tableId], ...patch };
        },
        { coalesceKey: `edit:mpd-table-options:${tableId}` }
      ),

    importSql: (sql, mode) => {
      const { mld, warnings } = parseSqlToMld(sql);
      if (mld.tables.length === 0) {
        return {
          tableCount: 0,
          warnings:
            warnings.length > 0
              ? warnings
              : ['Aucune instruction CREATE TABLE détectée dans le script SQL.'],
        };
      }
      const { mcd, dictionary } = inferMcdFromMld(mld);
      commit((d) => {
        if (mode === 'new-project') {
          const fresh = createEmptyProject('Projet importé SQL');
          fresh.dictionary = dictionary;
          fresh.mcd = mcd;
          fresh.mld = mld;
          Object.assign(d, fresh);
        } else {
          d.dictionary = dictionary;
          d.mcd = mcd;
          d.mld = mld;
        }
      });
      set({ selectedItem: null });
      return { tableCount: mld.tables.length, warnings };
    },

    // MCC
    addMccActor: (name = 'Acteur', kind = 'internal', position) => {
      const id = createId('act');
      commit((d) => {
        const idx = d.mcc.actors.length;
        const existingPositions = d.mcc.actors.map((a) => a.position);
        d.mcc.actors.push({
          id,
          name,
          kind,
          position:
            position ??
            getViewportCenterPosition('mcc', { width: 180, height: 70, existingPositions }) ?? {
              x: 100 + idx * 260,
              y: 160,
            },
        });
      });
      set({ selectedItem: { kind: 'mcc-actor', id } });
      return id;
    },

    updateMccActor: (id, patch) =>
      commit(
        (d) => {
          const act = d.mcc.actors.find((a) => a.id === id);
          if (act) Object.assign(act, patch);
        },
        { coalesceKey: `edit:mcc-actor:${id}` }
      ),

    deleteMccActor: (id) => {
      commit((d) => {
        d.mcc.actors = d.mcc.actors.filter((a) => a.id !== id);
        d.mcc.flows = d.mcc.flows.filter((f) => f.sourceActorId !== id && f.targetActorId !== id);
      });
      if (get().selectedItem?.id === id) set({ selectedItem: null });
    },

    addMccFlow: (sourceActorId, targetActorId, label = 'Nouveau flux', sourceHandle, targetHandle) => {
      const id = createId('flw');
      commit((d) => {
        d.mcc.flows.push({
          id,
          number: `F${d.mcc.flows.length + 1}`,
          label,
          sourceActorId,
          targetActorId,
          sourceHandle,
          targetHandle,
        });
      });
      set({ selectedItem: { kind: 'mcc-flow', id } });
      return id;
    },

    updateMccFlow: (id, patch) =>
      commit(
        (d) => {
          const f = d.mcc.flows.find((fl) => fl.id === id);
          if (f) Object.assign(f, patch);
        },
        { coalesceKey: `edit:mcc-flow:${id}` }
      ),

    deleteMccFlow: (id) => {
      commit((d) => {
        d.mcc.flows = d.mcc.flows.filter((f) => f.id !== id);
      });
      if (get().selectedItem?.id === id) set({ selectedItem: null });
    },

    applyMccPositions: (positions) => {
      const hasChange = get().project.mcc.actors.some(
        (a) => positions[a.id] && (a.position.x !== positions[a.id].x || a.position.y !== positions[a.id].y)
      );
      if (!hasChange) return;

      commit(
        (d) => {
          for (const a of d.mcc.actors) if (positions[a.id]) a.position = { ...positions[a.id] };
        },
        {
          coalesceKey: 'pos:mcc',
          coalesceWindowMs: POSITION_GESTURE_WINDOW_MS,
          debounceSave: true,
        }
      );
    },

    // MCT
    addMctEvent: (name = 'Nouvel événement', kind = 'trigger', position) => {
      const id = createId('evt');
      commit((d) => {
        const idx = d.mct.events.length;
        const existingPositions = [
          ...d.mct.events.map((e) => e.position),
          ...d.mct.syncs.map((s) => s.position),
          ...d.mct.operations.map((o) => o.position),
        ];
        d.mct.events.push({
          id,
          name,
          kind,
          position:
            position ??
            getViewportCenterPosition('mct', { width: 160, height: 60, existingPositions }) ?? {
              x: 100 + (idx % 3) * 260,
              y: kind === 'result' ? 380 : 60,
            },
        });
      });
      set({ selectedItem: { kind: 'mct-event', id } });
      return id;
    },

    updateMctEvent: (id, patch) =>
      commit(
        (d) => {
          const ev = d.mct.events.find((e) => e.id === id);
          if (ev) Object.assign(ev, patch);
        },
        { coalesceKey: `edit:mct-event:${id}` }
      ),

    deleteMctEvent: (id) => {
      commit((d) => {
        d.mct.events = d.mct.events.filter((e) => e.id !== id);
        for (const s of d.mct.syncs) s.inputEventIds = s.inputEventIds.filter((eid) => eid !== id);
        for (const op of d.mct.operations) {
          for (const r of op.emissionRules) r.resultEventIds = r.resultEventIds.filter((eid) => eid !== id);
        }
      });
      if (get().selectedItem?.id === id) set({ selectedItem: null });
    },

    addMctSync: (operationId, inputEventIds = [], position) => {
      const id = createId('sync');
      commit((d) => {
        const existingPositions = [
          ...d.mct.events.map((e) => e.position),
          ...d.mct.syncs.map((s) => s.position),
          ...d.mct.operations.map((o) => o.position),
        ];
        d.mct.syncs.push({
          id,
          expression: 'a ET b',
          inputEventIds,
          operationId,
          position:
            position ??
            getViewportCenterPosition('mct', { width: 120, height: 50, existingPositions }) ?? {
              x: 260,
              y: 160,
            },
        });
      });
      set({ selectedItem: { kind: 'mct-sync', id } });
      return id;
    },

    updateMctSync: (id, patch) =>
      commit(
        (d) => {
          const s = d.mct.syncs.find((sy) => sy.id === id);
          if (s) Object.assign(s, patch);
        },
        { coalesceKey: `edit:mct-sync:${id}` }
      ),

    deleteMctSync: (id) => {
      commit((d) => {
        d.mct.syncs = d.mct.syncs.filter((s) => s.id !== id);
      });
      if (get().selectedItem?.id === id) set({ selectedItem: null });
    },

    addMctOperation: (name = 'Nouvelle opération', position) => {
      const id = createId('op');
      commit((d) => {
        const idx = d.mct.operations.length;
        const existingPositions = [
          ...d.mct.events.map((e) => e.position),
          ...d.mct.syncs.map((s) => s.position),
          ...d.mct.operations.map((o) => o.position),
        ];
        d.mct.operations.push({
          id,
          name,
          actions: ['Action principale'],
          emissionRules: [{ id: createId('rule'), condition: 'Toujours', resultEventIds: [] }],
          position:
            position ??
            getViewportCenterPosition('mct', { width: 220, height: 100, existingPositions }) ?? {
              x: 220 + idx * 280,
              y: 240,
            },
        });
      });
      set({ selectedItem: { kind: 'mct-operation', id } });
      return id;
    },

    updateMctOperation: (id, patch) =>
      commit(
        (d) => {
          const op = d.mct.operations.find((o) => o.id === id);
          if (op) Object.assign(op, patch);
        },
        { coalesceKey: `edit:mct-operation:${id}` }
      ),

    deleteMctOperation: (id) => {
      commit((d) => {
        d.mct.operations = d.mct.operations.filter((o) => o.id !== id);
        d.mct.syncs = d.mct.syncs.filter((s) => s.operationId !== id);
      });
      if (get().selectedItem?.id === id) set({ selectedItem: null });
    },

    applyMctPositions: (positions) => {
      const mct = get().project.mct;
      const changed = (p: Position, next?: Position) =>
        Boolean(next && (p.x !== next.x || p.y !== next.y));
      const hasChange =
        mct.events.some((e) => changed(e.position, positions[e.id])) ||
        mct.syncs.some((s) => changed(s.position, positions[s.id])) ||
        mct.operations.some((o) => changed(o.position, positions[o.id]));
      if (!hasChange) return;

      commit(
        (d) => {
          for (const e of d.mct.events) if (positions[e.id]) e.position = { ...positions[e.id] };
          for (const s of d.mct.syncs) if (positions[s.id]) s.position = { ...positions[s.id] };
          for (const o of d.mct.operations) if (positions[o.id]) o.position = { ...positions[o.id] };
        },
        {
          coalesceKey: 'pos:mct',
          coalesceWindowMs: POSITION_GESTURE_WINDOW_MS,
          debounceSave: true,
        }
      );
    },

    applyViewLayout: (view, positions) => {
      if (Object.keys(positions).length === 0) return;
      commit(
        (d) => {
          if (view === 'mcd') {
            for (const e of d.mcd.entities) if (positions[e.id]) e.position = positions[e.id];
            for (const a of d.mcd.associations) if (positions[a.id]) a.position = positions[a.id];
            for (const i of d.mcd.inheritances) if (positions[i.id]) i.position = positions[i.id];
            for (const c of d.mcd.constraints) if (positions[c.id]) c.position = positions[c.id];
            for (const n of d.mcd.notes) if (positions[n.id]) n.position = positions[n.id];
          } else if (view === 'mld') {
            for (const t of d.mld.tables) {
              if (positions[t.id]) {
                t.position = positions[t.id];
                d.mld.manualOverrides[t.id] = {
                  ...d.mld.manualOverrides[t.id],
                  position: positions[t.id],
                };
              }
            }
          } else if (view === 'mcc') {
            for (const a of d.mcc.actors) if (positions[a.id]) a.position = positions[a.id];
          } else if (view === 'mct') {
            for (const e of d.mct.events) if (positions[e.id]) e.position = positions[e.id];
            for (const s of d.mct.syncs) if (positions[s.id]) s.position = positions[s.id];
            for (const o of d.mct.operations) if (positions[o.id]) o.position = positions[o.id];
          }
        },
        { recordHistory: true }
      );
    },

    toggleNodePinned: (kind, id) => {
      commit((d) => {
        const toggle = (item?: { pinned?: boolean }) => {
          if (!item) return;
          item.pinned = !item.pinned;
        };
        switch (kind) {
          case 'mcd-entity':
            toggle(d.mcd.entities.find((e) => e.id === id));
            break;
          case 'mcd-association':
            toggle(d.mcd.associations.find((a) => a.id === id));
            break;
          case 'mcd-inheritance':
            toggle(d.mcd.inheritances.find((i) => i.id === id));
            break;
          case 'mcd-constraint':
            toggle(d.mcd.constraints.find((c) => c.id === id));
            break;
          case 'mcd-note':
            toggle(d.mcd.notes.find((n) => n.id === id));
            break;
          case 'mld-table':
            toggle(d.mld.tables.find((t) => t.id === id));
            break;
          case 'mcc-actor':
            toggle(d.mcc.actors.find((a) => a.id === id));
            break;
          case 'mct-event':
            toggle(d.mct.events.find((e) => e.id === id));
            break;
          case 'mct-sync':
            toggle(d.mct.syncs.find((s) => s.id === id));
            break;
          case 'mct-operation':
            toggle(d.mct.operations.find((o) => o.id === id));
            break;
        }
      });
    },

    // MOT
    importMctToMot: () =>
      commit((d) => {
        d.mot = importMctOperationsIntoMot(d.mct, d.mot);
      }),

    addMotWorkstation: (name = 'Nouveau poste') => {
      const id = createId('ws');
      commit((d) => {
        d.mot.workstations.push({ id, name, order: d.mot.workstations.length });
      });
      return id;
    },

    updateMotWorkstation: (id, patch) =>
      commit(
        (d) => {
          const ws = d.mot.workstations.find((w) => w.id === id);
          if (ws) Object.assign(ws, patch);
        },
        { coalesceKey: `edit:mot-workstation:${id}` }
      ),

    deleteMotWorkstation: (id) => {
      const removedTaskIds = new Set(
        get()
          .project.mot.tasks.filter((t) => t.workstationId === id)
          .map((t) => t.id)
      );
      commit((d) => {
        d.mot.workstations = d.mot.workstations.filter((w) => w.id !== id);
        d.mot.tasks = d.mot.tasks.filter((t) => t.workstationId !== id);
      });
      const sel = get().selectedItem;
      if (sel?.kind === 'mot-task' && removedTaskIds.has(sel.id)) {
        set({ selectedItem: null });
      }
    },

    addMotPhase: (periodLabel = 'Nouvelle période') => {
      const id = createId('ph');
      commit((d) => {
        d.mot.phases.push({ id, periodLabel, order: d.mot.phases.length });
      });
      return id;
    },

    updateMotPhase: (id, patch) =>
      commit(
        (d) => {
          const ph = d.mot.phases.find((p) => p.id === id);
          if (ph) Object.assign(ph, patch);
        },
        { coalesceKey: `edit:mot-phase:${id}` }
      ),

    deleteMotPhase: (id) => {
      const removedTaskIds = new Set(
        get()
          .project.mot.tasks.filter((t) => t.phaseId === id)
          .map((t) => t.id)
      );
      commit((d) => {
        d.mot.phases = d.mot.phases.filter((p) => p.id !== id);
        d.mot.tasks = d.mot.tasks.filter((t) => t.phaseId !== id);
      });
      const sel = get().selectedItem;
      if (sel?.kind === 'mot-task' && removedTaskIds.has(sel.id)) {
        set({ selectedItem: null });
      }
    },

    addMotTask: (phaseId, workstationId, name = 'Nouvelle tâche', mode = 'manual') => {
      const id = createId('task');
      commit((d) => {
        d.mot.tasks.push({
          id,
          phaseId,
          workstationId,
          name,
          mode,
          actions: [],
          emissionRules: [{ id: createId('rule'), condition: 'Toujours', resultEventIds: [] }],
          triggerEvents: [],
          resultEvents: [],
          crudLinks: [],
        });
      });
      set({ selectedItem: { kind: 'mot-task', id } });
      return id;
    },

    updateMotTask: (id, patch) =>
      commit(
        (d) => {
          const t = d.mot.tasks.find((item) => item.id === id);
          if (t) Object.assign(t, patch);
        },
        { coalesceKey: `edit:mot-task:${id}` }
      ),

    deleteMotTask: (id) => {
      commit((d) => {
        d.mot.tasks = d.mot.tasks.filter((t) => t.id !== id);
      });
      if (get().selectedItem?.id === id) set({ selectedItem: null });
    },

    toggleMotCrud: (taskId, entityId, op) =>
      commit((d) => {
        const task = d.mot.tasks.find((t) => t.id === taskId);
        if (!task) return;
        let link = task.crudLinks.find((c) => c.entityId === entityId);
        if (!link) {
          link = { entityId, ops: [op] };
          task.crudLinks.push(link);
        } else if (link.ops.includes(op)) {
          link.ops = link.ops.filter((o) => o !== op);
          if (link.ops.length === 0) {
            task.crudLinks = task.crudLinks.filter((c) => c.entityId !== entityId);
          }
        } else {
          link.ops.push(op);
        }
      }),
  };
});

subscribeTheme((theme) => {
  if (useProjectStore.getState().theme !== theme) {
    useProjectStore.setState({ theme });
  }
});
