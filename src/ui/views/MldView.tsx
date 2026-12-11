import { useMemo, useCallback } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Panel,
  MarkerType,
  type Node,
  type Edge,
  type NodeChange,
  BackgroundVariant,
} from '@xyflow/react';
import { LayoutDashboard, RefreshCw, AlertTriangle } from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { mldNodeTypes } from '../canvas/mldNodes';
import { computeAutoLayout } from '../utils/layout';

export function MldView() {
  const { project, theme, selectedItem, setSelectedItem, syncMldFromMcd, applyMldPositions } = useProjectStore();
  const isDark = theme === 'dark';

  const nodes: Node[] = useMemo(
    () =>
      project.mld.tables.map((t) => ({
        id: t.id,
        type: 'mldTable',
        position: t.position,
        selected: selectedItem?.id === t.id,
        data: { table: t, isDark },
      })),
    [project.mld.tables, selectedItem, isDark]
  );

  const edges: Edge[] = useMemo(() => {
    const list: Edge[] = [];
    for (const t of project.mld.tables) {
      for (const c of t.columns) {
        if (c.isForeignKey && c.references) {
          list.push({
            id: `fk_${t.id}_${c.id}`,
            source: t.id,
            target: c.references.tableId,
            label: c.name,
            markerEnd: { type: MarkerType.ArrowClosed, color: '#38bdf8' },
            style: { stroke: '#38bdf8', strokeWidth: 1.75 },
            labelStyle: { fill: isDark ? '#cbd5e1' : '#334155', fontSize: 10 },
            labelBgStyle: { fill: isDark ? '#0f172a' : '#f8fafc', fillOpacity: 0.85 },
          });
        }
      }
    }
    return list;
  }, [project.mld.tables, isDark]);

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      const updates: Record<string, { x: number; y: number }> = {};
      for (const c of changes) {
        if (c.type === 'position' && c.position) updates[c.id] = c.position;
      }
      if (Object.keys(updates).length > 0) applyMldPositions(updates);
    },
    [applyMldPositions]
  );

  const handleAutoLayout = () => {
    const pos = computeAutoLayout(
      nodes.map((n) => ({ id: n.id, width: 240, height: 160 })),
      edges.map((e) => ({ source: e.source, target: e.target })),
      'LR'
    );
    applyMldPositions(pos);
  };

  return (
    <div className="h-full w-full relative">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={mldNodeTypes}
        onNodesChange={onNodesChange}
        onNodeClick={(_, node) => setSelectedItem({ kind: 'mld-table', id: node.id })}
        onPaneClick={() => setSelectedItem(null)}
        fitView
        colorMode={theme}
      >
        <Background variant={BackgroundVariant.Dots} gap={18} size={1} />
        <Controls />
        <MiniMap pannable zoomable />

        {project.mld.isStale && (
          <Panel position="top-left">
            <div className="flex items-center gap-2 rounded-lg border border-amber-500/50 bg-amber-500/15 px-3 py-1.5 text-xs text-amber-300 shadow">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Le MCD a changé depuis la dernière génération.</span>
              <button
                onClick={syncMldFromMcd}
                className="rounded bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-slate-950 hover:bg-amber-400 cursor-pointer"
              >
                Resynchroniser
              </button>
            </div>
          </Panel>
        )}

        <Panel position="top-right" className="flex items-center gap-2">
          <button
            onClick={handleAutoLayout}
            className="flex items-center gap-1.5 rounded-md bg-slate-800/90 border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700 cursor-pointer shadow"
          >
            <LayoutDashboard className="h-3.5 w-3.5 text-sky-400" /> Auto-layout
          </button>
          <button
            onClick={syncMldFromMcd}
            className="flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 cursor-pointer shadow"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Générer / Synchroniser le MLD
          </button>
        </Panel>
      </ReactFlow>
    </div>
  );
}
