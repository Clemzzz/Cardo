import { useEffect, useState } from 'react';
import { useProjectStore } from './store/useProjectStore';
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
    <div
      className={`flex h-screen w-screen flex-col overflow-hidden ${
        isDark ? 'bg-slate-950 text-slate-100' : 'bg-slate-100 text-slate-900'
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
  );
}
