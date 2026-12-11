import type { MeriseProject } from './types';

export function createId(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function createEmptyProject(name = 'Nouveau projet Merise'): MeriseProject {
  const now = new Date().toISOString();
  return {
    schemaVersion: 1,
    metadata: {
      id: createId('proj'),
      name,
      description: '',
      author: '',
      createdAt: now,
      updatedAt: now,
    },
    dictionary: [],
    mcd: {
      entities: [],
      associations: [],
      links: [],
      inheritances: [],
      constraints: [],
      notes: [],
    },
    mld: {
      tables: [],
      isStale: false,
      manualOverrides: {},
    },
    mpd: {
      dialect: 'postgresql',
      options: {
        includeDropStatements: false,
        includeComments: true,
        quoteIdentifiers: false,
        namingConvention: 'snake_case',
      },
      tableOptions: {},
    },
    mcc: {
      actors: [],
      flows: [],
    },
    mct: {
      events: [],
      syncs: [],
      operations: [],
    },
    mot: {
      workstations: [],
      phases: [],
      tasks: [],
    },
  };
}

export function serializeProject(project: MeriseProject): string {
  return JSON.stringify(project, null, 2);
}

const REQUIRED_SECTIONS = [
  'metadata',
  'dictionary',
  'mcd',
  'mld',
  'mpd',
  'mcc',
  'mct',
  'mot',
] as const;

export function parseProjectJson(
  raw: string
): { ok: true; project: MeriseProject } | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {
      ok: false,
      error: 'Fichier JSON invalide : impossible de lire le contenu du projet.',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      error: 'Format de projet invalide : un objet JSON est attendu.',
    };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.schemaVersion !== 1) {
    return {
      ok: false,
      error: `Version de schéma non prise en charge (${String(obj.schemaVersion)}). Version attendue : 1.`,
    };
  }

  const missing = REQUIRED_SECTIONS.filter((k) => !(k in obj) || obj[k] == null);
  if (missing.length > 0) {
    return {
      ok: false,
      error: `Projet incomplet : sections manquantes (${missing.join(', ')}).`,
    };
  }

  if (!Array.isArray(obj.dictionary)) {
    return {
      ok: false,
      error: 'Projet invalide : le dictionnaire des données doit être une liste.',
    };
  }

  const isObj = (v: unknown): v is Record<string, unknown> =>
    Boolean(v) && typeof v === 'object' && !Array.isArray(v);
  const checkArrays = (sectionName: string, section: unknown, keys: string[]): string | null => {
    if (!isObj(section)) return `Section « ${sectionName} » invalide.`;
    for (const k of keys) {
      if (!Array.isArray(section[k])) {
        return `Projet corrompu : « ${sectionName}.${k} » doit être une liste.`;
      }
    }
    return null;
  };

  if (!isObj(obj.metadata) || typeof obj.metadata.name !== 'string') {
    return { ok: false, error: 'Projet invalide : métadonnées incomplètes (metadata.name manquant).' };
  }

  const sectionError =
    checkArrays('mcd', obj.mcd, ['entities', 'associations', 'links', 'inheritances', 'constraints', 'notes']) ??
    checkArrays('mld', obj.mld, ['tables']) ??
    checkArrays('mcc', obj.mcc, ['actors', 'flows']) ??
    checkArrays('mct', obj.mct, ['events', 'syncs', 'operations']) ??
    checkArrays('mot', obj.mot, ['workstations', 'phases', 'tasks']);

  if (sectionError) {
    return { ok: false, error: sectionError };
  }

  if (!isObj((obj.mld as Record<string, unknown>).manualOverrides)) {
    return { ok: false, error: 'Projet corrompu : « mld.manualOverrides » est invalide.' };
  }
  if (!isObj(obj.mpd) || !isObj((obj.mpd as Record<string, unknown>).options) || !isObj((obj.mpd as Record<string, unknown>).tableOptions)) {
    return { ok: false, error: 'Projet corrompu : « mpd.options » ou « mpd.tableOptions » manquant.' };
  }

  return { ok: true, project: parsed as MeriseProject };
}
