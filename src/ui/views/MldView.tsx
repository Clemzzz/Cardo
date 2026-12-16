import { useMemo, useCallback } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Panel,
  MarkerType,
  ConnectionMode,
  ConnectionLineType,
  type Node,
  type Edge,
  type Connection,
  type NodeChange,
  BackgroundVariant,
} from '@xyflow/react';
import { LayoutDashboard, RefreshCw, AlertTriangle } from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { mldNodeTypes } from '../canvas/mldNodes';
import { meriseEdgeTypes } from '../canvas/MeriseEdge';
import { computeAutoLayout, pickSmartHandles } from '../utils/layout';
import { fitCanvasView } from '../utils/viewportCenter';
import { CollabCursors } from '../components/CollabCursors';
import { ViewportCenterTracker } from '../components/ViewportCenterTracker';

export function MldView() {
  const { project, theme, selectedItem, setSelectedItem, syncMldFromMcd, applyMldPositions, updateMldTable } = useProjectStore();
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
    const tblMap = new Map(project.mld.tables.map((t) => [t.id, t]));
    const getTblSize = (id: string) => {
      const tbl = tblMap.get(id);
      return { width: 220, height: 42 + Math.max(1, tbl?.columns.length ?? 0) * 22 };
    };
    for (const t of project.mld.tables) {
      for (const c of t.columns) {
        if (c.isForeignKey && c.references) {
          const pSrc = t.position;
          const pTgt = tblMap.get(c.references.tableId)?.position ?? { x: 0, y: 0 };
          const smart = pickSmartHandles(pSrc, pTgt, getTblSize(t.id), getTblSize(c.references.tableId));
          const fkColor = isDark ? '#60A5FA' : '#2563EB';
          list.push({
            id: `fk__${t.id}__${c.id}`,
            type: 'merise',
            source: t.id,
            target: c.references.tableId,
            sourceHandle: smart.aHandle,
            targetHandle: smart.bHandle,
            markerEnd: { type: MarkerType.ArrowClosed, color: fkColor, width: 16, height: 16 },
            data: {
              isDark,
              variant: 'smoothstep',
              badge: c.name,
              mono: true,
              accentColor: fkColor,
            },
            style: { strokeWidth: 1.85 },
          });
        }
      }
    }
    return list;
  }, [project.mld.tables, isDark]);

  const onReconnect = useCallback(
    (oldEdge: Edge, newConnection: Connection) => {
      const parts = oldEdge.id.split('__');
      if (parts.length !== 3) return;
      const [, tableId, colId] = parts;
      const tbl = project.mld.tables.find((t) => t.id === tableId);
      if (!tbl || newConnection.source !== tableId || newConnection.target !== oldEdge.target) return;
      const updatedCols = tbl.columns.map((c) =>
        c.id === colId && c.references
          ? {
              ...c,
              references: {
                ...c.references,
                sourceHandle: newConnection.sourceHandle ?? undefined,
                targetHandle: newConnection.targetHandle ?? undefined,
              },
            }
          : c
      );
      updateMldTable(tableId, { columns: updatedCols });
    },
    [project.mld.tables, updateMldTable]
  );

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
    const tblMap = new Map(project.mld.tables.map((t) => [t.id, t]));
    const pos = computeAutoLayout(
      nodes.map((n) => {
        const colCount = tblMap.get(n.id)?.columns.length ?? 0;
        return { id: n.id, width: 240, height: 52 + Math.max(1, colCount) * 24 };
      }),
      edges.map((e) => ({ source: e.source, target: e.target })),
      'LR',
      { nodesep: 90, ranksep: 170, edgesep: 45 }
    );
    applyMldPositions(pos);
    fitCanvasView('mld');
  };

  return (
    <div className="h-full w-full relative">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={mldNodeTypes}
        edgeTypes={meriseEdgeTypes}
        connectionLineType={ConnectionLineType.SmoothStep}
        connectionMode={ConnectionMode.Loose}
        edgesReconnectable
        onNodesChange={onNodesChange}
        onReconnect={onReconnect}
        onNodeClick={(_, node) => setSelectedItem({ kind: 'mld-table', id: node.id })}
        onPaneClick={() => setSelectedItem(null)}
        deleteKeyCode={null}
        fitView
        colorMode={theme}
      >
        <Background variant={BackgroundVariant.Dots} gap={16} size={1} color={isDark ? '#27272A' : '#CBD5E1'} />
        <Controls />
        <MiniMap pannable zoomable />
        <CollabCursors view="mld" />
        <ViewportCenterTracker view="mld" />

        {project.mld.isStale && (
          <Panel position="top-left">
            <div
              className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs shadow-xs ${
                isDark
                  ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                  : 'border-amber-300 bg-amber-50 text-amber-900'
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
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer shadow-xs ${
              isDark
                ? 'bg-[#18181B] border-[#3F3F46] text-[#F1F5F9] hover:bg-[#27272A]'
                : 'bg-white border-[#CBD5E1] text-[#334155] hover:bg-[#F8FAFC]'
            }`}
          >
            <LayoutDashboard className="h-3.5 w-3.5 text-[#2563EB]" /> Auto-layout
          </button>
          <button
            onClick={syncMldFromMcd}
            className="flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1D4ED8] cursor-pointer shadow-xs transition"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Synchroniser le MLD
          </button>
        </Panel>
      </ReactFlow>
    </div>
  );
}
