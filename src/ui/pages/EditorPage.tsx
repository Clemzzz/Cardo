import { Component, useEffect, useState, type ReactNode } from 'react';
import { useProjectStore } from '../../store/useProjectStore';
import { TopBar } from '../layout/TopBar';
import { Sidebar } from '../layout/Sidebar';
import { Inspector } from '../layout/Inspector';
import { DiagnosticsPanel } from '../layout/DiagnosticsPanel';
import { SqlImportModal } from '../components/SqlImportModal';
import { CollabModal } from '../components/CollabModal';
import { JoinRoomModal } from '../components/JoinRoomModal';
import { ShortcutsModal } from '../components/ShortcutsModal';
import { extractRoomId, useCollabStore } from '../../store/useCollabStore';
import { serializeProject } from '../../core/persistence';
import { getLatestSavedProject, loadSavedProject } from '../../core/projectLibrary';
import { downloadTextFile } from '../utils/canvasExport';
import { triggerAutoLayoutForView, type AutoLayoutView } from '../utils/autoLayout';
import type { ActiveView } from '../../store/useProjectStore';
import { DictionaryView } from '../views/DictionaryView';
import { McdView } from '../views/McdView';
import { MldView } from '../views/MldView';
import { MpdView } from '../views/MpdView';
import { MccView } from '../views/MccView';
import { MctView } from '../views/MctView';
import { MotView } from '../views/MotView';

class StudioErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="flex h-screen w-screen flex-col items-center justify-center bg-slate-950 text-slate-100 p-6 gap-4 text-center">
          <h1 className="text-lg font-bold text-rose-400">Erreur inattendue dans Cardo</h1>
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

export default function EditorPage() {
  const activeView = useProjectStore((s) => s.activeView);
  const theme = useProjectStore((s) => s.theme);
  const kickedNotice = useCollabStore((s) => s.kickedNotice);
  const clearKickedNotice = useCollabStore((s) => s.clearKickedNotice);
  const [sqlImportOpen, setSqlImportOpen] = useState(false);
  const [collabOpen, setCollabOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [pendingRoomId, setPendingRoomId] = useState<string | null>(null);

  // Handle ?room=..., ?example=commandes, ?new=1, ?project=<id> and sync after /start edits
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const room = params.get('room');
    if (room && !useCollabStore.getState().roomId) {
      const clean = extractRoomId(room);
      if (clean) setPendingRoomId(clean);
      return;
    }

    const store = useProjectStore.getState();
    const example = params.get('example');
    const isNew = params.get('new');
    const projectId = params.get('project');
    const viewParam = params.get('view');

    if (example === 'commandes') {
      store.resetToSample();
      store.setActiveView('mcd');
    } else if (isNew === '1') {
      store.resetToEmpty();
      store.setActiveView('mcd');
    } else if (projectId) {
      const opened = store.openSavedProject(projectId);
      if (!opened) {
        const latest = getLatestSavedProject();
        if (latest) {
          store.openSavedProject(latest.id);
        } else {
          store.resetToEmpty();
        }
      }
      if (viewParam === 'mld' || viewParam === 'mcd') {
        store.setActiveView(viewParam);
      }
    } else if (store.isPersisted) {
      // Sync in case the active project was renamed or deleted on /start
      const saved = loadSavedProject(store.project.metadata.id);
      if (!saved) {
        const latest = getLatestSavedProject();
        if (latest) {
          store.openSavedProject(latest.id);
        } else {
          store.resetToEmpty();
        }
      } else if (saved.metadata.name !== store.project.metadata.name) {
        store.openSavedProject(saved.metadata.id);
      }
    }

    if (example || isNew || projectId || viewParam) {
      const url = new URL(window.location.href);
      url.searchParams.delete('example');
      url.searchParams.delete('new');
      url.searchParams.delete('project');
      url.searchParams.delete('view');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }
  }, []);

  useEffect(() => {
    const VIEW_KEYS: Record<string, ActiveView> = {
      '1': 'mcd',
      '2': 'mld',
      '3': 'mpd',
      '4': 'dictionary',
      '5': 'mcc',
      '6': 'mct',
      '7': 'mot',
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        !!target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      const store = useProjectStore.getState();

      // Escape closes open modals or clears selection
      if (e.key === 'Escape') {
        if (shortcutsOpen) {
          setShortcutsOpen(false);
          return;
        }
        if (collabOpen) {
          setCollabOpen(false);
          return;
        }
        if (sqlImportOpen) {
          setSqlImportOpen(false);
          return;
        }
        if (!isEditing && store.selectedItem) {
          store.setSelectedItem(null);
        }
        return;
      }

      if (isEditing || pendingRoomId) return;

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      // Undo / Redo
      if (mod && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        store.undo();
        return;
      }
      if (mod && (key === 'y' || (key === 'z' && e.shiftKey))) {
        e.preventDefault();
        store.redo();
        return;
      }

      // Save project (.merise.json)
      if (mod && key === 's') {
        e.preventDefault();
        const slug =
          store.project.metadata.name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, '') || 'projet-merise';
        downloadTextFile(`${slug}.merise.json`, serializeProject(store.project), 'application/json');
        return;
      }

      // Generate / sync MLD from MCD
      if (mod && key === 'g') {
        e.preventDefault();
        store.syncMldFromMcd();
        store.setActiveView('mld');
        return;
      }

      // Duplicate selected item
      if (mod && key === 'd') {
        e.preventDefault();
        store.duplicateSelectedItem();
        return;
      }

      // Ignore other single-key shortcuts when a modal is open or modifier keys are held
      if (sqlImportOpen || collabOpen || shortcutsOpen || mod || e.altKey) return;

      // Delete selected item (ONLY Delete / Suppr, never Backspace)
      if (e.key === 'Delete') {
        if (store.selectedItem) {
          e.preventDefault();
          store.deleteSelectedItem();
        }
        return;
      }

      // Arrow keys nudge selected canvas node (10px, or 1px with Shift)
      if (
        store.selectedItem &&
        (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      ) {
        e.preventDefault();
        const step = e.shiftKey ? 1 : 10;
        if (e.key === 'ArrowUp') store.nudgeSelectedItem(0, -step);
        if (e.key === 'ArrowDown') store.nudgeSelectedItem(0, step);
        if (e.key === 'ArrowLeft') store.nudgeSelectedItem(-step, 0);
        if (e.key === 'ArrowRight') store.nudgeSelectedItem(step, 0);
        return;
      }

      // Help cheatsheet (?)
      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }

      // Switch views (1..7)
      if (VIEW_KEYS[e.key]) {
        e.preventDefault();
        store.setActiveView(VIEW_KEYS[e.key]);
        return;
      }

      // Quick-create shortcuts per active view (Shift + letter to avoid accidental triggers)
      if (e.shiftKey && key === 'e') {
        if (store.activeView === 'mcd') {
          e.preventDefault();
          store.addMcdEntity(`Entite_${store.project.mcd.entities.length + 1}`);
        } else if (store.activeView === 'mct') {
          e.preventDefault();
          store.addMctEvent('Événement déclencheur', 'trigger');
        }
      } else if (e.shiftKey && key === 'a') {
        if (store.activeView === 'mcd') {
          e.preventDefault();
          store.addMcdAssociation(`Assoc_${store.project.mcd.associations.length + 1}`);
        } else if (store.activeView === 'mcc') {
          e.preventDefault();
          store.addMccActor('Acteur interne', 'internal');
        }
      } else if (e.shiftKey && key === 'n' && store.activeView === 'mcd') {
        e.preventDefault();
        store.addMcdNote();
      } else if (e.shiftKey && key === 'c' && store.activeView === 'mcd') {
        e.preventDefault();
        store.addMcdConstraint('CIF');
      } else if (
        e.shiftKey &&
        key === 'l' &&
        (store.activeView === 'mcd' ||
          store.activeView === 'mld' ||
          store.activeView === 'mct' ||
          store.activeView === 'mcc')
      ) {
        e.preventDefault();
        triggerAutoLayoutForView(store.activeView as AutoLayoutView);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sqlImportOpen, collabOpen, shortcutsOpen, pendingRoomId]);

  const isDark = theme === 'dark';

  return (
    <StudioErrorBoundary>
      <div
        className={`flex h-screen w-screen flex-col overflow-hidden ${
          isDark ? 'bg-[#0F1117] text-[#F1F5F9]' : 'bg-[#F8FAFC] text-[#0F172A]'
        }`}
      >
        <TopBar onOpenSqlImport={() => setSqlImportOpen(true)} onOpenCollab={() => setCollabOpen(true)} />

        {kickedNotice && (
          <div className="flex items-center justify-between gap-3 bg-rose-600 px-4 py-2 text-xs font-medium text-white shrink-0">
            <span>{kickedNotice}</span>
            <button
              onClick={clearKickedNotice}
              className="rounded px-2 py-0.5 bg-white/15 hover:bg-white/25 cursor-pointer transition"
            >
              Fermer
            </button>
          </div>
        )}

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

        <DiagnosticsPanel onOpenShortcuts={() => setShortcutsOpen(true)} />
        <SqlImportModal open={sqlImportOpen} onClose={() => setSqlImportOpen(false)} />
        <CollabModal open={collabOpen} onClose={() => setCollabOpen(false)} />
        <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
        <JoinRoomModal
          roomId={pendingRoomId}
          onJoined={() => setPendingRoomId(null)}
          onCancel={() => {
            setPendingRoomId(null);
            const url = new URL(window.location.href);
            url.searchParams.delete('room');
            window.history.replaceState({}, '', url.toString());
          }}
        />
      </div>
    </StudioErrorBoundary>
  );
}
