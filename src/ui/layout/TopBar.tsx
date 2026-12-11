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
} from 'lucide-react';
import { useProjectStore, type ActiveView } from '../../store/useProjectStore';
import { useCollabStore } from '../../store/useCollabStore';
import { parseProjectJson } from '../../core/persistence';
import { importWinDesignMcd, importWinDesignMlr, parseWinDesignWorkspace } from '../../core/winDesignCodec';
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
  const { status: collabStatus, roomId, peers } = useCollabStore();
  const {
    project,
    activeView,
    setActiveView,
    canUndo,
    canRedo,
    undo,
    redo,
    theme,
    toggleTheme,
    loadProject,
    resetToSample,
    resetToEmpty,
    updateMetadata,
  } = useProjectStore();

  const isDark = theme === 'dark';
  const iconBtn = `p-1.5 rounded-lg transition cursor-pointer ${
    isDark
      ? 'text-[#94A3B8] hover:bg-white/10 hover:text-white'
      : 'text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]'
  }`;

  const handleOpenFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const lower = file.name.toLowerCase();

    if (lower.endsWith('.mcd') || lower.endsWith('.mcd.bak')) {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const bytes = new Uint8Array(reader.result as ArrayBuffer);
          const proj = importWinDesignMcd(bytes, file.name);
          loadProject(proj);
          setActiveView('mcd');
        } catch (err) {
          window.alert(`Erreur lors de l'import Win'Design (.mcd) : ${(err as Error).message}`);
        }
      };
      reader.readAsArrayBuffer(file);
    } else if (lower.endsWith('.mlr') || lower.endsWith('.mlr.bak')) {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const bytes = new Uint8Array(reader.result as ArrayBuffer);
          const proj = importWinDesignMlr(bytes, file.name);
          loadProject(proj);
          setActiveView('mld');
        } catch (err) {
          window.alert(`Erreur lors de l'import Win'Design (.mlr) : ${(err as Error).message}`);
        }
      };
      reader.readAsArrayBuffer(file);
    } else if (lower.endsWith('.ws') || lower.endsWith('.ws.bak')) {
      const reader = new FileReader();
      reader.onload = () => {
        const ws = parseWinDesignWorkspace(String(reader.result ?? ''));
        const list = ws.files.map((f) => `• ${f.label} (${f.filename})`).join('\n');
        window.alert(
          `Workspace Win'Design « ${ws.name} » détecté :\n${list || '(vide)'}\n\nOuvrez directement l'un des fichiers .mcd ou .mlr listés ci-dessus pour charger le modèle.`
        );
      };
      reader.readAsText(file);
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        const res = parseProjectJson(String(reader.result ?? ''));
        if (res.ok) {
          loadProject(res.project);
        } else {
          window.alert(res.error);
        }
      };
      reader.readAsText(file);
    }
    e.target.value = '';
  };

  return (
    <header
      className={`flex h-14 shrink-0 items-center justify-between gap-3 border-b px-4 ${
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
          title="Cardo — Retour à l'accueil"
          aria-label="Cardo — Retour à l'accueil"
          className="flex items-center rounded-lg p-0.5 transition hover:opacity-85 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 shrink-0"
        >
          <img
            src="/logo.png"
            alt="Cardo"
            className="h-7 w-7 object-contain shrink-0"
          />
        </a>

        <input
          value={project.metadata.name}
          onChange={(e) => updateMetadata({ name: e.target.value })}
          className={`w-36 xl:w-48 truncate rounded-lg px-2 py-1 text-[15px] font-semibold tracking-tight bg-transparent transition focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 ${
            isDark ? 'hover:bg-white/5 text-[#F8FAFC]' : 'hover:bg-[#F8FAFC] text-[#0F172A]'
          }`}
          title="Nom du projet"
        />

        <div className={`h-5 w-px mx-0.5 ${isDark ? 'bg-[#27272A]' : 'bg-[#E2E8F0]'}`} />

        <div className="flex items-center gap-0.5">
          <button onClick={resetToEmpty} title="Nouveau projet vide" className={iconBtn}>
            <FilePlus2 className="h-4 w-4" />
          </button>
          <button onClick={() => fileInputRef.current?.click()} title="Ouvrir (.merise.json, .mcd, .mlr, .ws)" className={iconBtn}>
            <FolderOpen className="h-4 w-4" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.merise.json,.mcd,.mlr,.ws,.bak"
            onChange={handleOpenFile}
            className="hidden"
          />
          <button onClick={resetToSample} title="Charger le projet exemple" className={iconBtn}>
            <Sparkles className="h-4 w-4" />
          </button>
          <button onClick={onOpenSqlImport} title="Importer un script SQL" className={iconBtn}>
            <Upload className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Center: Clean Segmented View Switcher */}
      <nav className="flex flex-1 min-w-0 items-center justify-center overflow-x-auto">
        <div
          className={`inline-flex items-center gap-0.5 rounded-lg p-1 ${
            isDark ? 'bg-[#27272A]' : 'bg-[#F1F5F9]'
          }`}
        >
          {TABS.map((tab) => {
            const active = activeView === tab.id;
            const showStale = tab.id === 'mld' && project.mld.isStale;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveView(tab.id)}
                className={`relative flex items-center gap-1.5 rounded-md px-3 py-1 text-[13px] transition cursor-pointer shrink-0 ${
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
          <div className="flex items-center -space-x-1.5 mr-1" title={`${peers.length + 1} participants connectés`}>
            {peers.slice(0, 4).map((p) => (
              <span
                key={p.clientId}
                className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-semibold text-white ring-2 ring-white dark:ring-[#18181B]"
                style={{ backgroundColor: p.state.color }}
                title={`${p.state.name} (${p.state.activeView.toUpperCase()})`}
              >
                {(p.state.name[0] || '?').toUpperCase()}
              </span>
            ))}
            {peers.length > 4 && (
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E2E8F0] text-[10px] font-semibold text-[#475569] ring-2 ring-white">
                +{peers.length - 4}
              </span>
            )}
          </div>
        )}

        <div className="flex items-center gap-0.5">
          <button onClick={undo} disabled={!canUndo} title="Annuler (Ctrl+Z)" className={`${iconBtn} disabled:opacity-30`}>
            <Undo2 className="h-4 w-4" />
          </button>
          <button onClick={redo} disabled={!canRedo} title="Rétablir (Ctrl+Y)" className={`${iconBtn} disabled:opacity-30`}>
            <Redo2 className="h-4 w-4" />
          </button>
        </div>

        <button
          onClick={toggleTheme}
          title={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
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
