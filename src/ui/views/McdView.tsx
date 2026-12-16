import { useMemo, useCallback } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Panel,
  ConnectionMode,
  MarkerType,
  type Node,
  type Edge,
  type Connection,
  type NodeChange,
  BackgroundVariant,
} from '@xyflow/react';
import { LayoutDashboard, RefreshCw } from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { mcdNodeTypes } from '../canvas/mcdNodes';
import { computeAutoLayout, pickSmartHandles } from '../utils/layout';
import { CollabCursors } from '../components/CollabCursors';
import { ViewportCenterTracker } from '../components/ViewportCenterTracker';

export function McdView() {
  const {
    project,
    theme,
    selectedItem,
    setSelectedItem,
    addMcdLink,
    updateMcdLink,
    applyMcdPositions,
    syncMldFromMcd,
    setActiveView,
    resetToSample,
  } = useProjectStore();
  const isDark = theme === 'dark';
  const isCanvasEmpty =
    project.mcd.entities.length === 0 &&
    project.mcd.associations.length === 0 &&
    project.mcd.notes.length === 0;

  const dictMap = useMemo(() => new Map(project.dictionary.map((d) => [d.id, d])), [project.dictionary]);

  const nodes: Node[] = useMemo(() => {
    const list: Node[] = [];
    for (const e of project.mcd.entities) {
      list.push({
        id: e.id,
        type: 'mcdEntity',
        position: e.position,
        selected: selectedItem?.id === e.id,
        data: { entity: e, dictMap, isDark },
      });
    }
    for (const a of project.mcd.associations) {
      list.push({
        id: a.id,
        type: 'mcdAssociation',
        position: a.position,
        selected: selectedItem?.id === a.id,
        data: { association: a, dictMap, isDark },
      });
    }
    for (const inh of project.mcd.inheritances) {
      list.push({
        id: inh.id,
        type: 'mcdInheritance',
        position: inh.position,
        selected: selectedItem?.id === inh.id,
        data: { inheritance: inh, isDark },
      });
    }
    for (const cst of project.mcd.constraints) {
      list.push({
        id: cst.id,
        type: 'mcdConstraint',
        position: cst.position,
        selected: selectedItem?.id === cst.id,
        data: { constraint: cst, isDark },
      });
    }
    for (const note of project.mcd.notes) {
      list.push({
        id: note.id,
        type: 'mcdNote',
        position: note.position,
        selected: selectedItem?.id === note.id,
        data: { note, isDark },
      });
    }
    return list;
  }, [project.mcd, dictMap, isDark, selectedItem]);

  const edges: Edge[] = useMemo(() => {
    const list: Edge[] = [];
    const entPos = new Map(project.mcd.entities.map((e) => [e.id, e.position]));
    const assocPos = new Map(project.mcd.associations.map((a) => [a.id, a.position]));

    for (const l of project.mcd.links) {
      const card = l.isRelativeIdentifier
        ? `(${l.cardinalityMin},${l.cardinalityMax})`
        : `${l.cardinalityMin},${l.cardinalityMax}`;
      const label = l.role ? `${card} [${l.role}]` : card;
      const pEnt = entPos.get(l.entityId) ?? { x: 0, y: 0 };
      const pAssoc = assocPos.get(l.associationId) ?? { x: 0, y: 0 };
      const smart = pickSmartHandles(pEnt, pAssoc);

      list.push({
        id: l.id,
        type: 'straight',
        source: l.entityId,
        target: l.associationId,
        sourceHandle: l.entityHandle ?? smart.aHandle,
        targetHandle: l.associationHandle ?? smart.bHandle,
        label,
        selected: selectedItem?.id === l.id,
        style: {
          stroke: selectedItem?.id === l.id ? '#2563EB' : isDark ? '#64748B' : '#94A3B8',
          strokeWidth: selectedItem?.id === l.id ? 2 : 1.5,
        },
        labelStyle: {
          fill: isDark ? '#E2E8F0' : '#334155',
          fontWeight: 500,
          fontSize: 12,
          textDecoration: l.isRelativeIdentifier ? 'underline' : undefined,
        },
        labelBgStyle: {
          fill: isDark ? '#0F1117' : '#F8FAFC',
          fillOpacity: 0.9,
        },
      });
    }

    for (const inh of project.mcd.inheritances) {
      const pParent = entPos.get(inh.parentEntityId) ?? { x: 0, y: 0 };
      const smartParent = pickSmartHandles(pParent, inh.position);
      list.push({
        id: `edge_inh_parent_${inh.id}`,
        type: 'straight',
        source: inh.parentEntityId,
        target: inh.id,
        sourceHandle: smartParent.aHandle,
        targetHandle: 'top',
        style: { stroke: '#6366f1', strokeWidth: 1.75 },
      });
      for (const cid of inh.childEntityIds) {
        const pChild = entPos.get(cid) ?? { x: 0, y: 0 };
        const smartChild = pickSmartHandles(inh.position, pChild);
        const vertexHandle = pChild.x + 90 < inh.position.x + 23 ? 'bottom-left' : 'bottom-right';
        list.push({
          id: `edge_inh_child_${inh.id}_${cid}`,
          type: 'straight',
          source: inh.id,
          target: cid,
          sourceHandle: vertexHandle,
          targetHandle: smartChild.bHandle,
          style: { stroke: '#6366f1', strokeWidth: 1.75, strokeDasharray: '4 3' },
        });
      }
    }

    for (const cst of project.mcd.constraints) {
      if (cst.associationId) {
        const pAssoc = assocPos.get(cst.associationId) ?? { x: 0, y: 0 };
        const smart = pickSmartHandles(cst.position, pAssoc);
        list.push({
          id: `edge_cst_assoc_${cst.id}`,
          source: cst.id,
          target: cst.associationId,
          sourceHandle: smart.aHandle,
          targetHandle: smart.bHandle,
          style: { stroke: '#d97706', strokeWidth: 1.5, strokeDasharray: '4 3' },
        });
      }
      for (const sid of cst.sourceIds) {
        const pSrc = entPos.get(sid) ?? assocPos.get(sid) ?? { x: 0, y: 0 };
        const smart = pickSmartHandles(pSrc, cst.position);
        list.push({
          id: `edge_cst_src_${cst.id}_${sid}`,
          source: sid,
          target: cst.id,
          sourceHandle: smart.aHandle,
          targetHandle: smart.bHandle,
          style: { stroke: '#d97706', strokeWidth: 1.75 },
        });
      }
      for (const tid of cst.targetIds) {
        const pTgt = entPos.get(tid) ?? assocPos.get(tid) ?? { x: 0, y: 0 };
        const smart = pickSmartHandles(cst.position, pTgt);
        list.push({
          id: `edge_cst_tgt_${cst.id}_${tid}`,
          source: cst.id,
          target: tid,
          sourceHandle: smart.aHandle,
          targetHandle: smart.bHandle,
          markerEnd: { type: MarkerType.ArrowClosed, color: '#d97706' },
          style: { stroke: '#d97706', strokeWidth: 1.75 },
        });
      }
      for (const pid of cst.pivotEntityIds ?? []) {
        const pPivot = entPos.get(pid) ?? { x: 0, y: 0 };
        const smart = pickSmartHandles(pPivot, cst.position);
        list.push({
          id: `edge_cst_pivot_${cst.id}_${pid}`,
          source: pid,
          target: cst.id,
          sourceHandle: smart.aHandle,
          targetHandle: smart.bHandle,
          style: { stroke: '#d97706', strokeWidth: 1.4, strokeDasharray: '3 3' },
        });
      }
    }

    return list;
  }, [project.mcd, isDark, selectedItem]);

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => {
      const updates: Record<string, { x: number; y: number }> = {};
      for (const c of changes) {
        if (c.type === 'position' && c.position) {
          updates[c.id] = c.position;
        }
      }
      if (Object.keys(updates).length > 0) {
        applyMcdPositions(updates);
      }
    },
    [applyMcdPositions]
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target) return;
      const isSrcEnt = project.mcd.entities.some((e) => e.id === connection.source);
      const isTgtAssoc = project.mcd.associations.some((a) => a.id === connection.target);
      const isSrcAssoc = project.mcd.associations.some((a) => a.id === connection.source);
      const isTgtEnt = project.mcd.entities.some((e) => e.id === connection.target);

      if (isSrcEnt && isTgtAssoc) {
        addMcdLink(
          connection.source,
          connection.target,
          connection.sourceHandle ?? undefined,
          connection.targetHandle ?? undefined
        );
      } else if (isSrcAssoc && isTgtEnt) {
        addMcdLink(
          connection.target,
          connection.source,
          connection.targetHandle ?? undefined,
          connection.sourceHandle ?? undefined
        );
      }
    },
    [project.mcd, addMcdLink]
  );

  const onReconnect = useCallback(
    (oldEdge: Edge, newConnection: Connection) => {
      if (!newConnection.source || !newConnection.target) return;
      const isSrcEnt = project.mcd.entities.some((e) => e.id === newConnection.source);
      const isTgtAssoc = project.mcd.associations.some((a) => a.id === newConnection.target);
      const isSrcAssoc = project.mcd.associations.some((a) => a.id === newConnection.source);
      const isTgtEnt = project.mcd.entities.some((e) => e.id === newConnection.target);

      if (isSrcEnt && isTgtAssoc) {
        updateMcdLink(oldEdge.id, {
          entityId: newConnection.source,
          associationId: newConnection.target,
          entityHandle: newConnection.sourceHandle ?? undefined,
          associationHandle: newConnection.targetHandle ?? undefined,
        });
      } else if (isSrcAssoc && isTgtEnt) {
        updateMcdLink(oldEdge.id, {
          entityId: newConnection.target,
          associationId: newConnection.source,
          entityHandle: newConnection.targetHandle ?? undefined,
          associationHandle: newConnection.sourceHandle ?? undefined,
        });
      }
    },
    [project.mcd, updateMcdLink]
  );

  const handleAutoLayout = () => {
    const pos = computeAutoLayout(
      nodes.map((n) => ({ id: n.id, width: n.type === 'mcdEntity' ? 210 : 150, height: 120 })),
      edges.map((e) => ({ source: e.source, target: e.target })),
      'LR'
    );
    applyMcdPositions(pos);
  };

  return (
    <div className="relative h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={mcdNodeTypes}
        connectionMode={ConnectionMode.Loose}
        edgesReconnectable
        onNodesChange={onNodesChange}
        onConnect={onConnect}
        onReconnect={onReconnect}
        onNodeClick={(_, node) => {
          const map: Record<string, any> = {
            mcdEntity: 'mcd-entity',
            mcdAssociation: 'mcd-association',
            mcdInheritance: 'mcd-inheritance',
            mcdConstraint: 'mcd-constraint',
            mcdNote: 'mcd-note',
          };
          if (node.type && map[node.type]) {
            setSelectedItem({ kind: map[node.type], id: node.id });
          }
        }}
        onEdgeClick={(_, edge) => {
          if (project.mcd.links.some((l) => l.id === edge.id)) {
            setSelectedItem({ kind: 'mcd-link', id: edge.id });
          }
        }}
        onPaneClick={() => setSelectedItem(null)}
        deleteKeyCode={null}
        fitView
        colorMode={theme}
      >
        <Background variant={BackgroundVariant.Dots} gap={16} size={1} color={isDark ? '#27272A' : '#CBD5E1'} />
        <Controls />
        <MiniMap pannable zoomable />
        <CollabCursors view="mcd" />
        <ViewportCenterTracker view="mcd" />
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
            onClick={() => {
              syncMldFromMcd();
              setActiveView('mld');
            }}
            className="flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1D4ED8] cursor-pointer shadow-xs transition"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Générer le MLD
          </button>
        </Panel>
      </ReactFlow>

      {isCanvasEmpty && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
          <div
            className={`pointer-events-auto flex flex-col items-center gap-2 rounded-xl border px-5 py-4 text-center ${
              isDark
                ? 'bg-[#18181B]/95 border-[#27272A] text-[#CBD5E1]'
                : 'bg-white/95 border-[#E2E8F0] text-[#475569]'
            }`}
          >
            <p className="text-[13px]">
              Canevas vierge — ajoute une entité depuis les outils à gauche.
            </p>
            <button
              type="button"
              onClick={() => {
                resetToSample();
                setActiveView('mcd');
              }}
              className={`text-[13px] font-medium underline-offset-4 hover:underline cursor-pointer transition rounded px-1 py-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 ${
                isDark ? 'text-[#60A5FA] hover:text-[#93C5FD]' : 'text-[#2563EB] hover:text-[#1D4ED8]'
              }`}
            >
              Essayer avec un exemple
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
