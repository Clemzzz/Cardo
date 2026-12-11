import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  FilePlus2,
  FolderOpen,
  HardDrive,
  Moon,
  Pencil,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { createId } from '../../core/persistence';
import { importProjectFile } from '../../core/fileImporter';
import {
  deleteSavedProject,
  formatRelativeDateFr,
  renameSavedProject,
  saveProjectToLibrary,
  useSavedProjects,
  type SavedProjectSummary,
} from '../../core/projectLibrary';
import { handleSpaNavigation, navigate } from '../../router';
import { useTheme } from '../theme';

function ProjectMiniPreview({
  project,
  isDark,
}: {
  project: SavedProjectSummary;
  isDark: boolean;
}) {
  if (project.previewNodes.length === 0) {
    return (
      <div
        className={`cardo-dot-grid flex h-28 w-full sm:w-52 shrink-0 items-center justify-center rounded-lg border text-[11px] ${
          isDark
            ? 'border-[#27272A] text-[#71717A]'
            : 'border-[#E2E8F0] text-[#94A3B8]'
        }`}
        aria-hidden="true"
      >
        Schéma vide
      </div>
    );
  }

  const visibleNodes = project.previewNodes.slice(0, 6);
  const totalCount = project.entityCount + project.associationCount;
  const remaining = Math.max(0, totalCount - visibleNodes.length);

  return (
    <div
      className={`cardo-dot-grid flex h-28 w-full sm:w-52 shrink-0 flex-wrap items-center justify-center content-center gap-1.5 overflow-hidden rounded-lg border p-2.5 ${
        isDark ? 'border-[#27272A]' : 'border-[#E2E8F0]'
      }`}
      aria-hidden="true"
    >
      {visibleNodes.map((node, idx) => (
        <span
          key={`${node.kind}-${node.name}-${idx}`}
          className={`max-w-[92px] truncate px-2 py-0.5 text-[10px] font-medium border ${
            node.kind === 'association'
              ? isDark
                ? 'rounded-full border-[#3F3F46] bg-[#18181B] text-[#CBD5E1]'
                : 'rounded-full border-[#94A3B8] bg-white text-[#334155]'
              : isDark
                ? 'rounded-md border-[#3B82F6]/70 bg-[#18181B] text-[#F8FAFC]'
                : 'rounded-md border-[#2563EB]/60 bg-white text-[#0F172A]'
          }`}
        >
          {node.name}
        </span>
      ))}
      {remaining > 0 && (
        <span
          className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
            isDark ? 'bg-[#27272A] text-[#94A3B8]' : 'bg-[#F1F5F9] text-[#64748B]'
          }`}
        >
          +{remaining}
        </span>
      )}
    </div>
  );
}

function formatCounts(project: SavedProjectSummary): string {
  const parts: string[] = [];
  if (project.entityCount > 0) {
    parts.push(`${project.entityCount} entité${project.entityCount > 1 ? 's' : ''}`);
  }
  if (project.associationCount > 0) {
    parts.push(`${project.associationCount} association${project.associationCount > 1 ? 's' : ''}`);
  }
  if (project.tableCount > 0) {
    parts.push(`${project.tableCount} table${project.tableCount > 1 ? 's' : ''}`);
  }
  return parts.length > 0 ? parts.join(' · ') : 'Projet vide';
}

export default function StartPage() {
  const { isDark, toggleTheme } = useTheme();
  const projects = useSavedProjects();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<SavedProjectSummary | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  // Redirect directly to a blank editor when no saved project exists
  useEffect(() => {
    if (projects.length === 0) {
      navigate('/editor?new=1', { replace: true });
    }
  }, [projects.length]);

  useEffect(() => {
    if (!confirmDelete) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmDelete(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmDelete]);

  if (projects.length === 0) {
    return null;
  }

  const latest = projects[0];
  const otherProjects = projects.slice(1);

  const focusRing =
    'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 ' +
    (isDark ? 'focus-visible:ring-offset-[#0F1117]' : 'focus-visible:ring-offset-[#F8FAFC]');

  const cardSurface = isDark
    ? 'bg-[#18181B] border-[#27272A]'
    : 'bg-white border-[#E2E8F0]';

  const cardInteractive = `${cardSurface} hover:border-[#2563EB]/60 transition-colors`;
  const mutedText = isDark ? 'text-[#94A3B8]' : 'text-[#64748B]';
  const secondaryText = isDark ? 'text-[#CBD5E1]' : 'text-[#475569]';

  const iconBtnCls = `p-2 rounded-lg transition cursor-pointer ${
    isDark
      ? 'text-[#94A3B8] hover:bg-white/10 hover:text-white'
      : 'text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
  } ${focusRing}`;

  const openProject = (id: string) => {
    navigate(`/editor?project=${encodeURIComponent(id)}`);
  };

  const startRename = (project: SavedProjectSummary) => {
    setRenamingId(project.id);
    setRenameValue(project.name);
  };

  const commitRename = () => {
    if (renamingId && renameValue.trim()) {
      renameSavedProject(renamingId, renameValue.trim());
    }
    setRenamingId(null);
    setRenameValue('');
  };

  const cancelRename = () => {
    setRenamingId(null);
    setRenameValue('');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setImportError(null);
    const res = await importProjectFile(file);
    if (!res.ok) {
      setImportError(res.message);
      return;
    }

    const imported = {
      ...res.project,
      metadata: {
        ...res.project.metadata,
        id:
          !res.project.metadata.id || res.project.metadata.id === 'proj_gestion_commandes'
            ? createId('proj')
            : res.project.metadata.id,
        updatedAt: new Date().toISOString(),
      },
    };

    const saved = saveProjectToLibrary(imported);
    if (!saved.ok) {
      setImportError(saved.error ?? "Impossible d'enregistrer le fichier importé.");
      return;
    }

    const viewSuffix = res.targetView ? `&view=${res.targetView}` : '';
    navigate(`/editor?project=${encodeURIComponent(imported.metadata.id)}${viewSuffix}`);
  };

  return (
    <div
      className={`min-h-screen cardo-dot-grid flex flex-col ${
        isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'
      }`}
    >
      {/* Top Bar */}
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md ${
          isDark
            ? 'bg-[#18181B]/90 border-[#27272A]'
            : 'bg-white/90 border-[#E2E8F0]'
        }`}
      >
        <div className="flex h-14 w-full items-center justify-between gap-4 px-4 sm:px-6">
          <a
            href="/"
            onClick={(e) => handleSpaNavigation(e, '/')}
            className={`flex items-center gap-2.5 rounded-lg py-1 font-semibold tracking-tight text-[15px] shrink-0 ${focusRing}`}
          >
            <img src="/logo.png" alt="Logo Cardo" className="h-7 w-7 object-contain shrink-0" />
            <span>Cardo</span>
          </a>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
            title={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
            className={iconBtnCls}
          >
            {isDark ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />}
          </button>
        </div>
      </header>

      {/* Main Centered Content */}
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 sm:px-6 py-10 sm:py-14">
        {/* Heading */}
        <div className="flex flex-col items-center text-center mb-8">
          <img src="/logo.png" alt="" aria-hidden="true" className="h-11 w-11 object-contain mb-3.5" />
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Que veux-tu faire ?</h1>
        </div>

        {/* Hidden shared file input */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,.merise.json,.mcd,.mlr,.ws,.bak"
          onChange={handleImportFile}
          className="hidden"
          aria-hidden="true"
        />

        {/* Large Primary Card: Reprendre le dernier projet */}
        <section aria-labelledby="section-reprendre" className="mb-4">
          <div className={`rounded-xl border p-5 sm:p-6 ${cardInteractive}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-5">
              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span
                    id="section-reprendre"
                    className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${
                      isDark
                        ? 'bg-[#2563EB]/20 text-[#60A5FA]'
                        : 'bg-[#EFF6FF] text-[#2563EB]'
                    }`}
                  >
                    Reprendre
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startRename(latest)}
                      title="Renommer ce projet"
                      aria-label={`Renommer ${latest.name}`}
                      className={`p-1.5 rounded-lg transition cursor-pointer ${
                        isDark
                          ? 'text-[#94A3B8] hover:bg-white/10 hover:text-white'
                          : 'text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
                      } ${focusRing}`}
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(latest)}
                      title="Supprimer ce projet"
                      aria-label={`Supprimer ${latest.name}`}
                      className={`p-1.5 rounded-lg transition cursor-pointer ${
                        isDark
                          ? 'text-[#94A3B8] hover:bg-rose-500/15 hover:text-rose-400'
                          : 'text-[#64748B] hover:bg-rose-50 hover:text-rose-600'
                      } ${focusRing}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {renamingId === latest.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      commitRename();
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      autoFocus
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') cancelRename();
                      }}
                      aria-label="Nouveau nom du projet"
                      className={`w-full rounded-lg border px-2.5 py-1.5 text-[14px] font-medium focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB] ${
                        isDark
                          ? 'bg-[#0F1117] border-[#3F3F46] text-[#F8FAFC]'
                          : 'bg-white border-[#CBD5E1] text-[#0F172A]'
                      }`}
                    />
                    <button
                      type="submit"
                      aria-label="Valider le nouveau nom"
                      className="rounded-lg bg-[#2563EB] p-2 text-white hover:bg-[#1D4ED8] cursor-pointer transition"
                    >
                      <Check className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={cancelRename}
                      aria-label="Annuler le renommage"
                      className={`rounded-lg p-2 cursor-pointer transition ${
                        isDark ? 'text-[#94A3B8] hover:bg-white/10' : 'text-[#64748B] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </form>
                ) : (
                  <h2 className="text-lg sm:text-xl font-semibold tracking-tight truncate">
                    {latest.name}
                  </h2>
                )}

                <div className={`text-[13px] space-y-0.5 ${mutedText}`}>
                  <p>Modifié {formatRelativeDateFr(latest.updatedAt).toLowerCase()}</p>
                  <p className="text-xs">{formatCounts(latest)}</p>
                </div>

                <div className="pt-1.5">
                  <button
                    type="button"
                    onClick={() => openProject(latest.id)}
                    className={`inline-flex items-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#1D4ED8] transition cursor-pointer ${focusRing}`}
                  >
                    <span>Reprendre ce projet</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => openProject(latest.id)}
                aria-label={`Ouvrir ${latest.name}`}
                className={`rounded-lg cursor-pointer transition hover:opacity-95 ${focusRing}`}
              >
                <ProjectMiniPreview project={latest} isDark={isDark} />
              </button>
            </div>
          </div>
        </section>

        {/* Three Smaller Action Cards */}
        <section aria-label="Créer ou ouvrir un projet" className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <a
            href="/editor?new=1"
            onClick={(e) => handleSpaNavigation(e, '/editor?new=1')}
            className={`group flex flex-col gap-2.5 rounded-xl border p-4 text-left cursor-pointer ${cardInteractive} ${focusRing}`}
          >
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                isDark ? 'bg-[#2563EB]/20 text-[#60A5FA]' : 'bg-[#EFF6FF] text-[#2563EB]'
              }`}
            >
              <FilePlus2 className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div>
              <div className="text-[14px] font-semibold tracking-tight">Nouveau projet vierge</div>
              <p className={`mt-0.5 text-[12.5px] leading-snug ${mutedText}`}>
                Démarrer sur un canevas vide.
              </p>
            </div>
          </a>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className={`group flex flex-col gap-2.5 rounded-xl border p-4 text-left cursor-pointer ${cardInteractive} ${focusRing}`}
          >
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                isDark ? 'bg-[#2563EB]/20 text-[#60A5FA]' : 'bg-[#EFF6FF] text-[#2563EB]'
              }`}
            >
              <FolderOpen className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div>
              <div className="text-[14px] font-semibold tracking-tight">Ouvrir un fichier</div>
              <p className={`mt-0.5 text-[12.5px] leading-snug ${mutedText}`}>
                Importer un .merise.json, .mcd ou .mlr.
              </p>
            </div>
          </button>

          <a
            href="/editor?example=commandes"
            onClick={(e) => handleSpaNavigation(e, '/editor?example=commandes')}
            className={`group flex flex-col gap-2.5 rounded-xl border p-4 text-left cursor-pointer ${cardInteractive} ${focusRing}`}
          >
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                isDark ? 'bg-[#2563EB]/20 text-[#60A5FA]' : 'bg-[#EFF6FF] text-[#2563EB]'
              }`}
            >
              <Sparkles className="h-[18px] w-[18px]" strokeWidth={1.8} aria-hidden="true" />
            </div>
            <div>
              <div className="text-[14px] font-semibold tracking-tight">Essayer un exemple</div>
              <p className={`mt-0.5 text-[12.5px] leading-snug ${mutedText}`}>
                Modèle « Gestion de Commandes ».
              </p>
            </div>
          </a>
        </section>

        {/* Import Error Banner */}
        {importError && (
          <div
            role="alert"
            className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-[13px] text-rose-600 dark:text-rose-400"
          >
            <p className="whitespace-pre-line">{importError}</p>
            <button
              type="button"
              onClick={() => setImportError(null)}
              aria-label="Fermer le message d'erreur"
              className="p-1 rounded-md hover:bg-rose-500/15 cursor-pointer shrink-0"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Other Recent Projects */}
        {otherProjects.length > 0 && (
          <section aria-labelledby="section-recents" className="mt-8">
            <h2 id="section-recents" className="text-[14px] font-semibold tracking-tight mb-3">
              Autres projets récents
            </h2>

            <ul
              className={`rounded-xl border divide-y overflow-hidden ${cardSurface} ${
                isDark ? 'divide-[#27272A]' : 'divide-[#E2E8F0]'
              }`}
            >
              {otherProjects.map((project) => {
                const isRenaming = renamingId === project.id;
                return (
                  <li
                    key={project.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      {isRenaming ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            commitRename();
                          }}
                          className="flex items-center gap-1.5 max-w-md"
                        >
                          <input
                            autoFocus
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') cancelRename();
                            }}
                            aria-label="Nouveau nom du projet"
                            className={`w-full rounded-lg border px-2.5 py-1 text-[13px] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB] ${
                              isDark
                                ? 'bg-[#0F1117] border-[#3F3F46] text-[#F8FAFC]'
                                : 'bg-white border-[#CBD5E1] text-[#0F172A]'
                            }`}
                          />
                          <button
                            type="submit"
                            aria-label="Valider le nouveau nom"
                            className="rounded-lg bg-[#2563EB] p-1.5 text-white hover:bg-[#1D4ED8] cursor-pointer transition"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={cancelRename}
                            aria-label="Annuler le renommage"
                            className={`rounded-lg p-1.5 cursor-pointer transition ${
                              isDark
                                ? 'text-[#94A3B8] hover:bg-white/10'
                                : 'text-[#64748B] hover:bg-[#F1F5F9]'
                            }`}
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => openProject(project.id)}
                          className={`block max-w-full truncate text-left text-[14px] font-medium hover:text-[#2563EB] dark:hover:text-[#60A5FA] transition cursor-pointer rounded ${focusRing}`}
                        >
                          {project.name}
                        </button>
                      )}
                      <p className={`mt-0.5 text-xs ${mutedText}`}>
                        {formatRelativeDateFr(project.updatedAt)} · {formatCounts(project)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openProject(project.id)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                          isDark
                            ? 'border-[#3F3F46] bg-[#18181B] text-[#E2E8F0] hover:bg-[#27272A]'
                            : 'border-[#CBD5E1] bg-white text-[#1E293B] hover:bg-[#F8FAFC]'
                        } ${focusRing}`}
                      >
                        Ouvrir
                      </button>
                      <button
                        type="button"
                        onClick={() => startRename(project)}
                        aria-label={`Renommer ${project.name}`}
                        title="Renommer"
                        className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                          isDark
                            ? 'border-[#27272A] text-[#CBD5E1] hover:bg-[#27272A]'
                            : 'border-[#E2E8F0] text-[#475569] hover:bg-[#F8FAFC]'
                        } ${focusRing}`}
                      >
                        Renommer
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(project)}
                        aria-label={`Supprimer ${project.name}`}
                        title="Supprimer"
                        className={`rounded-lg p-1.5 transition cursor-pointer ${
                          isDark
                            ? 'text-[#94A3B8] hover:bg-rose-500/15 hover:text-rose-400'
                            : 'text-[#64748B] hover:bg-rose-50 hover:text-rose-600'
                        } ${focusRing}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {/* Storage Notice + Back to Home */}
        <div className="mt-10 flex flex-col items-center gap-4 text-center">
          <p className={`flex items-center justify-center gap-2 text-xs max-w-lg leading-relaxed ${mutedText}`}>
            <HardDrive className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Tes projets sont enregistrés sur cet appareil. Pense à exporter ton travail pour en garder une copie.
            </span>
          </p>

          <a
            href="/"
            onClick={(e) => handleSpaNavigation(e, '/')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[13px] font-medium transition ${secondaryText} hover:text-[#0F172A] dark:hover:text-white ${focusRing}`}
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retour à l'accueil</span>
          </a>
        </div>
      </main>

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-[2px] p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setConfirmDelete(null);
          }}
        >
          <div
            className={`w-full max-w-sm rounded-xl border p-5 shadow-2xl ${cardSurface}`}
          >
            <h2 id="delete-modal-title" className="text-[15px] font-semibold">
              Supprimer « {confirmDelete.name} » ?
            </h2>
            <p className={`mt-2 text-[13px] leading-relaxed ${mutedText}`}>
              Ce projet sera supprimé définitivement de cet appareil. Cette action est irréversible.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className={`rounded-lg border px-3.5 py-1.5 text-[13px] font-medium transition cursor-pointer ${
                  isDark
                    ? 'border-[#3F3F46] bg-[#18181B] text-[#E2E8F0] hover:bg-[#27272A]'
                    : 'border-[#CBD5E1] bg-white text-[#1E293B] hover:bg-[#F8FAFC]'
                } ${focusRing}`}
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteSavedProject(confirmDelete.id);
                  setConfirmDelete(null);
                }}
                className={`rounded-lg bg-rose-600 px-3.5 py-1.5 text-[13px] font-medium text-white hover:bg-rose-700 transition cursor-pointer ${focusRing}`}
              >
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
