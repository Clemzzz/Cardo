import { useCallback, useEffect, useRef, useState } from 'react';
import { useReactFlow, useStore } from '@xyflow/react';
import {
  ArrowDown,
  ArrowRight,
  Check,
  ChevronDown,
  LayoutDashboard,
  Loader2,
  MousePointerClick,
  Pin,
} from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import {
  animateLayoutTransition,
  buildLayoutEdgesFromFlow,
  buildLayoutNodesFromFlow,
  layoutDiagram,
  loadViewLayoutPreferences,
  registerAutoLayoutTrigger,
  saveViewLayoutPreferences,
  type AutoLayoutDirection,
  type AutoLayoutSpacing,
  type AutoLayoutView,
  type ViewLayoutPreferences,
} from '../utils/autoLayout';
import { fitCanvasView } from '../utils/viewportCenter';

interface AutoLayoutButtonProps {
  view: AutoLayoutView;
}

const SPACING_OPTIONS: Array<{ value: AutoLayoutSpacing; label: string }> = [
  { value: 'compact', label: 'Compact' },
  { value: 'normal', label: 'Normal' },
  { value: 'spacious', label: 'Aéré' },
];

export function AutoLayoutButton({ view }: AutoLayoutButtonProps) {
  const { theme, applyViewLayout } = useProjectStore();
  const isDark = theme === 'dark';

  const { getNodes, getEdges, getInternalNode } = useReactFlow();
  const nodeCount = useStore((s) => s.nodes.length);
  const selectedCount = useStore((s) => s.nodes.filter((n) => n.selected).length);
  const pinnedCount = useStore(
    (s) =>
      s.nodes.filter((n) => {
        const d = n.data as Record<string, { pinned?: boolean } | undefined> | undefined;
        if (!d) return false;
        return Object.values(d).some((v) => Boolean(v && typeof v === 'object' && v.pinned));
      }).length
  );

  const [prefs, setPrefs] = useState<ViewLayoutPreferences>(() => loadViewLayoutPreferences(view));
  const [selectionOnly, setSelectionOnly] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const isRunningRef = useRef(false);

  useEffect(() => {
    setPrefs(loadViewLayoutPreferences(view));
  }, [view]);

  // Reset selectionOnly automatically if fewer than 2 nodes are selected
  useEffect(() => {
    if (selectedCount < 2 && selectionOnly) {
      setSelectionOnly(false);
    }
  }, [selectedCount, selectionOnly]);

  // Close dropdown on outside click or Escape
  useEffect(() => {
    if (!menuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const updatePref = useCallback(
    (patch: Partial<ViewLayoutPreferences>) => {
      setPrefs((prev) => {
        const next = saveViewLayoutPreferences(view, { ...prev, ...patch });
        return next;
      });
    },
    [view]
  );

  const runAutoLayout = useCallback(async () => {
    if (isRunningRef.current) return;
    const flowNodes = getNodes();
    if (flowNodes.length === 0) return;

    isRunningRef.current = true;
    setIsLoading(true);
    setMenuOpen(false);

    try {
      const flowEdges = getEdges();
      const fromPositions: Record<string, { x: number; y: number }> = {};
      const selectedIds: string[] = [];
      for (const n of flowNodes) {
        fromPositions[n.id] = { x: n.position.x, y: n.position.y };
        if (n.selected) selectedIds.push(n.id);
      }

      const layoutNodes = buildLayoutNodesFromFlow(flowNodes, getInternalNode);
      const layoutEdges = buildLayoutEdgesFromFlow(flowEdges);

      const useSelectionOnly = selectionOnly && selectedIds.length >= 2;
      const targetPositions = await layoutDiagram(view, layoutNodes, layoutEdges, {
        direction: prefs.direction,
        spacing: prefs.spacing,
        selectionOnly: useSelectionOnly,
        selectedIds: useSelectionOnly ? selectedIds : undefined,
        respectPinned: prefs.respectPinned && pinnedCount > 0,
      });

      animateLayoutTransition(view, fromPositions, targetPositions, () => {
        applyViewLayout(view, targetPositions);
        fitCanvasView(view);
      });
    } finally {
      isRunningRef.current = false;
      setIsLoading(false);
    }
  }, [view, getNodes, getEdges, getInternalNode, prefs, selectionOnly, pinnedCount, applyViewLayout]);

  useEffect(() => {
    return registerAutoLayoutTrigger(view, () => {
      void runAutoLayout();
    });
  }, [view, runAutoLayout]);

  const isDisabled = nodeCount === 0 || isLoading;
  const baseBtnCls = isDark
    ? 'bg-[#18181B] border-[#3F3F46] text-[#F1F5F9] hover:bg-[#27272A]'
    : 'bg-white border-[#CBD5E1] text-[#334155] hover:bg-[#F8FAFC]';
  const disabledCls = 'opacity-50 cursor-not-allowed pointer-events-none';

  return (
    <div ref={containerRef} className="relative inline-flex items-stretch">
      <button
        type="button"
        onClick={() => void runAutoLayout()}
        disabled={isDisabled}
        title={nodeCount === 0 ? 'Ajoute au moins un élément pour utiliser Auto-layout' : 'Auto-layout (Shift+L)'}
        className={`flex items-center gap-1.5 rounded-l-lg border border-r-0 px-3 py-1.5 text-xs font-medium transition shadow-xs ${baseBtnCls} ${
          isDisabled ? disabledCls : 'cursor-pointer'
        }`}
      >
        {isLoading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2563EB]" />
        ) : (
          <LayoutDashboard className="h-3.5 w-3.5 text-[#2563EB]" />
        )}
        <span>{isLoading ? 'Calcul…' : 'Auto-layout'}</span>
      </button>

      <button
        type="button"
        onClick={() => setMenuOpen((v) => !v)}
        disabled={isDisabled}
        aria-label="Options d'auto-layout"
        aria-expanded={menuOpen}
        title="Options d'auto-layout"
        className={`flex items-center justify-center rounded-r-lg border px-1.5 py-1.5 text-xs transition shadow-xs ${baseBtnCls} ${
          isDisabled ? disabledCls : 'cursor-pointer'
        }`}
      >
        <ChevronDown className={`h-3.5 w-3.5 transition-transform ${menuOpen ? 'rotate-180' : ''}`} />
      </button>

      {menuOpen && (
        <div
          className={`absolute right-0 top-full z-50 mt-1.5 w-64 rounded-xl border p-2.5 shadow-xl ${
            isDark
              ? 'bg-[#18181B] border-[#3F3F46] text-[#F1F5F9]'
              : 'bg-white border-[#CBD5E1] text-[#0F172A]'
          }`}
        >
          {/* Direction */}
          <div className="mb-2.5">
            <div
              className={`mb-1.5 text-[10px] font-semibold uppercase tracking-wider ${
                isDark ? 'text-[#94A3B8]' : 'text-[#64748B]'
              }`}
            >
              Direction
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { value: 'LR' as AutoLayoutDirection, label: 'Gauche → Droite', Icon: ArrowRight },
                  { value: 'TB' as AutoLayoutDirection, label: 'Haut → Bas', Icon: ArrowDown },
                ] as const
              ).map(({ value, label, Icon }) => {
                const active = prefs.direction === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => updatePref({ direction: value })}
                    className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition cursor-pointer ${
                      active
                        ? 'border-[#2563EB] bg-[#2563EB]/15 text-[#2563EB] dark:text-[#60A5FA]'
                        : isDark
                          ? 'border-[#27272A] bg-[#0F1117] text-[#CBD5E1] hover:bg-[#27272A]'
                          : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Espacement */}
          <div className="mb-2.5">
            <div
              className={`mb-1.5 text-[10px] font-semibold uppercase tracking-wider ${
                isDark ? 'text-[#94A3B8]' : 'text-[#64748B]'
              }`}
            >
              Espacement
            </div>
            <div className="grid grid-cols-3 gap-1">
              {SPACING_OPTIONS.map((opt) => {
                const active = prefs.spacing === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => updatePref({ spacing: opt.value })}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition cursor-pointer ${
                      active
                        ? 'border-[#2563EB] bg-[#2563EB]/15 text-[#2563EB] dark:text-[#60A5FA]'
                        : isDark
                          ? 'border-[#27272A] bg-[#0F1117] text-[#CBD5E1] hover:bg-[#27272A]'
                          : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#475569] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Options */}
          <div className={`space-y-1 border-t pt-2 ${isDark ? 'border-[#27272A]' : 'border-[#E2E8F0]'}`}>
            <button
              type="button"
              disabled={selectedCount < 2}
              onClick={() => setSelectionOnly((v) => !v)}
              title={
                selectedCount < 2
                  ? 'Sélectionne au moins 2 éléments (Shift+clic ou rectangle de sélection)'
                  : `Réorganiser uniquement les ${selectedCount} éléments sélectionnés`
              }
              className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition ${
                selectedCount < 2
                  ? 'opacity-45 cursor-not-allowed'
                  : isDark
                    ? 'hover:bg-[#27272A] cursor-pointer'
                    : 'hover:bg-[#F1F5F9] cursor-pointer'
              }`}
            >
              <span className="flex items-center gap-2">
                <MousePointerClick className="h-3.5 w-3.5 text-[#2563EB]" />
                <span>
                  Seulement la sélection
                  {selectedCount >= 2 ? ` (${selectedCount})` : ''}
                </span>
              </span>
              {selectionOnly && selectedCount >= 2 && <Check className="h-3.5 w-3.5 text-[#2563EB]" />}
            </button>

            <button
              type="button"
              disabled={pinnedCount === 0}
              onClick={() => updatePref({ respectPinned: !prefs.respectPinned })}
              title={
                pinnedCount === 0
                  ? "Aucun nœud épinglé dans cette vue (épingle un nœud depuis l'Inspecteur)"
                  : `Garder ${pinnedCount} nœud${pinnedCount > 1 ? 's' : ''} épinglé${pinnedCount > 1 ? 's' : ''} fixe${pinnedCount > 1 ? 's' : ''}`
              }
              className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition ${
                pinnedCount === 0
                  ? 'opacity-45 cursor-not-allowed'
                  : isDark
                    ? 'hover:bg-[#27272A] cursor-pointer'
                    : 'hover:bg-[#F1F5F9] cursor-pointer'
              }`}
            >
              <span className="flex items-center gap-2">
                <Pin className="h-3.5 w-3.5 text-[#2563EB]" />
                <span>
                  Respecter les nœuds épinglés
                  {pinnedCount > 0 ? ` (${pinnedCount})` : ''}
                </span>
              </span>
              {prefs.respectPinned && pinnedCount > 0 && <Check className="h-3.5 w-3.5 text-[#2563EB]" />}
            </button>
          </div>

          {/* Action button */}
          <div className={`mt-2 border-t pt-2 ${isDark ? 'border-[#27272A]' : 'border-[#E2E8F0]'}`}>
            <button
              type="button"
              onClick={() => void runAutoLayout()}
              className="flex w-full items-center justify-between rounded-lg bg-[#2563EB] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#1D4ED8] cursor-pointer transition"
            >
              <span>Appliquer maintenant</span>
              <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px]">Shift+L</kbd>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
