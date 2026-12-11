import { Component, useEffect, useState, type ReactNode } from 'react';
import { useProjectStore } from './store/useProjectStore';

class StudioErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="flex h-screen w-screen flex-col items-center justify-center bg-slate-950 text-slate-100 p-6 gap-4 text-center">
          <h1 className="text-lg font-bold text-rose-400">Erreur inattendue dans Merise Studio</h1>
          <p className="text-xs opacity-75 max-w-md">{this.state.error.message}</p>
          <button
            onClick={() => {
              useProjectStore.getState().resetToSample();
              this.setState({ error: null });
            }}
            className="rounded-md bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-500 cursor-pointer"
          >
            Réinitialiser sur le projet exemple
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
import { TopBar } from './ui/layout/TopBar';
import { Sidebar } from './ui/layout/Sidebar';
import { Inspector } from './ui/layout/Inspector';
import { DiagnosticsPanel } from './ui/layout/DiagnosticsPanel';
import { SqlImportModal } from './ui/components/SqlImportModal';
import { DictionaryView } from './ui/views/DictionaryView';
import { McdView } from './ui/views/McdView';
import { MldView } from './ui/views/MldView';
import { MpdView } from './ui/views/MpdView';
import { MccView } from './ui/views/MccView';
import { MctView } from './ui/views/MctView';
import { MotView } from './ui/views/MotView';

export default function App() {
  const { activeView, theme, undo, redo } = useProjectStore();
  const [sqlImportOpen, setSqlImportOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        undo();
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undo, redo]);

  const isDark = theme === 'dark';

  return (
    <StudioErrorBoundary>
      <div
        className={`flex h-screen w-screen flex-col overflow-hidden ${
          isDark ? 'bg-[#1C1C1E] text-[#F5F5F7]' : 'bg-[#F5F5F7] text-[#1D1D1F]'
        }`}
      >
        <TopBar onOpenSqlImport={() => setSqlImportOpen(true)} />

        <div className="flex flex-1 min-h-0 overflow-hidden">
          <Sidebar />
          <main className="flex-1 min-w-0 min-h-0 overflow-hidden relative">
            {activeView === 'dictionary' && <DictionaryView />}
            {activeView === 'mcd' && <McdView />}
            {activeView === 'mld' && <MldView />}
            {activeView === 'mpd' && <MpdView onOpenSqlImport={() => setSqlImportOpen(true)} />}
            {activeView === 'mcc' && <MccView />}
            {activeView === 'mct' && <MctView />}
            {activeView === 'mot' && <MotView />}
          </main>
          <Inspector />
        </div>

        <DiagnosticsPanel />
        <SqlImportModal open={sqlImportOpen} onClose={() => setSqlImportOpen(false)} />
      </div>
    </StudioErrorBoundary>
  );
}
