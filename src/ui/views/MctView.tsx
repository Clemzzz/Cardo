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
import { mctNodeTypes } from '../canvas/mctNodes';
import { computeAutoLayout, pickSmartHandles } from '../utils/layout';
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

  const nodes: Node[] = useMemo(() => {
    const list: Node[] = [];
    for (const ev of project.mct.events) {
      list.push({
        id: ev.id,
        type: 'mctEvent',
        position: ev.position,
        selected: selectedItem?.id === ev.id,
        data: { event: ev, isDark },
      });
    }
    for (const sy of project.mct.syncs) {
      list.push({
        id: sy.id,
        type: 'mctSync',
        position: sy.position,
        selected: selectedItem?.id === sy.id,
        data: { sync: sy, isDark },
      });
    }
    for (const op of project.mct.operations) {
      list.push({
        id: op.id,
        type: 'mctOperation',
        position: op.position,
        selected: selectedItem?.id === op.id,
        data: { operation: op, isDark },
      });
    }
    return list;
  }, [project.mct, selectedItem, isDark]);

  const edges: Edge[] = useMemo(() => {
    const list: Edge[] = [];
    const posMap = new Map<string, { x: number; y: number }>();
    for (const e of project.mct.events) posMap.set(e.id, e.position);
    for (const s of project.mct.syncs) posMap.set(s.id, s.position);
    for (const o of project.mct.operations) posMap.set(o.id, o.position);

    for (const sy of project.mct.syncs) {
      for (const eid of sy.inputEventIds) {
        const smart = pickSmartHandles(posMap.get(eid) ?? { x: 0, y: 0 }, sy.position);
        list.push({
          id: `e_ev_sy_${eid}_${sy.id}`,
          source: eid,
          target: sy.id,
          sourceHandle: smart.aHandle,
          targetHandle: smart.bHandle,
          markerEnd: { type: MarkerType.ArrowClosed, color: '#5856D6' },
          style: { stroke: '#5856D6', strokeWidth: 1.75 },
        });
      }
      if (sy.operationId) {
        const smart = pickSmartHandles(sy.position, posMap.get(sy.operationId) ?? { x: 0, y: 0 });
        list.push({
          id: `e_sy_op_${sy.id}_${sy.operationId}`,
          source: sy.id,
          target: sy.operationId,
          sourceHandle: smart.aHandle,
          targetHandle: smart.bHandle,
          markerEnd: { type: MarkerType.ArrowClosed, color: '#0071E3' },
          style: { stroke: '#0071E3', strokeWidth: 2 },
        });
      }
    }
    for (const op of project.mct.operations) {
      for (const r of op.emissionRules) {
        for (const resId of r.resultEventIds) {
          const smart = pickSmartHandles(op.position, posMap.get(resId) ?? { x: 0, y: 0 });
          list.push({
            id: `e_op_ev_${op.id}_${r.id}_${resId}`,
            source: op.id,
            target: resId,
            sourceHandle: smart.aHandle,
            targetHandle: smart.bHandle,
            label: r.condition,
            markerEnd: { type: MarkerType.ArrowClosed, color: '#34C759' },
            style: { stroke: '#34C759', strokeWidth: 1.75 },
            labelStyle: { fill: isDark ? '#e2e8f0' : '#1D1D1F', fontSize: 10 },
            labelBgStyle: { fill: isDark ? '#1C1C1E' : '#F5F5F7', fillOpacity: 0.9 },
          });
        }
      }
    }
    return list;
  }, [project.mct, isDark]);

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      const updates: Record<string, { x: number; y: number }> = {};
      for (const c of changes) {
        if (c.type === 'position' && c.position) updates[c.id] = c.position;
      }
      if (Object.keys(updates).length > 0) applyMctPositions(updates);
    },
    [applyMctPositions]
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

  const handleAutoLayout = () => {
    const pos = computeAutoLayout(
      nodes.map((n) => ({ id: n.id, width: n.type === 'mctOperation' ? 250 : 180, height: 110 })),
      edges.map((e) => ({ source: e.source, target: e.target })),
      'TB'
    );
    applyMctPositions(pos);
  };

  return (
    <div className="h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={mctNodeTypes}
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
        onPaneClick={() => setSelectedItem(null)}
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
