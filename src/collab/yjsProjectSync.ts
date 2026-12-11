import * as Y from 'yjs';
import type {
  DataDictionaryEntry,
  MccActor,
  MccFlow,
  McdAssociation,
  McdConstraint,
  McdEntity,
  McdInheritance,
  McdLink,
  McdNote,
  MctEvent,
  MctOperation,
  MctSync,
  MeriseProject,
  MldTable,
  MotPhase,
  MotTask,
  MotWorkstation,
} from '../core/types';

function syncCollection<T extends { id: string }>(ymap: Y.Map<string>, items: T[]) {
  const nextIds = new Set<string>();
  for (const item of items) {
    nextIds.add(item.id);
    const serialized = JSON.stringify(item);
    if (ymap.get(item.id) !== serialized) {
      ymap.set(item.id, serialized);
    }
  }
  for (const existingId of Array.from(ymap.keys())) {
    if (!nextIds.has(existingId)) {
      ymap.delete(existingId);
    }
  }
}

function readCollection<T>(ymap: Y.Map<string>): T[] {
  const result: T[] = [];
  ymap.forEach((raw) => {
    try {
      result.push(JSON.parse(raw) as T);
    } catch {
      // Ignore malformed entry
    }
  });
  return result;
}

function setMetaIfChanged(meta: Y.Map<string>, key: string, value: unknown) {
  const serialized = JSON.stringify(value);
  if (meta.get(key) !== serialized) {
    meta.set(key, serialized);
  }
}

export function syncProjectToYDoc(doc: Y.Doc, project: MeriseProject, origin = 'local') {
  doc.transact(() => {
    const meta = doc.getMap<string>('meta');
    setMetaIfChanged(meta, 'metadata', project.metadata);
    setMetaIfChanged(meta, 'mldMeta', {
      lastGeneratedAt: project.mld.lastGeneratedAt,
      isStale: project.mld.isStale,
      manualOverrides: project.mld.manualOverrides,
    });
    setMetaIfChanged(meta, 'mpd', project.mpd);

    syncCollection(doc.getMap<string>('dictionary'), project.dictionary);
    syncCollection(doc.getMap<string>('mcd_entities'), project.mcd.entities);
    syncCollection(doc.getMap<string>('mcd_associations'), project.mcd.associations);
    syncCollection(doc.getMap<string>('mcd_links'), project.mcd.links);
    syncCollection(doc.getMap<string>('mcd_inheritances'), project.mcd.inheritances);
    syncCollection(doc.getMap<string>('mcd_constraints'), project.mcd.constraints);
    syncCollection(doc.getMap<string>('mcd_notes'), project.mcd.notes);
    syncCollection(doc.getMap<string>('mld_tables'), project.mld.tables);
    syncCollection(doc.getMap<string>('mcc_actors'), project.mcc.actors);
    syncCollection(doc.getMap<string>('mcc_flows'), project.mcc.flows);
    syncCollection(doc.getMap<string>('mct_events'), project.mct.events);
    syncCollection(doc.getMap<string>('mct_syncs'), project.mct.syncs);
    syncCollection(doc.getMap<string>('mct_operations'), project.mct.operations);
    syncCollection(doc.getMap<string>('mot_workstations'), project.mot.workstations);
    syncCollection(doc.getMap<string>('mot_phases'), project.mot.phases);
    syncCollection(doc.getMap<string>('mot_tasks'), project.mot.tasks);
  }, origin);
}

export function readProjectFromYDoc(doc: Y.Doc): MeriseProject | null {
  const meta = doc.getMap<string>('meta');
  const rawMetadata = meta.get('metadata');
  if (!rawMetadata) return null;

  try {
    const metadata = JSON.parse(rawMetadata);
    const mldMeta = meta.get('mldMeta')
      ? JSON.parse(meta.get('mldMeta')!)
      : { isStale: false, manualOverrides: {} };
    const mpd = meta.get('mpd')
      ? JSON.parse(meta.get('mpd')!)
      : {
          dialect: 'postgresql',
          options: {
            includeDropStatements: false,
            includeComments: true,
            quoteIdentifiers: false,
            namingConvention: 'snake_case',
          },
          tableOptions: {},
        };

    const workstations = readCollection<MotWorkstation>(doc.getMap<string>('mot_workstations')).sort(
      (a, b) => a.order - b.order
    );
    const phases = readCollection<MotPhase>(doc.getMap<string>('mot_phases')).sort((a, b) => a.order - b.order);

    return {
      schemaVersion: 1,
      metadata,
      dictionary: readCollection<DataDictionaryEntry>(doc.getMap<string>('dictionary')),
      mcd: {
        entities: readCollection<McdEntity>(doc.getMap<string>('mcd_entities')),
        associations: readCollection<McdAssociation>(doc.getMap<string>('mcd_associations')),
        links: readCollection<McdLink>(doc.getMap<string>('mcd_links')),
        inheritances: readCollection<McdInheritance>(doc.getMap<string>('mcd_inheritances')),
        constraints: readCollection<McdConstraint>(doc.getMap<string>('mcd_constraints')),
        notes: readCollection<McdNote>(doc.getMap<string>('mcd_notes')),
      },
      mld: {
        tables: readCollection<MldTable>(doc.getMap<string>('mld_tables')),
        lastGeneratedAt: mldMeta.lastGeneratedAt,
        isStale: Boolean(mldMeta.isStale),
        manualOverrides: mldMeta.manualOverrides ?? {},
      },
      mpd,
      mcc: {
        actors: readCollection<MccActor>(doc.getMap<string>('mcc_actors')),
        flows: readCollection<MccFlow>(doc.getMap<string>('mcc_flows')),
      },
      mct: {
        events: readCollection<MctEvent>(doc.getMap<string>('mct_events')),
        syncs: readCollection<MctSync>(doc.getMap<string>('mct_syncs')),
        operations: readCollection<MctOperation>(doc.getMap<string>('mct_operations')),
      },
      mot: {
        workstations,
        phases,
        tasks: readCollection<MotTask>(doc.getMap<string>('mot_tasks')),
      },
    };
  } catch {
    return null;
  }
}

export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}
