import { useRef } from 'react';
import {
  BookOpen,
  Boxes,
  Table2,
  Database,
  Share2,
  GitBranch,
  LayoutGrid,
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
import { parseProjectJson } from '../../core/persistence';
import { importWinDesignMcd, importWinDesignMlr, parseWinDesignWorkspace } from '../../core/winDesignCodec';
import { ExportMenu } from '../components/ExportMenu';

const TABS: { id: ActiveView; label: string; icon: typeof Boxes }[] = [
  { id: 'dictionary', label: 'Dictionnaire', icon: BookOpen },
  { id: 'mcd', label: 'MCD', icon: Boxes },
  { id: 'mld', label: 'MLD', icon: Table2 },
  { id: 'mpd', label: 'MPD / SQL', icon: Database },
  { id: 'mcc', label: 'MCC', icon: Share2 },
  { id: 'mct', label: 'MCT', icon: GitBranch },
  { id: 'mot', label: 'MOT', icon: LayoutGrid },
];

interface TopBarProps {
  onOpenSqlImport: () => void;
}

export function TopBar({ onOpenSqlImport }: TopBarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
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
      ? 'text-[#AEAEB2] hover:bg-white/10 hover:text-white'
      : 'text-[#6E6E73] hover:bg-black/[0.05] hover:text-[#1D1D1F]'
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
      className={`flex h-13 shrink-0 items-center justify-between gap-3 border-b px-4 backdrop-blur-xl ${
        isDark
          ? 'bg-[#2C2C2E]/85 border-white/10 text-[#F5F5F7]'
          : 'bg-white/85 border-black/[0.08] text-[#1D1D1F]'
      }`}
    >
      {/* Left: Brand & Project title */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="flex items-center gap-2 font-semibold text-[13px] tracking-tight shrink-0">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-[#0071E3] text-white shadow-xs">
            <Boxes className="h-3.5 w-3.5" />
          </div>
          <span className="hidden xl:inline">Merise Studio</span>
        </div>
        <span className="hidden xl:inline opacity-25 text-sm">/</span>
        <input
          value={project.metadata.name}
          onChange={(e) => updateMetadata({ name: e.target.value })}
          className={`w-28 xl:w-40 truncate rounded-md px-2 py-1 text-xs font-medium bg-transparent transition focus:outline-none focus:ring-2 focus:ring-[#0071E3]/40 ${
            isDark ? 'hover:bg-white/8' : 'hover:bg-black/[0.04]'
          }`}
          title="Nom du projet"
        />

        <div className="flex items-center gap-0.5 ml-1">
          <button onClick={resetToEmpty} title="Nouveau projet vide" className={iconBtn}>
            <FilePlus2 className="h-3.5 w-3.5" />
          </button>
          <button onClick={() => fileInputRef.current?.click()} title="Ouvrir (.merise.json, .mcd, .mlr, .ws)" className={iconBtn}>
            <FolderOpen className="h-3.5 w-3.5" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.merise.json,.mcd,.mlr,.ws,.bak"
            onChange={handleOpenFile}
            className="hidden"
          />
          <button onClick={resetToSample} title="Charger le projet exemple" className={iconBtn}>
            <Sparkles className="h-3.5 w-3.5" />
          </button>
          <button onClick={onOpenSqlImport} title="Importer un script SQL" className={iconBtn}>
            <Upload className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Center: macOS Segmented Control Tabs */}
      <nav className="flex flex-1 min-w-0 items-center justify-center overflow-x-auto">
        <div
          className={`inline-flex items-center gap-0.5 rounded-xl p-1 ${
            isDark ? 'bg-white/[0.07]' : 'bg-black/[0.045]'
          }`}
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeView === tab.id;
            const showStale = tab.id === 'mld' && project.mld.isStale;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveView(tab.id)}
                className={`relative flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer shrink-0 ${
                  active
                    ? isDark
                      ? 'bg-[#3A3A3C] text-white shadow-xs'
                      : 'bg-white text-[#1D1D1F] shadow-[0_1px_3px_rgba(0,0,0,0.08)]'
                    : isDark
                      ? 'text-[#AEAEB2] hover:text-white'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#0071E3]' : 'opacity-70'}`} />
                <span>{tab.label}</span>
                {showStale && (
                  <span
                    className="ml-0.5 h-1.5 w-1.5 rounded-full bg-amber-500"
                    title="MLD désynchronisé par rapport au MCD"
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Right: Undo/Redo, Export, Theme */}
      <div className="flex items-center gap-1 shrink-0">
        <button onClick={undo} disabled={!canUndo} title="Annuler (Ctrl+Z)" className={`${iconBtn} disabled:opacity-30`}>
          <Undo2 className="h-3.5 w-3.5" />
        </button>
        <button onClick={redo} disabled={!canRedo} title="Rétablir (Ctrl+Y)" className={`${iconBtn} disabled:opacity-30`}>
          <Redo2 className="h-3.5 w-3.5" />
        </button>
        <div className="mx-0.5">
          <ExportMenu />
        </div>
        <button
          onClick={toggleTheme}
          title={isDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
          className={iconBtn}
        >
          {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>
      </div>
    </header>
  );
}
