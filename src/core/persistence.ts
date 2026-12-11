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

  return { ok: true, project: parsed as MeriseProject };
}
