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
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} color={isDark ? '#3A3A3C' : '#D2D2D7'} />
        <Controls />
        <MiniMap pannable zoomable />

        {project.mld.isStale && (
          <Panel position="top-left">
            <div
              className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs shadow-xs backdrop-blur-md ${
                isDark
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  : 'border-amber-500/30 bg-amber-50/95 text-amber-900'
              }`}
            >
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
              <span>Le MCD a changé depuis la dernière génération.</span>
              <button
                onClick={syncMldFromMcd}
                className="rounded-md bg-amber-500 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-amber-600 cursor-pointer"
              >
                Resynchroniser
              </button>
            </div>
          </Panel>
        )}

        <Panel position="top-right" className="flex items-center gap-2">
          <button
            onClick={handleAutoLayout}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium backdrop-blur-md transition cursor-pointer shadow-xs ${
              isDark
                ? 'bg-[#2C2C2E]/90 border-white/12 text-[#F5F5F7] hover:bg-[#3A3A3C]'
                : 'bg-white/90 border-black/[0.09] text-[#1D1D1F] hover:bg-white'
            }`}
          >
            <LayoutDashboard className="h-3.5 w-3.5 text-[#0071E3]" /> Auto-layout
          </button>
          <button
            onClick={syncMldFromMcd}
            className="flex items-center gap-1.5 rounded-lg bg-[#0071E3] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0077ED] cursor-pointer shadow-xs transition"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Synchroniser le MLD
          </button>
        </Panel>
      </ReactFlow>
    </div>
  );
}
