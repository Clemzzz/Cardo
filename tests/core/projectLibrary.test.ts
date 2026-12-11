import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createEmptyProject, serializeProject } from '../../src/core/persistence';
import { createSampleProject } from '../../src/core/sampleProject';
import {
  LEGACY_STORAGE_KEY,
  deleteSavedProject,
  hasSavedProjects,
  listSavedProjects,
  loadSavedProject,
  renameSavedProject,
  saveProjectToLibrary,
} from '../../src/core/projectLibrary';
import { useProjectStore } from '../../src/store/useProjectStore';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => map.clear(),
  };
}

describe('projectLibrary & draft lifecycle', () => {
  beforeEach(() => {
    const storage = createMemoryStorage();
    vi.stubGlobal('window', {
      localStorage: storage,
      addEventListener: () => {},
      removeEventListener: () => {},
    });
  });

  it('migrates legacy merise-studio:project:v1 once and does not re-migrate after deletion', () => {
    const legacy = createEmptyProject('Ancien TD');
    window.localStorage.setItem(LEGACY_STORAGE_KEY, serializeProject(legacy));

    expect(hasSavedProjects()).toBe(true);
    const list = listSavedProjects();
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe('Ancien TD');
    expect(window.localStorage.getItem(LEGACY_STORAGE_KEY)).toBeNull();

    deleteSavedProject(list[0].id);
    expect(hasSavedProjects()).toBe(false);
    expect(listSavedProjects()).toEqual([]);
  });

  it('supports saving multiple projects, sorting by updatedAt, renaming, and deleting', () => {
    const p1 = createEmptyProject('Projet A');
    p1.metadata.updatedAt = '2026-12-10T10:00:00.000Z';
    const p2 = createEmptyProject('Projet B');
    p2.metadata.updatedAt = '2026-12-11T15:00:00.000Z';

    saveProjectToLibrary(p1);
    saveProjectToLibrary(p2);

    expect(listSavedProjects().map((p) => p.name)).toEqual(['Projet B', 'Projet A']);

    renameSavedProject(p1.metadata.id, 'Projet A renommé');
    const renamed = loadSavedProject(p1.metadata.id);
    expect(renamed?.metadata.name).toBe('Projet A renommé');
    expect(listSavedProjects()[0].name).toBe('Projet A renommé');

    deleteSavedProject(p2.metadata.id);
    expect(listSavedProjects().map((p) => p.id)).toEqual([p1.metadata.id]);
  });

  it('keeps blank projects and sample copies out of saved projects until the first edit', () => {
    expect(hasSavedProjects()).toBe(false);

    useProjectStore.getState().resetToEmpty();
    expect(useProjectStore.getState().isPersisted).toBe(false);
    expect(hasSavedProjects()).toBe(false);

    useProjectStore.getState().resetToSample();
    const sampleCopyId = useProjectStore.getState().project.metadata.id;
    expect(sampleCopyId).not.toBe(createSampleProject().metadata.id);
    expect(useProjectStore.getState().isPersisted).toBe(false);
    expect(hasSavedProjects()).toBe(false);

    // First modification persists the sample copy as a brand-new saved project
    useProjectStore.getState().addMcdEntity('Facture');
    expect(useProjectStore.getState().isPersisted).toBe(true);
    expect(hasSavedProjects()).toBe(true);
    const saved = listSavedProjects();
    expect(saved).toHaveLength(1);
    expect(saved[0].id).toBe(sampleCopyId);
    expect(saved[0].entityCount).toBe(createSampleProject().mcd.entities.length + 1);

    // Loading the sample again gives a pristine copy with a different ID
    useProjectStore.getState().resetToSample();
    expect(useProjectStore.getState().project.metadata.id).not.toBe(sampleCopyId);
    expect(useProjectStore.getState().project.mcd.entities.length).toBe(
      createSampleProject().mcd.entities.length
    );
    expect(listSavedProjects()).toHaveLength(1);
  });
});
