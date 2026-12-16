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
import { CollabCursors } from '../components/CollabCursors';
import { ViewportCenterTracker } from '../components/ViewportCenterTracker';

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
        markerEnd: { type: MarkerType.ArrowClosed, color: selectedItem?.id === f.id ? '#2563EB' : '#64748B' },
        style: {
          stroke: selectedItem?.id === f.id ? '#2563EB' : '#94A3B8',
          strokeWidth: selectedItem?.id === f.id ? 2 : 1.5,
        },
        labelStyle: { fill: isDark ? '#E2E8F0' : '#334155', fontSize: 11, fontWeight: 500 },
        labelBgStyle: { fill: isDark ? '#0F1117' : '#F8FAFC', fillOpacity: 0.9 },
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
        deleteKeyCode={null}
        fitView
        colorMode={theme}
      >
        <Background variant={BackgroundVariant.Dots} gap={16} size={1} color={isDark ? '#27272A' : '#CBD5E1'} />
        <Controls />
        <MiniMap pannable zoomable />
        <CollabCursors view="mcc" />
        <ViewportCenterTracker view="mcc" />
        <Panel position="top-right">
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
        </Panel>
      </ReactFlow>
    </div>
  );
}
