import { describe, it, expect } from 'vitest';
import * as Y from 'yjs';
import { createSampleProject } from '../../src/core/sampleProject';
import {
  base64ToUint8,
  readProjectFromYDoc,
  syncProjectToYDoc,
  uint8ToBase64,
} from '../../src/collab/yjsProjectSync';

describe('Yjs CRDT project sync', () => {
  it('round-trips a full MeriseProject through Y.Doc and base64 encoding', () => {
    const project = createSampleProject();
    const docA = new Y.Doc();
    syncProjectToYDoc(docA, project);

    const encoded = uint8ToBase64(Y.encodeStateAsUpdate(docA));
    const docB = new Y.Doc();
    Y.applyUpdate(docB, base64ToUint8(encoded));

    const restored = readProjectFromYDoc(docB);
    expect(restored).not.toBeNull();
    expect(restored!.metadata.name).toBe(project.metadata.name);
    expect(restored!.mcd.entities.length).toBe(project.mcd.entities.length);
    expect(restored!.mcd.associations.length).toBe(project.mcd.associations.length);
    expect(restored!.mcd.links.length).toBe(project.mcd.links.length);
    expect(restored!.mld.tables.length).toBe(project.mld.tables.length);
  });

  it('merges concurrent edits from two peers without losing either change', () => {
    const base = createSampleProject();
    const docA = new Y.Doc();
    const docB = new Y.Doc();

    // Initial sync
    syncProjectToYDoc(docA, base);
    Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));

    // Peer A moves entity 0 and renames it
    const projA = readProjectFromYDoc(docA)!;
    const ent0Id = projA.mcd.entities[0].id;
    projA.mcd.entities[0] = {
      ...projA.mcd.entities[0],
      name: 'ClientVIP',
      position: { x: 999, y: 555 },
    };
    syncProjectToYDoc(docA, projA);

    // Peer B concurrently adds a brand new entity
    const projB = readProjectFromYDoc(docB)!;
    projB.mcd.entities.push({
      id: 'ent_facture_new',
      name: 'Facture',
      code: 'facture',
      position: { x: 400, y: 300 },
      attributes: [],
    });
    syncProjectToYDoc(docB, projB);

    // Exchange updates in both directions
    const updateFromA = Y.encodeStateAsUpdate(docA);
    const updateFromB = Y.encodeStateAsUpdate(docB);
    Y.applyUpdate(docB, updateFromA);
    Y.applyUpdate(docA, updateFromB);

    const mergedA = readProjectFromYDoc(docA)!;
    const mergedB = readProjectFromYDoc(docB)!;

    expect(mergedA.mcd.entities.find((e) => e.id === ent0Id)?.name).toBe('ClientVIP');
    expect(mergedA.mcd.entities.find((e) => e.id === ent0Id)?.position).toEqual({ x: 999, y: 555 });
    expect(mergedA.mcd.entities.find((e) => e.id === 'ent_facture_new')?.name).toBe('Facture');

    expect(mergedB.mcd.entities.find((e) => e.id === ent0Id)?.name).toBe('ClientVIP');
    expect(mergedB.mcd.entities.find((e) => e.id === 'ent_facture_new')?.name).toBe('Facture');
  });

  it('returns null when reading an empty Y.Doc', () => {
    const emptyDoc = new Y.Doc();
    expect(readProjectFromYDoc(emptyDoc)).toBeNull();
  });

  it('round-trips the optional pinned field across views through Y.Doc', () => {
    const project = createSampleProject();
    project.mcd.entities[0].pinned = true;
    project.mld.tables[0].pinned = true;
    project.mcc.actors[0].pinned = true;
    project.mct.events[0].pinned = true;

    const docA = new Y.Doc();
    syncProjectToYDoc(docA, project);

    const docB = new Y.Doc();
    Y.applyUpdate(docB, Y.encodeStateAsUpdate(docA));
    const restored = readProjectFromYDoc(docB)!;

    expect(restored.mcd.entities.find((e) => e.id === project.mcd.entities[0].id)?.pinned).toBe(true);
    expect(restored.mld.tables.find((t) => t.id === project.mld.tables[0].id)?.pinned).toBe(true);
    expect(restored.mcc.actors.find((a) => a.id === project.mcc.actors[0].id)?.pinned).toBe(true);
    expect(restored.mct.events.find((e) => e.id === project.mct.events[0].id)?.pinned).toBe(true);
    // Unpinned nodes remain undefined/falsy
    expect(restored.mcd.entities.find((e) => e.id === project.mcd.entities[1].id)?.pinned).toBeFalsy();
  });
});
