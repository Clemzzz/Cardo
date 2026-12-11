import { useMemo, useCallback } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Panel,
  MarkerType,
  ConnectionMode,
  type Node,
  type Edge,
  type Connection,
  type NodeChange,
  BackgroundVariant,
} from '@xyflow/react';
import { LayoutDashboard } from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { mccNodeTypes } from '../canvas/mccNodes';
import { computeAutoLayout, pickSmartHandles } from '../utils/layout';

export function MccView() {
  const { project, theme, selectedItem, setSelectedItem, addMccFlow, updateMccFlow, applyMccPositions } = useProjectStore();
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

  const edges: Edge[] = useMemo(() => {
    const posMap = new Map(project.mcc.actors.map((a) => [a.id, a.position]));
    return project.mcc.flows.map((f) => {
      const pSrc = posMap.get(f.sourceActorId) ?? { x: 0, y: 0 };
      const pTgt = posMap.get(f.targetActorId) ?? { x: 0, y: 0 };
      const smart = pickSmartHandles(pSrc, pTgt);
      return {
        id: f.id,
        source: f.sourceActorId,
        target: f.targetActorId,
        sourceHandle: f.sourceHandle ?? smart.aHandle,
        targetHandle: f.targetHandle ?? smart.bHandle,
        label: `${f.number} : ${f.label}`,
        selected: selectedItem?.id === f.id,
        markerEnd: { type: MarkerType.ArrowClosed, color: selectedItem?.id === f.id ? '#0071E3' : '#34C759' },
        style: {
          stroke: selectedItem?.id === f.id ? '#0071E3' : '#34C759',
          strokeWidth: selectedItem?.id === f.id ? 2.5 : 1.75,
        },
        labelStyle: { fill: isDark ? '#e2e8f0' : '#1D1D1F', fontSize: 11, fontWeight: 600 },
        labelBgStyle: { fill: isDark ? '#1C1C1E' : '#F5F5F7', fillOpacity: 0.9 },
      };
    });
  }, [project.mcc.actors, project.mcc.flows, selectedItem, isDark]);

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
        addMccFlow(
          connection.source,
          connection.target,
          'Nouveau flux',
          connection.sourceHandle ?? undefined,
          connection.targetHandle ?? undefined
        );
      }
    },
    [addMccFlow]
  );

  const onReconnect = useCallback(
    (oldEdge: Edge, newConnection: Connection) => {
      if (newConnection.source && newConnection.target) {
        updateMccFlow(oldEdge.id, {
          sourceActorId: newConnection.source,
          targetActorId: newConnection.target,
          sourceHandle: newConnection.sourceHandle ?? undefined,
          targetHandle: newConnection.targetHandle ?? undefined,
        });
      }
    },
    [updateMccFlow]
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
        connectionMode={ConnectionMode.Loose}
        edgesReconnectable
        onNodesChange={onNodesChange}
        onConnect={onConnect}
        onReconnect={onReconnect}
        onNodeClick={(_, n) => setSelectedItem({ kind: 'mcc-actor', id: n.id })}
        onEdgeClick={(_, e) => setSelectedItem({ kind: 'mcc-flow', id: e.id })}
        onPaneClick={() => setSelectedItem(null)}
        fitView
        colorMode={theme}
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} color={isDark ? '#3A3A3C' : '#D2D2D7'} />
        <Controls />
        <MiniMap pannable zoomable />
        <Panel position="top-right">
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
        </Panel>
      </ReactFlow>
    </div>
  );
}
