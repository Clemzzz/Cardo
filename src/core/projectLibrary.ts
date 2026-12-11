import { useEffect, useState } from 'react';
import { parseProjectJson, serializeProject } from './persistence';
import type { MeriseProject } from './types';

export const LEGACY_STORAGE_KEY = 'merise-studio:project:v1';
export const LIBRARY_INDEX_KEY = 'cardo:projects:v1';
export const ACTIVE_PROJECT_KEY = 'cardo:active-project-id';
const PROJECT_DATA_PREFIX = 'cardo:project:';

export interface PreviewNodeSummary {
  name: string;
  kind: 'entity' | 'association';
  x: number; // 0..100 normalized
  y: number; // 0..100 normalized
}

export interface SavedProjectSummary {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  entityCount: number;
  associationCount: number;
  tableCount: number;
  entityNames: string[];
  previewNodes: PreviewNodeSummary[];
}

const listeners = new Set<() => void>();
let storageListenerAttached = false;

function hasLocalStorage(): boolean {
  try {
    return typeof window !== 'undefined' && Boolean(window.localStorage);
  } catch {
    return false;
  }
}

function notifyLibraryListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

function ensureStorageListener(): void {
  if (storageListenerAttached || typeof window === 'undefined') return;
  storageListenerAttached = true;
  window.addEventListener('storage', (event) => {
    if (
      event.key === LIBRARY_INDEX_KEY ||
      event.key === ACTIVE_PROJECT_KEY ||
      event.key === LEGACY_STORAGE_KEY ||
      (event.key && event.key.startsWith(PROJECT_DATA_PREFIX))
    ) {
      notifyLibraryListeners();
    }
  });
}

function buildPreviewNodes(project: MeriseProject): PreviewNodeSummary[] {
  const rawNodes = [
    ...project.mcd.entities.map((e) => ({
      name: e.name,
      kind: 'entity' as const,
      x: e.position.x,
      y: e.position.y,
    })),
    ...project.mcd.associations.map((a) => ({
      name: a.name,
      kind: 'association' as const,
      x: a.position.x,
      y: a.position.y,
    })),
  ].slice(0, 8);

  if (rawNodes.length === 0) return [];

  const xs = rawNodes.map((n) => n.x);
  const ys = rawNodes.map((n) => n.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = Math.max(maxX - minX, 1);
  const spanY = Math.max(maxY - minY, 1);

  return rawNodes.map((n, index) => ({
    name: n.name,
    kind: n.kind,
    x: rawNodes.length === 1 ? 50 : Math.round(14 + ((n.x - minX) / spanX) * 72),
    y:
      maxY === minY
        ? 50
        : Math.round(18 + ((n.y - minY) / spanY) * 64 + (index % 2 === 0 ? 0 : 0)),
  }));
}

export function buildProjectSummary(project: MeriseProject): SavedProjectSummary {
  return {
    id: project.metadata.id,
    name: project.metadata.name.trim() || 'Projet sans titre',
    createdAt: project.metadata.createdAt,
    updatedAt: project.metadata.updatedAt,
    entityCount: project.mcd.entities.length,
    associationCount: project.mcd.associations.length,
    tableCount: project.mld.tables.length,
    entityNames: project.mcd.entities.slice(0, 5).map((e) => e.name),
    previewNodes: buildPreviewNodes(project),
  };
}

function sortSummariesDesc(list: SavedProjectSummary[]): SavedProjectSummary[] {
  return [...list].sort((a, b) => {
    const ta = Date.parse(a.updatedAt) || 0;
    const tb = Date.parse(b.updatedAt) || 0;
    return tb - ta;
  });
}

function writeIndex(summaries: SavedProjectSummary[]): void {
  if (!hasLocalStorage()) return;
  window.localStorage.setItem(LIBRARY_INDEX_KEY, JSON.stringify(sortSummariesDesc(summaries)));
}

function migrateLegacyProjectIfNeeded(): void {
  if (!hasLocalStorage()) return;
  try {
    const existingIndex = window.localStorage.getItem(LIBRARY_INDEX_KEY);
    if (existingIndex !== null) return;

    const legacyRaw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!legacyRaw) return;

    const parsed = parseProjectJson(legacyRaw);
    if (parsed.ok) {
      const project = parsed.project;
      const summary = buildProjectSummary(project);
      window.localStorage.setItem(`${PROJECT_DATA_PREFIX}${project.metadata.id}`, serializeProject(project));
      writeIndex([summary]);
      window.localStorage.setItem(ACTIVE_PROJECT_KEY, project.metadata.id);
    } else {
      writeIndex([]);
    }
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // Ignore storage migration errors
  }
}

export function listSavedProjects(): SavedProjectSummary[] {
  if (!hasLocalStorage()) return [];
  migrateLegacyProjectIfNeeded();
  try {
    const raw = window.localStorage.getItem(LIBRARY_INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sortSummariesDesc(parsed as SavedProjectSummary[]);
  } catch {
    return [];
  }
}

export function hasSavedProjects(): boolean {
  return listSavedProjects().length > 0;
}

export function getLatestSavedProject(): SavedProjectSummary | null {
  const list = listSavedProjects();
  return list.length > 0 ? list[0] : null;
}

export function getActiveProjectId(): string | null {
  if (!hasLocalStorage()) return null;
  migrateLegacyProjectIfNeeded();
  try {
    return window.localStorage.getItem(ACTIVE_PROJECT_KEY);
  } catch {
    return null;
  }
}

export function setActiveProjectId(id: string | null): void {
  if (!hasLocalStorage()) return;
  try {
    if (id) {
      window.localStorage.setItem(ACTIVE_PROJECT_KEY, id);
    } else {
      window.localStorage.removeItem(ACTIVE_PROJECT_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function loadSavedProject(id: string): MeriseProject | null {
  if (!hasLocalStorage() || !id) return null;
  migrateLegacyProjectIfNeeded();
  try {
    const raw = window.localStorage.getItem(`${PROJECT_DATA_PREFIX}${id}`);
    if (!raw) return null;
    const parsed = parseProjectJson(raw);
    return parsed.ok ? parsed.project : null;
  } catch {
    return null;
  }
}

export function saveProjectToLibrary(project: MeriseProject): { ok: boolean; error?: string } {
  if (!hasLocalStorage()) return { ok: false, error: 'Stockage local indisponible.' };
  migrateLegacyProjectIfNeeded();
  try {
    const serialized = serializeProject(project);
    window.localStorage.setItem(`${PROJECT_DATA_PREFIX}${project.metadata.id}`, serialized);

    const existing = listSavedProjects();
    const summary = buildProjectSummary(project);
    const next = [summary, ...existing.filter((item) => item.id !== project.metadata.id)];
    writeIndex(next);
    window.localStorage.setItem(ACTIVE_PROJECT_KEY, project.metadata.id);
    notifyLibraryListeners();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Impossible d'enregistrer le projet dans le stockage local.",
    };
  }
}

export function renameSavedProject(id: string, newName: string): SavedProjectSummary | null {
  if (!hasLocalStorage()) return null;
  const trimmed = newName.trim();
  if (!trimmed) return null;

  const project = loadSavedProject(id);
  const now = new Date().toISOString();

  if (project) {
    project.metadata.name = trimmed;
    project.metadata.updatedAt = now;
    const res = saveProjectToLibrary(project);
    if (!res.ok) return null;
    return buildProjectSummary(project);
  }

  const existing = listSavedProjects();
  const target = existing.find((item) => item.id === id);
  if (!target) return null;
  const updated: SavedProjectSummary = { ...target, name: trimmed, updatedAt: now };
  writeIndex([updated, ...existing.filter((item) => item.id !== id)]);
  notifyLibraryListeners();
  return updated;
}

export function deleteSavedProject(id: string): void {
  if (!hasLocalStorage()) return;
  migrateLegacyProjectIfNeeded();
  try {
    window.localStorage.removeItem(`${PROJECT_DATA_PREFIX}${id}`);
    const existing = listSavedProjects();
    const next = existing.filter((item) => item.id !== id);
    writeIndex(next);

    if (window.localStorage.getItem(ACTIVE_PROJECT_KEY) === id) {
      if (next.length > 0) {
        window.localStorage.setItem(ACTIVE_PROJECT_KEY, next[0].id);
      } else {
        window.localStorage.removeItem(ACTIVE_PROJECT_KEY);
      }
    }
    notifyLibraryListeners();
  } catch {
    // Ignore storage errors
  }
}

export function subscribeProjectLibrary(listener: () => void): () => void {
  ensureStorageListener();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSavedProjects(): SavedProjectSummary[] {
  const [projects, setProjects] = useState<SavedProjectSummary[]>(() => listSavedProjects());

  useEffect(() => {
    setProjects(listSavedProjects());
    return subscribeProjectLibrary(() => {
      setProjects(listSavedProjects());
    });
  }, []);

  return projects;
}

export function formatRelativeDateFr(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return 'Date inconnue';

  const now = new Date();
  const timeStr = new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);

  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isSameDay) {
    return `Aujourd'hui à ${timeStr}`;
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getFullYear() === yesterday.getFullYear() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getDate() === yesterday.getDate();

  if (isYesterday) {
    return `Hier à ${timeStr}`;
  }

  const dateStr = new Intl.DateTimeFormat('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
  }).format(date);

  return `Le ${dateStr} à ${timeStr}`;
}
