import { useMemo, useCallback } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Panel,
  ConnectionMode,
  ConnectionLineType,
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
import { meriseEdgeTypes } from '../canvas/MeriseEdge';
import { computeAutoLayout, pickSmartHandles } from '../utils/layout';
import { fitCanvasView } from '../utils/viewportCenter';
import { CollabCursors } from '../components/CollabCursors';
import { ViewportCenterTracker } from '../components/ViewportCenterTracker';

export function McdView() {
  const {
    project,
    theme,
    selectedItem,
    setSelectedItem,
    addMcdLink,
    connectMcdEntitiesWithAssociation,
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
    const entMap = new Map(project.mcd.entities.map((e) => [e.id, e]));
    const assocMap = new Map(project.mcd.associations.map((a) => [a.id, a]));
    const getEntSize = (id: string) => {
      const e = entMap.get(id);
      return { width: 180, height: 42 + Math.max(1, e?.attributes.length ?? 0) * 22 };
    };
    const getAssocSize = (id: string) => {
      const a = assocMap.get(id);
      const count = a?.attributes.length ?? 0;
      return { width: 130, height: count > 0 ? 44 + count * 20 : 40 };
    };

    // Group links between the same entity/association pair so reflexive links arc cleanly apart
    const pairCounts = new Map<string, number>();
    const pairSeen = new Map<string, number>();
    for (const l of project.mcd.links) {
      const key = `${l.entityId}__${l.associationId}`;
      pairCounts.set(key, (pairCounts.get(key) ?? 0) + 1);
    }

    for (const l of project.mcd.links) {
      const card = l.isRelativeIdentifier
        ? `(${l.cardinalityMin},${l.cardinalityMax})`
        : `${l.cardinalityMin},${l.cardinalityMax}`;
      const pEnt = entMap.get(l.entityId)?.position ?? { x: 0, y: 0 };
      const pAssoc = assocMap.get(l.associationId)?.position ?? { x: 0, y: 0 };
      const smart = pickSmartHandles(pEnt, pAssoc, getEntSize(l.entityId), getAssocSize(l.associationId));
      const pairKey = `${l.entityId}__${l.associationId}`;
      const parallelTotal = pairCounts.get(pairKey) ?? 1;
      const parallelIndex = pairSeen.get(pairKey) ?? 0;
      pairSeen.set(pairKey, parallelIndex + 1);

      list.push({
        id: l.id,
        type: 'merise',
        source: l.entityId,
        target: l.associationId,
        sourceHandle: smart.aHandle,
        targetHandle: smart.bHandle,
        selected: selectedItem?.id === l.id,
        data: {
          isDark,
          variant: 'bezier',
          badge: card,
          subBadge: l.role || undefined,
          underline: l.isRelativeIdentifier,
          accentColor: isDark ? '#71717A' : '#64748B',
          parallelIndex,
          parallelTotal,
          onSelect: () => setSelectedItem({ kind: 'mcd-link', id: l.id }),
        },
      });
    }

    for (const inh of project.mcd.inheritances) {
      const pParent = entMap.get(inh.parentEntityId)?.position ?? { x: 0, y: 0 };
      const smartParent = pickSmartHandles(pParent, inh.position, getEntSize(inh.parentEntityId), {
        width: 46,
        height: 40,
      });
      list.push({
        id: `edge_inh_parent_${inh.id}`,
        type: 'merise',
        source: inh.parentEntityId,
        target: inh.id,
        sourceHandle: smartParent.aHandle,
        targetHandle: 'top',
        data: {
          isDark,
          variant: 'bezier',
          accentColor: isDark ? '#818CF8' : '#6366F1',
        },
        style: { strokeWidth: 2 },
      });
      for (const cid of inh.childEntityIds) {
        const pChild = entMap.get(cid)?.position ?? { x: 0, y: 0 };
        const smartChild = pickSmartHandles(inh.position, pChild, { width: 46, height: 40 }, getEntSize(cid));
        const vertexHandle = pChild.x + 90 < inh.position.x + 23 ? 'bottom-left' : 'bottom-right';
        list.push({
          id: `edge_inh_child_${inh.id}_${cid}`,
          type: 'merise',
          source: inh.id,
          target: cid,
          sourceHandle: vertexHandle,
          targetHandle: smartChild.bHandle,
          data: {
            isDark,
            variant: 'bezier',
            accentColor: isDark ? '#818CF8' : '#6366F1',
            dashed: true,
          },
          style: { strokeWidth: 1.85 },
        });
      }
    }

    for (const cst of project.mcd.constraints) {
      const cstColor = isDark ? '#F59E0B' : '#D97706';
      const cstSize = { width: 40, height: 40 };
      if (cst.associationId) {
        const pAssoc = assocMap.get(cst.associationId)?.position ?? { x: 0, y: 0 };
        const smart = pickSmartHandles(cst.position, pAssoc, cstSize, getAssocSize(cst.associationId));
        list.push({
          id: `edge_cst_assoc_${cst.id}`,
          type: 'merise',
          source: cst.id,
          target: cst.associationId,
          sourceHandle: smart.aHandle,
          targetHandle: smart.bHandle,
          data: { isDark, variant: 'bezier', accentColor: cstColor, dashed: true },
          style: { strokeWidth: 1.65 },
        });
      }
      for (const sid of cst.sourceIds) {
        const isEnt = entMap.has(sid);
        const pSrc = (isEnt ? entMap.get(sid)?.position : assocMap.get(sid)?.position) ?? { x: 0, y: 0 };
        const smart = pickSmartHandles(pSrc, cst.position, isEnt ? getEntSize(sid) : getAssocSize(sid), cstSize);
        list.push({
          id: `edge_cst_src_${cst.id}_${sid}`,
          type: 'merise',
          source: sid,
          target: cst.id,
          sourceHandle: smart.aHandle,
          targetHandle: smart.bHandle,
          data: { isDark, variant: 'bezier', accentColor: cstColor },
          style: { strokeWidth: 1.85 },
        });
      }
      for (const tid of cst.targetIds) {
        const isEnt = entMap.has(tid);
        const pTgt = (isEnt ? entMap.get(tid)?.position : assocMap.get(tid)?.position) ?? { x: 0, y: 0 };
        const smart = pickSmartHandles(cst.position, pTgt, cstSize, isEnt ? getEntSize(tid) : getAssocSize(tid));
        list.push({
          id: `edge_cst_tgt_${cst.id}_${tid}`,
          type: 'merise',
          source: cst.id,
          target: tid,
          sourceHandle: smart.aHandle,
          targetHandle: smart.bHandle,
          markerEnd: { type: MarkerType.ArrowClosed, color: cstColor, width: 16, height: 16 },
          data: { isDark, variant: 'bezier', accentColor: cstColor },
          style: { strokeWidth: 1.85 },
        });
      }
      for (const pid of cst.pivotEntityIds ?? []) {
        const pPivot = entMap.get(pid)?.position ?? { x: 0, y: 0 };
        const smart = pickSmartHandles(pPivot, cst.position, getEntSize(pid), cstSize);
        list.push({
          id: `edge_cst_pivot_${cst.id}_${pid}`,
          type: 'merise',
          source: pid,
          target: cst.id,
          sourceHandle: smart.aHandle,
          targetHandle: smart.bHandle,
          data: { isDark, variant: 'bezier', accentColor: cstColor, dashed: true },
          style: { strokeWidth: 1.5 },
        });
      }
    }

    return list;
  }, [project.mcd, isDark, selectedItem, setSelectedItem]);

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
      } else if (isSrcEnt && isTgtEnt) {
        connectMcdEntitiesWithAssociation(
          connection.source,
          connection.target,
          connection.sourceHandle ?? undefined,
          connection.targetHandle ?? undefined
        );
      }
    },
    [project.mcd, addMcdLink, connectMcdEntitiesWithAssociation]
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
    const entMap = new Map(project.mcd.entities.map((e) => [e.id, e]));
    const assocMap = new Map(project.mcd.associations.map((a) => [a.id, a]));
    const layoutNodes = nodes.map((n) => {
      if (n.type === 'mcdEntity') {
        const attrCount = entMap.get(n.id)?.attributes.length ?? 0;
        return { id: n.id, width: 200, height: 48 + Math.max(1, attrCount) * 24 };
      }
      if (n.type === 'mcdAssociation') {
        const attrCount = assocMap.get(n.id)?.attributes.length ?? 0;
        return { id: n.id, width: 150, height: attrCount > 0 ? 52 + attrCount * 22 : 48 };
      }
      if (n.type === 'mcdInheritance') return { id: n.id, width: 60, height: 52 };
      if (n.type === 'mcdConstraint') return { id: n.id, width: 52, height: 52 };
      return { id: n.id, width: 240, height: 80 };
    });

    const layoutEdges = edges.map((e) => ({
      source: e.source,
      target: e.target,
      directed: e.id.startsWith('edge_inh_'),
    }));

    const pos = computeAutoLayout(layoutNodes, layoutEdges, 'LR', {
      undirected: true,
      nodesep: 90,
      ranksep: 160,
      edgesep: 45,
    });
    applyMcdPositions(pos);
    fitCanvasView('mcd');
  };

  return (
    <div className="relative h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={mcdNodeTypes}
        edgeTypes={meriseEdgeTypes}
        connectionLineType={ConnectionLineType.Bezier}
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
