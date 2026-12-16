import { useRef } from 'react';
import {
  Undo2,
  Redo2,
  Sun,
  Moon,
  FolderOpen,
  FilePlus2,
  Sparkles,
  Upload,
  LayoutGrid,
} from 'lucide-react';
import { useProjectStore, type ActiveView } from '../../store/useProjectStore';
import { useCollabStore } from '../../store/useCollabStore';
import { importProjectFile } from '../../core/fileImporter';
import { useSavedProjects } from '../../core/projectLibrary';
import { ExportMenu } from '../components/ExportMenu';
import { handleSpaNavigation } from '../../router';

const TABS: { id: ActiveView; label: string }[] = [
  { id: 'mcd', label: 'MCD' },
  { id: 'mld', label: 'MLD' },
  { id: 'mpd', label: 'SQL' },
  { id: 'dictionary', label: 'Dictionnaire' },
  { id: 'mcc', label: 'MCC' },
  { id: 'mct', label: 'MCT' },
  { id: 'mot', label: 'MOT' },
];

interface TopBarProps {
  onOpenSqlImport: () => void;
  onOpenCollab: () => void;
}

export function TopBar({ onOpenSqlImport, onOpenCollab }: TopBarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const savedProjects = useSavedProjects();
  const hasProjects = savedProjects.length > 0;
  const collabStatus = useCollabStore((s) => s.status);
  const roomId = useCollabStore((s) => s.roomId);
  const peers = useCollabStore((s) => s.peers);
  const projectName = useProjectStore((s) => s.project.metadata.name);
  const isMldStale = useProjectStore((s) => s.project.mld.isStale);
  const activeView = useProjectStore((s) => s.activeView);
  const setActiveView = useProjectStore((s) => s.setActiveView);
  const canUndo = useProjectStore((s) => s.canUndo);
  const canRedo = useProjectStore((s) => s.canRedo);
  const undo = useProjectStore((s) => s.undo);
  const redo = useProjectStore((s) => s.redo);
  const theme = useProjectStore((s) => s.theme);
  const toggleTheme = useProjectStore((s) => s.toggleTheme);
  const loadProject = useProjectStore((s) => s.loadProject);
  const resetToSample = useProjectStore((s) => s.resetToSample);
  const resetToEmpty = useProjectStore((s) => s.resetToEmpty);
  const updateMetadata = useProjectStore((s) => s.updateMetadata);

  const confirmDestructiveProjectAction = (actionLabel: string): boolean => {
    const { project } = useProjectStore.getState();
    const hasContent =
      project.mcd.entities.length > 0 ||
      project.mcd.associations.length > 0 ||
      project.dictionary.length > 0 ||
      project.mld.tables.length > 0 ||
      project.mcc.actors.length > 0 ||
      project.mct.operations.length > 0;

    if (roomId) {
      return window.confirm(
        `Session collaborative active (${roomId}) : ${actionLabel} remplacera le contenu partagé pour tous les participants. Continuer ?`
      );
    }
    if (hasContent) {
      return window.confirm(`${actionLabel} remplacera le projet en cours. Continuer ?`);
    }
    return true;
  };

  const handleResetToEmpty = () => {
    if (confirmDestructiveProjectAction('Créer un nouveau projet vide')) {
      resetToEmpty();
    }
  };

  const handleResetToSample = () => {
    if (confirmDestructiveProjectAction('Charger le projet exemple')) {
      resetToSample();
    }
  };

  const isDark = theme === 'dark';
  const iconBtn = `p-1.5 rounded-lg transition cursor-pointer ${
    isDark
      ? 'text-[#94A3B8] hover:bg-white/10 hover:text-white'
      : 'text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
  }`;

  const handleOpenFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const res = await importProjectFile(file);
    if (res.ok) {
      loadProject(res.project);
      if (res.targetView) setActiveView(res.targetView);
    } else {
      window.alert(res.message);
    }
  };

  return (
    <header
      className={`flex h-14 shrink-0 items-center justify-between gap-2 border-b px-3 xl:px-4 ${
        isDark
          ? 'bg-[#18181B] border-[#27272A] text-[#F8FAFC]'
          : 'bg-white border-[#E2E8F0] text-[#0F172A]'
      }`}
    >
      {/* Left: App Logo, Project Title & File actions */}
      <div className="flex items-center gap-2 shrink-0">
        <a
          href="/"
          onClick={(e) => handleSpaNavigation(e, '/')}
          title="Cardo — Écran de démarrage"
          aria-label="Cardo — Écran de démarrage"
          className="flex items-center rounded-lg p-0.5 transition hover:opacity-85 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 shrink-0"
        >
          <img
            src="/logo.png"
            alt="Cardo"
            className="h-7 w-7 object-contain shrink-0"
          />
        </a>

        <input
          value={projectName}
          onChange={(e) => updateMetadata({ name: e.target.value })}
          className={`w-24 lg:w-28 xl:w-36 truncate rounded-lg px-2 py-1 text-[14px] xl:text-[15px] font-semibold tracking-tight bg-transparent transition focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 ${
            isDark ? 'hover:bg-white/5 text-[#F8FAFC]' : 'hover:bg-[#F8FAFC] text-[#0F172A]'
          }`}
          title="Nom du projet"
          aria-label="Nom du projet"
        />

        {hasProjects && (
          <a
            href="/"
            onClick={(e) => handleSpaNavigation(e, '/')}
            title="Voir mes projets sauvegardés"
            aria-label="Voir mes projets sauvegardés"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-medium transition cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 ${
              isDark
                ? 'border-[#3F3F46] bg-[#18181B] text-[#CBD5E1] hover:bg-[#27272A] hover:text-white'
                : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="hidden 2xl:inline">Mes projets</span>
          </a>
        )}

        <div className={`h-5 w-px mx-0.5 ${isDark ? 'bg-[#27272A]' : 'bg-[#E2E8F0]'}`} />

        <div className="flex items-center gap-0.5">
          <button
            onClick={handleResetToEmpty}
            title="Nouveau projet vide"
            aria-label="Nouveau projet vide"
            className={iconBtn}
          >
            <FilePlus2 className="h-4 w-4" />
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            title="Ouvrir (.merise.json, .mcd, .mlr, .ws)"
            aria-label="Ouvrir un projet (.merise.json, .mcd, .mlr, .ws)"
            className={iconBtn}
          >
            <FolderOpen className="h-4 w-4" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.merise.json,.mcd,.mlr,.ws,.bak"
            onChange={handleOpenFile}
            className="hidden"
          />
          <button
            onClick={handleResetToSample}
            title="Charger le projet exemple"
            aria-label="Charger le projet exemple"
            className={iconBtn}
          >
            <Sparkles className="h-4 w-4" />
          </button>
          <button
            onClick={onOpenSqlImport}
            title="Importer un script SQL"
            aria-label="Importer un script SQL"
            className={iconBtn}
          >
            <Upload className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Center: Clean Segmented View Switcher (mx-auto avoids left clipping when scrolling) */}
      <nav className="flex flex-1 min-w-0 items-center overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div
          className={`mx-auto inline-flex items-center gap-0.5 rounded-lg p-1 shrink-0 ${
            isDark ? 'bg-[#27272A]' : 'bg-[#F1F5F9]'
          }`}
        >
          {TABS.map((tab) => {
            const active = activeView === tab.id;
            const showStale = tab.id === 'mld' && isMldStale;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveView(tab.id)}
                className={`relative flex items-center gap-1.5 rounded-md px-2 xl:px-2.5 py-1 text-[12px] xl:text-[13px] transition cursor-pointer shrink-0 ${
                  active
                    ? isDark
                      ? 'bg-[#18181B] text-[#60A5FA] font-semibold shadow-xs'
                      : 'bg-white text-[#2563EB] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : isDark
                      ? 'text-[#A1A1AA] hover:text-white font-medium'
                      : 'text-[#475569] hover:text-[#0F172A] font-medium'
                }`}
              >
                <span>{tab.label}</span>
                {showStale && (
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-amber-500"
                    title="MLD désynchronisé par rapport au MCD"
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Right: Undo/Redo, Presence, Theme, Partager, Exporter */}
      <div className="flex items-center gap-1.5 shrink-0">
        {roomId && peers.length > 0 && (
          <div className="flex items-center -space-x-1.5 mr-0.5" title={`${peers.length + 1} participants connectés`}>
            {peers.slice(0, 3).map((p) => (
              <span
                key={p.clientId}
                className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-semibold text-white ring-2 ring-white dark:ring-[#18181B]"
                style={{ backgroundColor: p.state.color }}
                title={`${p.state.name} (${p.state.activeView.toUpperCase()})`}
              >
                {(p.state.name[0] || '?').toUpperCase()}
              </span>
            ))}
            {peers.length > 3 && (
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E2E8F0] text-[10px] font-semibold text-[#475569] ring-2 ring-white dark:bg-[#3F3F46] dark:text-[#E2E8F0] dark:ring-[#18181B]">
                +{peers.length - 3}
              </span>
            )}
          </div>
        )}

        <div className="flex items-center gap-0.5">
          <button
            onClick={undo}
            disabled={!canUndo}
            title="Annuler (Ctrl+Z)"
            aria-label="Annuler (Ctrl+Z)"
            className={`${iconBtn} disabled:opacity-30`}
          >
            <Undo2 className="h-4 w-4" />
          </button>
          <button
            onClick={redo}
            disabled={!canRedo}
            title="Rétablir (Ctrl+Y)"
            aria-label="Rétablir (Ctrl+Y)"
            className={`${iconBtn} disabled:opacity-30`}
          >
            <Redo2 className="h-4 w-4" />
          </button>
        </div>

        <button
          onClick={toggleTheme}
          title={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
          aria-label={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
          className={iconBtn}
        >
          {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>

        <button
          onClick={onOpenCollab}
          className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-medium transition cursor-pointer ${
            isDark
              ? 'border-[#3F3F46] bg-[#18181B] text-[#E2E8F0] hover:bg-[#27272A]'
              : 'border-[#CBD5E1] bg-white text-[#1E293B] hover:bg-[#F8FAFC]'
          }`}
          title="Partager / Coworker en temps réel"
        >
          {roomId && (
            <span
              className={`h-2 w-2 rounded-full ${
                collabStatus === 'connected'
                  ? 'bg-emerald-500'
                  : collabStatus === 'reconnecting' || collabStatus === 'connecting'
                    ? 'bg-amber-500 animate-pulse'
                    : 'bg-rose-500'
              }`}
            />
          )}
          <span>Partager</span>
        </button>

        <ExportMenu />
      </div>
    </header>
  );
}
