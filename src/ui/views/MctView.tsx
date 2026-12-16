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
import { mctNodeTypes } from '../canvas/mctNodes';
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

export function MctView() {
  const {
    project,
    theme,
    selectedItem,
    setSelectedItem,
    updateMctSync,
    updateMctOperation,
    applyMctPositions,
  } = useProjectStore();
  const isDark = theme === 'dark';
  const animPositions = useLayoutAnimationStore((s) => s.positionsByView.mct);
  const { applySelectionChanges, clearSelection, isNodeSelected } = useCanvasMultiSelection(selectedItem?.id ?? null);

  const nodes: Node[] = useMemo(() => {
    const list: Node[] = [];
    for (const ev of project.mct.events) {
      list.push({
        id: ev.id,
        type: 'mctEvent',
        position: animPositions?.[ev.id] ?? ev.position,
        selected: isNodeSelected(ev.id),
        data: { event: ev, isDark },
      });
    }
    for (const sy of project.mct.syncs) {
      list.push({
        id: sy.id,
        type: 'mctSync',
        position: animPositions?.[sy.id] ?? sy.position,
        selected: isNodeSelected(sy.id),
        data: { sync: sy, isDark },
      });
    }
    for (const op of project.mct.operations) {
      list.push({
        id: op.id,
        type: 'mctOperation',
        position: animPositions?.[op.id] ?? op.position,
        selected: isNodeSelected(op.id),
        data: { operation: op, isDark },
      });
    }
    return list;
  }, [project.mct, isNodeSelected, isDark, animPositions]);

  const edges: Edge[] = useMemo(() => {
    const list: Edge[] = [];
    const posMap = new Map<string, { x: number; y: number }>();
    for (const e of project.mct.events) posMap.set(e.id, e.position);
    for (const s of project.mct.syncs) posMap.set(s.id, s.position);
    for (const o of project.mct.operations) posMap.set(o.id, o.position);

    const syncColor = isDark ? '#8B5CF6' : '#6D28D9';
    const opColor = isDark ? '#60A5FA' : '#2563EB';
    const resColor = isDark ? '#34D399' : '#10B981';

    for (const sy of project.mct.syncs) {
      for (const eid of sy.inputEventIds) {
        const smart = pickSmartHandles(posMap.get(eid) ?? { x: 0, y: 0 }, sy.position);
        list.push({
          id: `e_ev_sy_${eid}_${sy.id}`,
          type: 'merise',
          source: eid,
          target: sy.id,
          sourceHandle: smart.aHandle,
          targetHandle: smart.bHandle,
          markerEnd: { type: MarkerType.ArrowClosed, color: syncColor, width: 16, height: 16 },
          data: { isDark, variant: 'bezier', accentColor: syncColor },
          style: { strokeWidth: 1.85 },
        });
      }
      if (sy.operationId) {
        const smart = pickSmartHandles(sy.position, posMap.get(sy.operationId) ?? { x: 0, y: 0 });
        list.push({
          id: `e_sy_op_${sy.id}_${sy.operationId}`,
          type: 'merise',
          source: sy.id,
          target: sy.operationId,
          sourceHandle: smart.aHandle,
          targetHandle: smart.bHandle,
          markerEnd: { type: MarkerType.ArrowClosed, color: opColor, width: 16, height: 16 },
          data: { isDark, variant: 'bezier', accentColor: opColor },
          style: { strokeWidth: 2 },
        });
      }
    }
    for (const op of project.mct.operations) {
      for (const r of op.emissionRules) {
        for (const resId of r.resultEventIds) {
          const smart = pickSmartHandles(op.position, posMap.get(resId) ?? { x: 0, y: 0 });
          list.push({
            id: `e_op_ev_${op.id}_${r.id}_${resId}`,
            type: 'merise',
            source: op.id,
            target: resId,
            sourceHandle: smart.aHandle,
            targetHandle: smart.bHandle,
            markerEnd: { type: MarkerType.ArrowClosed, color: resColor, width: 16, height: 16 },
            data: {
              isDark,
              variant: 'bezier',
              badge: r.condition || undefined,
              accentColor: resColor,
            },
            style: { strokeWidth: 1.85 },
          });
        }
      }
    }
    return list;
  }, [project.mct, isDark]);

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      applySelectionChanges(changes);
      const updates: Record<string, { x: number; y: number }> = {};
      for (const c of changes) {
        if (c.type === 'position' && c.position) updates[c.id] = c.position;
      }
      if (Object.keys(updates).length > 0) {
        cancelLayoutAnimation('mct');
        applyMctPositions(updates);
      }
    },
    [applyMctPositions, applySelectionChanges]
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      const sync = project.mct.syncs.find((s) => s.id === connection.target);
      if (sync && project.mct.events.some((e) => e.id === connection.source)) {
        if (!sync.inputEventIds.includes(connection.source)) {
          updateMctSync(sync.id, { inputEventIds: [...sync.inputEventIds, connection.source] });
        }
        return;
      }
      const op = project.mct.operations.find((o) => o.id === connection.source);
      if (op && project.mct.events.some((e) => e.id === connection.target) && op.emissionRules.length > 0) {
        const first = op.emissionRules[0];
        if (!first.resultEventIds.includes(connection.target)) {
          const updated = op.emissionRules.map((r, i) =>
            i === 0 ? { ...r, resultEventIds: [...r.resultEventIds, connection.target!] } : r
          );
          updateMctOperation(op.id, { emissionRules: updated });
        }
      }
    },
    [project.mct, updateMctSync, updateMctOperation]
  );

  return (
    <div className="h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={mctNodeTypes}
        edgeTypes={meriseEdgeTypes}
        connectionLineType={ConnectionLineType.Bezier}
        connectionMode={ConnectionMode.Loose}
        onNodesChange={onNodesChange}
        onConnect={onConnect}
        onNodeClick={(_, n) => {
          const map: Record<string, any> = {
            mctEvent: 'mct-event',
            mctSync: 'mct-sync',
            mctOperation: 'mct-operation',
          };
          if (n.type && map[n.type]) setSelectedItem({ kind: map[n.type], id: n.id });
        }}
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
        <CollabCursors view="mct" />
        <ViewportCenterTracker view="mct" />
        <Panel position="top-right">
          <AutoLayoutButton view="mct" />
        </Panel>
      </ReactFlow>
    </div>
  );
}
