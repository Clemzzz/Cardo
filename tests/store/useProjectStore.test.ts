import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useProjectStore } from '../../src/store/useProjectStore';
import * as projectLibrary from '../../src/core/projectLibrary';
import { exportProjectHtml, exportProjectMarkdown } from '../../src/core/reportExporter';
import { validateProject } from '../../src/core/validator';
import { registerViewportCenter } from '../../src/ui/utils/viewportCenter';
import { useLayoutAnimationStore } from '../../src/ui/utils/autoLayout';

describe('useProjectStore & reportExporter', () => {
  beforeEach(() => {
    useProjectStore.getState().resetToSample();
  });

  it('supports undo/redo and marks mld.isStale on MCD edits until syncMldFromMcd()', () => {
    const store = useProjectStore.getState();
    const initialCount = store.project.mcd.entities.length;
    expect(store.project.mld.isStale).toBe(false);

    store.addMcdEntity('Fournisseur');
    expect(useProjectStore.getState().project.mcd.entities.length).toBe(initialCount + 1);
    expect(useProjectStore.getState().project.mld.isStale).toBe(true);
    expect(useProjectStore.getState().canUndo).toBe(true);

    useProjectStore.getState().undo();
    expect(useProjectStore.getState().project.mcd.entities.length).toBe(initialCount);
    expect(useProjectStore.getState().canRedo).toBe(true);

    useProjectStore.getState().redo();
    expect(useProjectStore.getState().project.mcd.entities.length).toBe(initialCount + 1);

    useProjectStore.getState().syncMldFromMcd();
    expect(useProjectStore.getState().project.mld.isStale).toBe(false);
    expect(useProjectStore.getState().project.mld.tables.some((t) => t.name === 'fournisseur')).toBe(true);
  });

  it('safely cleans up MCD links and inheritances when deleting an entity without crashing validator or MLD sync', () => {
    useProjectStore.getState().deleteMcdEntity('ent_client');
    const state = useProjectStore.getState();
    expect(state.project.mcd.entities.some((e) => e.id === 'ent_client')).toBe(false);
    expect(state.project.mcd.links.some((l) => l.entityId === 'ent_client')).toBe(false);
    expect(() => validateProject(state.project)).not.toThrow();
    expect(() => useProjectStore.getState().syncMldFromMcd()).not.toThrow();
  });

  it('imports SQL in replace-data mode while preserving MCC, MCT, and MOT', () => {
    const prevActors = useProjectStore.getState().project.mcc.actors.length;
    const prevTasks = useProjectStore.getState().project.mot.tasks.length;

    const result = useProjectStore.getState().importSql(
      'CREATE TABLE livre (id_livre INT PRIMARY KEY, titre VARCHAR(100) NOT NULL);',
      'replace-data'
    );
    expect(result.tableCount).toBe(1);
    const p = useProjectStore.getState().project;
    expect(p.mcd.entities.map((e) => e.code)).toEqual(['livre']);
    expect(p.mcc.actors.length).toBe(prevActors);
    expect(p.mot.tasks.length).toBe(prevTasks);
  });

  it('does not wipe existing project data when SQL import parses 0 tables', () => {
    const beforeEntities = useProjectStore.getState().project.mcd.entities.length;
    const res = useProjectStore.getState().importSql('-- empty or invalid sql', 'replace-data');
    expect(res.tableCount).toBe(0);
    expect(useProjectStore.getState().project.mcd.entities.length).toBe(beforeEntities);
  });

  it('exports Markdown and HTML documentation containing all Merise sections', () => {
    const project = useProjectStore.getState().project;
    const md = exportProjectMarkdown(project);
    expect(md).toContain('# Gestion de Commandes');
    expect(md).toContain('## 1. Dictionnaire des données');
    expect(md).toContain('## 2. Modèle Conceptuel de Données (MCD)');
    expect(md).toContain('## 3. Modèle Logique de Données (MLD)');
    expect(md).toContain('## 4. Script SQL (MPD');
    expect(md).toContain('## 5. Modèle Conceptuel de Communication (MCC)');
    expect(md).toContain('## 6. Modèle Conceptuel des Traitements (MCT)');
    expect(md).toContain('## 7. Modèle Organisationnel des Traitements (MOT)');

    const html = exportProjectHtml(project);
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('Gestion de Commandes');
  });

  it('supports deleteSelectedItem, duplicateSelectedItem, and nudgeSelectedItem', () => {
    const store = useProjectStore.getState();
    const id = store.addMcdEntity('Facture', { x: 100, y: 200 });
    expect(useProjectStore.getState().selectedItem).toEqual({ kind: 'mcd-entity', id });

    // Nudge
    useProjectStore.getState().nudgeSelectedItem(10, -5);
    expect(useProjectStore.getState().project.mcd.entities.find((e) => e.id === id)?.position).toEqual({ x: 110, y: 195 });

    // Duplicate
    useProjectStore.getState().duplicateSelectedItem();
    const dupSel = useProjectStore.getState().selectedItem;
    expect(dupSel?.kind).toBe('mcd-entity');
    expect(dupSel?.id).not.toBe(id);
    const dupEnt = useProjectStore.getState().project.mcd.entities.find((e) => e.id === dupSel!.id);
    expect(dupEnt?.position).toEqual({ x: 150, y: 235 });

    // Delete selected (the duplicate)
    useProjectStore.getState().deleteSelectedItem();
    expect(useProjectStore.getState().selectedItem).toBeNull();
    expect(useProjectStore.getState().project.mcd.entities.some((e) => e.id === dupSel!.id)).toBe(false);
  });

  it('supports quickAddAttributeToMcdAssociation with automatic dictionary creation and deduplication', () => {
    const store = useProjectStore.getState();
    const assocId = store.addMcdAssociation('Evaluer');

    store.quickAddAttributeToMcdAssociation(assocId, 'Note finale', 'INT');
    store.quickAddAttributeToMcdAssociation(assocId, 'note_finale', 'INT');

    const state = useProjectStore.getState();
    const assoc = state.project.mcd.associations.find((a) => a.id === assocId);
    const dictEntry = state.project.dictionary.find((d) => d.code === 'note_finale');

    expect(dictEntry).toBeDefined();
    expect(dictEntry?.logicalType).toBe('INT');
    expect(assoc?.attributes).toHaveLength(1);
    expect(assoc?.attributes[0].dictionaryId).toBe(dictEntry?.id);
    expect(state.project.mld.isStale).toBe(true);
  });

  it('places newly created canvas elements at the center of the current viewport with anti-overlap cascade', () => {
    const unregister = registerViewportCenter('mcd', () => ({ x: 800, y: 600 }));
    try {
      const store = useProjectStore.getState();
      const firstId = store.addMcdEntity('CentreA');
      const secondId = store.addMcdEntity('CentreB');
      const assocId = store.addMcdAssociation('Relier');

      const state = useProjectStore.getState();
      const first = state.project.mcd.entities.find((e) => e.id === firstId);
      const second = state.project.mcd.entities.find((e) => e.id === secondId);
      const assoc = state.project.mcd.associations.find((a) => a.id === assocId);

      // Entity width=180, height=90 -> centered at (800 - 90, 600 - 45) = (710, 555)
      expect(first?.position).toEqual({ x: 710, y: 555 });
      // Second entity at same viewport center cascades by (+28, +28)
      expect(second?.position).toEqual({ x: 738, y: 583 });
      // Association width=130, height=48 -> centered at (800 - 65, 600 - 24) = (735, 576) -> overlaps second (738, 583), cascades to (763, 604)
      expect(assoc?.position).toEqual({ x: 763, y: 604 });
    } finally {
      unregister();
    }
  });

  it('auto-creates a centered association and two links when connecting two entities directly (with single-step undo)', () => {
    const store = useProjectStore.getState();
    const entA = store.addMcdEntity('Auteur', { x: 100, y: 200 });
    const entB = store.addMcdEntity('Livre', { x: 500, y: 200 });
    const prevAssocCount = useProjectStore.getState().project.mcd.associations.length;
    const prevLinkCount = useProjectStore.getState().project.mcd.links.length;

    const assocId = useProjectStore.getState().connectMcdEntitiesWithAssociation(entA, entB, 'right', 'left');
    expect(assocId).toBeTruthy();

    const after = useProjectStore.getState();
    const assoc = after.project.mcd.associations.find((a) => a.id === assocId);
    expect(assoc).toBeDefined();
    // Midpoint of centers: x = ((100+90)+(500+90))/2 - 65 = 325, y = ((200+45)+(200+45))/2 - 24 = 221
    expect(assoc?.position).toEqual({ x: 325, y: 221 });
    expect(after.selectedItem).toEqual({ kind: 'mcd-association', id: assocId });

    const createdLinks = after.project.mcd.links.filter((l) => l.associationId === assocId);
    expect(createdLinks).toHaveLength(2);
    expect(createdLinks.map((l) => l.entityId)).toEqual([entA, entB]);
    expect(createdLinks[0].entityHandle).toBe('right');
    expect(createdLinks[1].entityHandle).toBe('left');

    // Single undo removes both the association and both links
    useProjectStore.getState().undo();
    const undone = useProjectStore.getState();
    expect(undone.project.mcd.associations).toHaveLength(prevAssocCount);
    expect(undone.project.mcd.links).toHaveLength(prevLinkCount);
  });

  it('commits applyViewLayout in a single history step supporting 1-step undo and redo', () => {
    const store = useProjectStore.getState();
    const entA = store.addMcdEntity('Client', { x: 10, y: 20 });
    const entB = store.addMcdEntity('Commande', { x: 30, y: 40 });

    useProjectStore.getState().applyViewLayout('mcd', {
      [entA]: { x: 400, y: 500 },
      [entB]: { x: 800, y: 500 },
    });

    let cur = useProjectStore.getState();
    expect(cur.project.mcd.entities.find((e) => e.id === entA)?.position).toEqual({ x: 400, y: 500 });
    expect(cur.project.mcd.entities.find((e) => e.id === entB)?.position).toEqual({ x: 800, y: 500 });

    // Single undo restores both entities at once
    cur.undo();
    cur = useProjectStore.getState();
    expect(cur.project.mcd.entities.find((e) => e.id === entA)?.position).toEqual({ x: 10, y: 20 });
    expect(cur.project.mcd.entities.find((e) => e.id === entB)?.position).toEqual({ x: 30, y: 40 });
    expect(cur.canRedo).toBe(true);

    // Single redo reapplies both positions at once
    cur.redo();
    cur = useProjectStore.getState();
    expect(cur.project.mcd.entities.find((e) => e.id === entA)?.position).toEqual({ x: 400, y: 500 });
    expect(cur.project.mcd.entities.find((e) => e.id === entB)?.position).toEqual({ x: 800, y: 500 });
  });

  it('cancels any running layout animation when a remote project update arrives', () => {
    useLayoutAnimationStore.setState({
      positionsByView: { mcd: { ent_1: { x: 123, y: 456 } } },
      animatingView: 'mcd',
    });
    expect(useLayoutAnimationStore.getState().animatingView).toBe('mcd');

    const snapshot = JSON.parse(JSON.stringify(useProjectStore.getState().project));
    useProjectStore.getState().applyRemoteProject(snapshot);

    expect(useLayoutAnimationStore.getState().animatingView).toBeNull();
    expect(useLayoutAnimationStore.getState().positionsByView.mcd).toBeUndefined();
  });

  it('toggles node pinned state with undo/redo support', () => {
    const store = useProjectStore.getState();
    const entId = store.addMcdEntity('Fixe', { x: 200, y: 300 });

    expect(useProjectStore.getState().project.mcd.entities.find((e) => e.id === entId)?.pinned).toBeFalsy();

    useProjectStore.getState().toggleNodePinned('mcd-entity', entId);
    expect(useProjectStore.getState().project.mcd.entities.find((e) => e.id === entId)?.pinned).toBe(true);

    useProjectStore.getState().undo();
    expect(useProjectStore.getState().project.mcd.entities.find((e) => e.id === entId)?.pinned).toBeFalsy();

    useProjectStore.getState().redo();
    expect(useProjectStore.getState().project.mcd.entities.find((e) => e.id === entId)?.pinned).toBe(true);
  });

  it('coalesces multi-frame node dragging into a single undo/redo step', () => {
    vi.useFakeTimers();
    try {
      const store = useProjectStore.getState();
      const entId = store.addMcdEntity('Draggable', { x: 100, y: 200 });
      const historyBeforeDrag = useProjectStore.getState().past.length;

      // Simulate 60Hz drag frames across multiple frames (< 400ms apart)
      useProjectStore.getState().applyMcdPositions({ [entId]: { x: 120, y: 215 } });
      vi.advanceTimersByTime(16);
      useProjectStore.getState().applyMcdPositions({ [entId]: { x: 180, y: 260 } });
      vi.advanceTimersByTime(16);
      useProjectStore.getState().applyMcdPositions({ [entId]: { x: 340, y: 420 } });

      let cur = useProjectStore.getState();
      expect(cur.past.length).toBe(historyBeforeDrag + 1);
      expect(cur.project.mcd.entities.find((e) => e.id === entId)?.position).toEqual({ x: 340, y: 420 });

      // Single undo restores pre-drag position (100, 200)
      cur.undo();
      cur = useProjectStore.getState();
      expect(cur.project.mcd.entities.find((e) => e.id === entId)?.position).toEqual({ x: 100, y: 200 });
      expect(cur.canRedo).toBe(true);

      // Single redo reapplies final drag position (340, 420)
      cur.redo();
      cur = useProjectStore.getState();
      expect(cur.project.mcd.entities.find((e) => e.id === entId)?.position).toEqual({ x: 340, y: 420 });

      // After > 400ms pause, a new drag gesture records a new undo step
      vi.advanceTimersByTime(500);
      useProjectStore.getState().applyMcdPositions({ [entId]: { x: 500, y: 600 } });
      expect(useProjectStore.getState().past.length).toBe(historyBeforeDrag + 2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('coalesces rapid consecutive updateMcdEntity keystrokes into 1 undo step', () => {
    vi.useFakeTimers();
    try {
      const store = useProjectStore.getState();
      const entA = store.addMcdEntity('Init', { x: 50, y: 50 });
      const entB = store.addMcdEntity('Autre', { x: 250, y: 50 });
      const baseHistoryLen = useProjectStore.getState().past.length;

      // Rapid keystrokes on entA within 500ms window
      useProjectStore.getState().updateMcdEntity(entA, { name: 'C' });
      vi.advanceTimersByTime(60);
      useProjectStore.getState().updateMcdEntity(entA, { name: 'Cl' });
      vi.advanceTimersByTime(60);
      useProjectStore.getState().updateMcdEntity(entA, { name: 'Cli' });
      vi.advanceTimersByTime(60);
      useProjectStore.getState().updateMcdEntity(entA, { name: 'ClientVIP' });

      expect(useProjectStore.getState().past.length).toBe(baseHistoryLen + 1);
      expect(useProjectStore.getState().project.mcd.entities.find((e) => e.id === entA)?.name).toBe('ClientVIP');

      // Editing a different entity creates a distinct undo step immediately
      useProjectStore.getState().updateMcdEntity(entB, { name: 'AutreModifie' });
      expect(useProjectStore.getState().past.length).toBe(baseHistoryLen + 2);

      // First undo reverts entB
      useProjectStore.getState().undo();
      expect(useProjectStore.getState().project.mcd.entities.find((e) => e.id === entB)?.name).toBe('Autre');
      expect(useProjectStore.getState().project.mcd.entities.find((e) => e.id === entA)?.name).toBe('ClientVIP');

      // Second undo reverts all coalesced keystrokes on entA back to 'Init' in 1 step
      useProjectStore.getState().undo();
      expect(useProjectStore.getState().project.mcd.entities.find((e) => e.id === entA)?.name).toBe('Init');
    } finally {
      vi.useRealTimers();
    }
  });

  it('preserves remote teammates concurrent additions when performing selective collaborative undo and redo', () => {
    const store = useProjectStore.getState();
    const entAId = store.addMcdEntity('EntiteA', { x: 100, y: 100 });
    expect(useProjectStore.getState().project.mcd.entities.some((e) => e.id === entAId)).toBe(true);

    // Simulate a remote collaborator concurrently adding EntiteTeammate
    const remoteSnapshot = JSON.parse(JSON.stringify(useProjectStore.getState().project));
    remoteSnapshot.dictionary.push({
      id: 'dict_teammate_pk',
      code: 'id_entite_teammate',
      label: 'Identifiant EntiteTeammate',
      logicalType: 'INT',
      nullable: false,
      domain: 'Identifiant',
    });
    remoteSnapshot.mcd.entities.push({
      id: 'ent_teammate',
      name: 'EntiteTeammate',
      code: 'entite_teammate',
      position: { x: 420, y: 180 },
      attributes: [{ dictionaryId: 'dict_teammate_pk', isIdentifier: true }],
      color: '#10b981',
    });
    useProjectStore.getState().applyRemoteProject(remoteSnapshot);

    expect(useProjectStore.getState().project.mcd.entities.some((e) => e.id === 'ent_teammate')).toBe(true);

    // User A calls undo() -> EntiteA is removed while EntiteTeammate is preserved!
    useProjectStore.getState().undo();
    let afterUndo = useProjectStore.getState();
    expect(afterUndo.project.mcd.entities.some((e) => e.id === entAId)).toBe(false);
    expect(afterUndo.project.mcd.entities.some((e) => e.id === 'ent_teammate')).toBe(true);
    expect(afterUndo.project.dictionary.some((d) => d.id === 'dict_teammate_pk')).toBe(true);

    // User A calls redo() -> EntiteA is restored while EntiteTeammate remains preserved!
    useProjectStore.getState().redo();
    afterUndo = useProjectStore.getState();
    expect(afterUndo.project.mcd.entities.some((e) => e.id === entAId)).toBe(true);
    expect(afterUndo.project.mcd.entities.some((e) => e.id === 'ent_teammate')).toBe(true);
  });

  it('cascades deletion of MOT tasks when deleteMotWorkstation or deleteMotPhase is called', () => {
    const store = useProjectStore.getState();
    const ws1 = store.addMotWorkstation('Comptabilité');
    const ws2 = store.addMotWorkstation('Logistique');
    const ph1 = store.addMotPhase('J+1');
    const ph2 = store.addMotPhase('J+2');

    const taskWs1Ph1 = store.addMotTask(ph1, ws1, 'Facturer');
    const taskWs2Ph1 = store.addMotTask(ph1, ws2, 'Préparer colis');
    const taskWs2Ph2 = store.addMotTask(ph2, ws2, 'Expédier colis');

    // Select taskWs1Ph1 and delete workstation ws1 -> taskWs1Ph1 is removed & selection cleared
    useProjectStore.getState().setSelectedItem({ kind: 'mot-task', id: taskWs1Ph1 });
    useProjectStore.getState().deleteMotWorkstation(ws1);

    let state = useProjectStore.getState();
    expect(state.project.mot.workstations.some((w) => w.id === ws1)).toBe(false);
    expect(state.project.mot.tasks.some((t) => t.id === taskWs1Ph1)).toBe(false);
    expect(state.project.mot.tasks.some((t) => t.id === taskWs2Ph1)).toBe(true);
    expect(state.selectedItem).toBeNull();

    // Select taskWs2Ph1 and delete phase ph1 -> taskWs2Ph1 is removed & selection cleared, taskWs2Ph2 kept
    useProjectStore.getState().setSelectedItem({ kind: 'mot-task', id: taskWs2Ph1 });
    useProjectStore.getState().deleteMotPhase(ph1);

    state = useProjectStore.getState();
    expect(state.project.mot.phases.some((p) => p.id === ph1)).toBe(false);
    expect(state.project.mot.tasks.some((t) => t.id === taskWs2Ph1)).toBe(false);
    expect(state.project.mot.tasks.some((t) => t.id === taskWs2Ph2)).toBe(true);
    expect(state.selectedItem).toBeNull();

    // Undo restores phase ph1 and its cascaded taskWs2Ph1
    useProjectStore.getState().undo();
    state = useProjectStore.getState();
    expect(state.project.mot.phases.some((p) => p.id === ph1)).toBe(true);
    expect(state.project.mot.tasks.some((t) => t.id === taskWs2Ph1)).toBe(true);
  });

  it('immediately persists the first edit on a brand-new project and debounces subsequent 60Hz drag frames', () => {
    vi.useFakeTimers();
    const saveSpy = vi.spyOn(projectLibrary, 'saveProjectToLibrary');
    try {
      expect(useProjectStore.getState().isPersisted).toBe(false);

      // First edit immediately saves once so the project registers in saved projects
      const entId = useProjectStore.getState().addMcdEntity('PerfTest', { x: 10, y: 10 });
      expect(useProjectStore.getState().isPersisted).toBe(true);
      expect(saveSpy).toHaveBeenCalledTimes(1);

      // 20 drag frames at 60Hz (16ms apart = 320ms total < 350ms debounce)
      for (let i = 1; i <= 20; i++) {
        useProjectStore.getState().applyMcdPositions({ [entId]: { x: 10 + i * 5, y: 10 + i * 5 } });
        vi.advanceTimersByTime(16);
      }

      // Still no synchronous save spam during the 60Hz drag burst
      expect(saveSpy).toHaveBeenCalledTimes(1);

      // After debounce settles (350ms), saves once with the final dragged position
      vi.advanceTimersByTime(400);
      expect(saveSpy).toHaveBeenCalledTimes(2);
      const lastSaved = saveSpy.mock.calls[1][0];
      expect(lastSaved.mcd.entities.find((e) => e.id === entId)?.position).toEqual({ x: 110, y: 110 });
    } finally {
      saveSpy.mockRestore();
      vi.useRealTimers();
    }
  });
});
