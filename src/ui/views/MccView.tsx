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
import { useProjectStore } from '../../store/useProjectStore';
import { mccNodeTypes } from '../canvas/mccNodes';
import { meriseEdgeTypes } from '../canvas/MeriseEdge';
import {
  cancelLayoutAnimation,
  pickSmartHandles,
  useLayoutAnimationStore,
} from '../utils/autoLayout';
import { AutoLayoutButton } from '../components/AutoLayoutButton';
import { useCanvasMultiSelection } from '../utils/useCanvasMultiSelection';
import { CollabCursors } from '../components/CollabCursors';
import { ViewportCenterTracker } from '../components/ViewportCenterTracker';

export function MccView() {
  const { project, theme, selectedItem, setSelectedItem, addMccFlow, updateMccFlow, applyMccPositions } = useProjectStore();
  const isDark = theme === 'dark';
  const animPositions = useLayoutAnimationStore((s) => s.positionsByView.mcc);
  const { applySelectionChanges, clearSelection, isNodeSelected } = useCanvasMultiSelection(selectedItem?.id ?? null);

  const nodes: Node[] = useMemo(
    () =>
      project.mcc.actors.map((a) => ({
        id: a.id,
        type: 'mccActor',
        position: animPositions?.[a.id] ?? a.position,
        selected: isNodeSelected(a.id),
        data: { actor: a, isDark },
      })),
    [project.mcc.actors, isNodeSelected, isDark, animPositions]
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
      const isSelected = selectedItem?.id === f.id;
      const strokeColor = isSelected ? (isDark ? '#3B82F6' : '#2563EB') : isDark ? '#71717A' : '#64748B';
      const pairKey = [f.sourceActorId, f.targetActorId].sort().join('__');
      const parallelTotal = pairCounts.get(pairKey) ?? 1;
      const parallelIndex = pairSeen.get(pairKey) ?? 0;
      pairSeen.set(pairKey, parallelIndex + 1);
      const smart = pickSmartHandles(pSrc, pTgt, actorSize, actorSize, {
        parallelIndex,
        parallelTotal,
      });

      return {
        id: f.id,
        type: 'merise',
        source: f.sourceActorId,
        target: f.targetActorId,
        sourceHandle: f.sourceHandle ?? smart.aHandle,
        targetHandle: f.targetHandle ?? smart.bHandle,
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
      applySelectionChanges(changes);
      const updates: Record<string, { x: number; y: number }> = {};
      for (const c of changes) {
        if (c.type === 'position' && c.position) updates[c.id] = c.position;
      }
      if (Object.keys(updates).length > 0) {
        cancelLayoutAnimation('mcc');
        applyMccPositions(updates);
      }
    },
    [applyMccPositions, applySelectionChanges]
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
        onPaneClick={() => {
          clearSelection();
          setSelectedItem(null);
        }}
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
          <AutoLayoutButton view="mcc" />
        </Panel>
      </ReactFlow>
    </div>
  );
}
