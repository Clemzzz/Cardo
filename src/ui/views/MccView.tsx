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
  type Connection,
  type NodeChange,
  BackgroundVariant,
} from '@xyflow/react';
import { LayoutDashboard } from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { mccNodeTypes } from '../canvas/mccNodes';
import { computeAutoLayout } from '../utils/layout';

export function MccView() {
  const { project, theme, selectedItem, setSelectedItem, addMccFlow, applyMccPositions } = useProjectStore();
  const isDark = theme === 'dark';

  const nodes: Node[] = useMemo(
    () =>
      project.mcc.actors.map((a) => ({
        id: a.id,
        type: 'mccActor',
        position: a.position,
        selected: selectedItem?.id === a.id,
        data: { actor: a, isDark },
      })),
    [project.mcc.actors, selectedItem, isDark]
  );

  const edges: Edge[] = useMemo(
    () =>
      project.mcc.flows.map((f) => ({
        id: f.id,
        source: f.sourceActorId,
        target: f.targetActorId,
        label: `${f.number} : ${f.label}`,
        selected: selectedItem?.id === f.id,
        markerEnd: { type: MarkerType.ArrowClosed, color: selectedItem?.id === f.id ? '#38bdf8' : '#10b981' },
        style: {
          stroke: selectedItem?.id === f.id ? '#38bdf8' : '#10b981',
          strokeWidth: selectedItem?.id === f.id ? 2.5 : 1.75,
        },
        labelStyle: { fill: isDark ? '#e2e8f0' : '#0f172a', fontSize: 11, fontWeight: 600 },
        labelBgStyle: { fill: isDark ? '#0f172a' : '#f8fafc', fillOpacity: 0.9 },
      })),
    [project.mcc.flows, selectedItem, isDark]
  );

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      const updates: Record<string, { x: number; y: number }> = {};
      for (const c of changes) {
        if (c.type === 'position' && c.position) updates[c.id] = c.position;
      }
      if (Object.keys(updates).length > 0) applyMccPositions(updates);
    },
    [applyMccPositions]
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      if (connection.source && connection.target) {
        addMccFlow(connection.source, connection.target, 'Nouveau flux');
      }
    },
    [addMccFlow]
  );

  const handleAutoLayout = () => {
    const pos = computeAutoLayout(
      nodes.map((n) => ({ id: n.id, width: 200, height: 90 })),
      edges.map((e) => ({ source: e.source, target: e.target })),
      'LR'
    );
    applyMccPositions(pos);
  };

  return (
    <div className="h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={mccNodeTypes}
        onNodesChange={onNodesChange}
        onConnect={onConnect}
        onNodeClick={(_, n) => setSelectedItem({ kind: 'mcc-actor', id: n.id })}
        onEdgeClick={(_, e) => setSelectedItem({ kind: 'mcc-flow', id: e.id })}
        onPaneClick={() => setSelectedItem(null)}
        fitView
        colorMode={theme}
      >
        <Background variant={BackgroundVariant.Dots} gap={18} size={1} />
        <Controls />
        <MiniMap pannable zoomable />
        <Panel position="top-right">
          <button
            onClick={handleAutoLayout}
            className="flex items-center gap-1.5 rounded-md bg-slate-800/90 border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-700 cursor-pointer shadow"
          >
            <LayoutDashboard className="h-3.5 w-3.5 text-sky-400" /> Auto-layout
          </button>
        </Panel>
      </ReactFlow>
    </div>
  );
}
