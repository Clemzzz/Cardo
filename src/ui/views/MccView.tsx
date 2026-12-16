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
import { LayoutDashboard } from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { mccNodeTypes } from '../canvas/mccNodes';
import { meriseEdgeTypes } from '../canvas/MeriseEdge';
import { computeAutoLayout, pickSmartHandles } from '../utils/layout';
import { fitCanvasView } from '../utils/viewportCenter';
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
    const pairCounts = new Map<string, number>();
    const pairSeen = new Map<string, number>();
    for (const f of project.mcc.flows) {
      const key = [f.sourceActorId, f.targetActorId].sort().join('__');
      pairCounts.set(key, (pairCounts.get(key) ?? 0) + 1);
    }

    const actorSize = { width: 180, height: 70 };
    return project.mcc.flows.map((f) => {
      const pSrc = posMap.get(f.sourceActorId) ?? { x: 0, y: 0 };
      const pTgt = posMap.get(f.targetActorId) ?? { x: 0, y: 0 };
      const smart = pickSmartHandles(pSrc, pTgt, actorSize, actorSize);
      const isSelected = selectedItem?.id === f.id;
      const strokeColor = isSelected ? (isDark ? '#3B82F6' : '#2563EB') : isDark ? '#71717A' : '#64748B';
      const pairKey = [f.sourceActorId, f.targetActorId].sort().join('__');
      const parallelTotal = pairCounts.get(pairKey) ?? 1;
      const parallelIndex = pairSeen.get(pairKey) ?? 0;
      pairSeen.set(pairKey, parallelIndex + 1);

      return {
        id: f.id,
        type: 'merise',
        source: f.sourceActorId,
        target: f.targetActorId,
        sourceHandle: smart.aHandle,
        targetHandle: smart.bHandle,
        selected: isSelected,
        markerEnd: { type: MarkerType.ArrowClosed, color: strokeColor, width: 16, height: 16 },
        data: {
          isDark,
          variant: 'bezier',
          badge: f.number,
          subBadge: f.label,
          accentColor: strokeColor,
          parallelIndex,
          parallelTotal,
          onSelect: () => setSelectedItem({ kind: 'mcc-flow', id: f.id }),
        },
      };
    });
  }, [project.mcc.actors, project.mcc.flows, selectedItem, isDark, setSelectedItem]);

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
      nodes.map((n) => ({ id: n.id, width: 200, height: 84 })),
      edges.map((e) => ({ source: e.source, target: e.target })),
      'LR',
      { undirected: true, nodesep: 90, ranksep: 180, edgesep: 45 }
    );
    applyMccPositions(pos);
    fitCanvasView('mcc');
  };

  return (
    <div className="h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={mccNodeTypes}
        edgeTypes={meriseEdgeTypes}
        connectionLineType={ConnectionLineType.Bezier}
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
