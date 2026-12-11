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
import { ExportMenu } from '../components/ExportMenu';

const TABS: { id: ActiveView; label: string; icon: typeof Boxes }[] = [
  { id: 'dictionary', label: 'Dictionnaire', icon: BookOpen },
  { id: 'mcd', label: 'MCD', icon: Boxes },
  { id: 'mld', label: 'MLD', icon: Table2 },
  { id: 'mpd', label: 'MPD / SQL', icon: Database },
  { id: 'mcc', label: 'MCC (Flux)', icon: Share2 },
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

  const handleOpenFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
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
    e.target.value = '';
  };

  return (
    <header
      className={`flex h-12 shrink-0 items-center justify-between gap-3 border-b px-3 ${
        isDark
          ? 'bg-slate-900 border-slate-800 text-slate-100'
          : 'bg-white border-slate-200 text-slate-900'
      }`}
    >
      {/* Left: Brand & Project title */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="flex items-center gap-1.5 font-bold text-sm tracking-tight text-blue-500 shrink-0">
          <Boxes className="h-4 w-4" />
          <span className="hidden xl:inline">Merise Studio</span>
        </div>
        <span className="hidden xl:inline opacity-30">/</span>
        <input
          value={project.metadata.name}
          onChange={(e) => updateMetadata({ name: e.target.value })}
          className="w-28 xl:w-40 truncate rounded px-1.5 py-0.5 text-xs font-medium bg-transparent hover:bg-slate-500/15 focus:outline-none focus:ring-1 focus:ring-blue-500"
          title="Nom du projet"
        />

        <div className="flex items-center gap-0.5 ml-1">
          <button
            onClick={resetToEmpty}
            title="Nouveau projet vide"
            className="p-1.5 rounded hover:bg-slate-500/20 cursor-pointer"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            title="Ouvrir un fichier .merise.json"
            className="p-1.5 rounded hover:bg-slate-500/20 cursor-pointer"
          >
            <FolderOpen className="h-3.5 w-3.5" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.merise.json"
            onChange={handleOpenFile}
            className="hidden"
          />
          <button
            onClick={resetToSample}
            title="Charger le projet exemple (Gestion de Commandes)"
            className="p-1.5 rounded hover:bg-slate-500/20 text-amber-400 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={onOpenSqlImport}
            title="Importer un script SQL (Rétro-ingénierie)"
            className="p-1.5 rounded hover:bg-slate-500/20 text-emerald-400 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Center: 7 Merise Model Tabs */}
      <nav className="flex flex-1 min-w-0 items-center justify-center gap-0.5 overflow-x-auto">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeView === tab.id;
          const showStale = tab.id === 'mld' && project.mld.isStale;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveView(tab.id)}
              className={`relative flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition cursor-pointer shrink-0 ${
                active
                  ? 'bg-blue-600 text-white shadow-sm'
                  : isDark
                    ? 'text-slate-300 hover:bg-slate-800'
                    : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
              {showStale && (
                <span
                  className="ml-0.5 h-2 w-2 rounded-full bg-amber-400"
                  title="MLD désynchronisé par rapport au MCD"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Right: Undo/Redo, Export, Theme */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          onClick={undo}
          disabled={!canUndo}
          title="Annuler (Ctrl+Z)"
          className="p-1.5 rounded hover:bg-slate-500/20 disabled:opacity-30 cursor-pointer"
        >
          <Undo2 className="h-3.5 w-3.5" />
        </button>
        <button
          onClick={redo}
          disabled={!canRedo}
          title="Rétablir (Ctrl+Y)"
          className="p-1.5 rounded hover:bg-slate-500/20 disabled:opacity-30 cursor-pointer"
        >
          <Redo2 className="h-3.5 w-3.5" />
        </button>
        <ExportMenu />
        <button
          onClick={toggleTheme}
          title={isDark ? 'Passer en thème clair' : 'Passer en thème sombre'}
          className="p-1.5 rounded hover:bg-slate-500/20 cursor-pointer"
        >
          {isDark ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4 text-slate-600" />}
        </button>
      </div>
    </header>
  );
}
