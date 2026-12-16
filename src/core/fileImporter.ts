import { parseProjectJson } from './persistence';
import type { MeriseProject } from './types';

export type ImportedProjectResult =
  | { ok: true; project: MeriseProject; targetView?: 'mcd' | 'mld' }
  | { ok: false; message: string };

export async function importProjectFile(file: File): Promise<ImportedProjectResult> {
  const lower = file.name.toLowerCase();

  try {
    if (lower.endsWith('.mcd') || lower.endsWith('.mcd.bak')) {
      const { importWinDesignMcd } = await import('./winDesignCodec');
      const buffer = await file.arrayBuffer();
      const project = importWinDesignMcd(new Uint8Array(buffer), file.name);
      return { ok: true, project, targetView: 'mcd' };
    }

    if (lower.endsWith('.mlr') || lower.endsWith('.mlr.bak')) {
      const { importWinDesignMlr } = await import('./winDesignCodec');
      const buffer = await file.arrayBuffer();
      const project = importWinDesignMlr(new Uint8Array(buffer), file.name);
      return { ok: true, project, targetView: 'mld' };
    }

    if (lower.endsWith('.ws') || lower.endsWith('.ws.bak')) {
      const { parseWinDesignWorkspace } = await import('./winDesignCodec');
      const text = await file.text();
      const ws = parseWinDesignWorkspace(text);
      const list = ws.files.map((f) => `• ${f.label} (${f.filename})`).join('\n');
      return {
        ok: false,
        message: `Workspace Win'Design « ${ws.name} » détecté :\n${list || '(vide)'}\n\nOuvre directement l'un des fichiers .mcd ou .mlr listés ci-dessus pour charger le modèle.`,
      };
    }

    const text = await file.text();
    const res = parseProjectJson(text);
    if (!res.ok) {
      return { ok: false, message: res.error };
    }
    return { ok: true, project: res.project };
  } catch (err) {
    return {
      ok: false,
      message: `Erreur lors de l'import du fichier : ${(err as Error).message}`,
    };
  }
}
