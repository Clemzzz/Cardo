import { useEffect } from 'react';
import { useReactFlow, useViewport } from '@xyflow/react';
import { useCollabStore } from '../../store/useCollabStore';
import type { ActiveView } from '../../store/useProjectStore';

interface CollabCursorsProps {
  view: ActiveView;
}

export function CollabCursors({ view }: CollabCursorsProps) {
  const { status, peers, broadcastCursor } = useCollabStore();
  const { screenToFlowPosition } = useReactFlow();
  const { x: vx, y: vy, zoom } = useViewport();

  useEffect(() => {
    if (status !== 'connected') return;
    const container = document.querySelector<HTMLElement>('.react-flow');
    if (!container) return;

    const onMove = (e: MouseEvent) => {
      const flowPos = screenToFlowPosition({ x: e.clientX, y: e.clientY });
      broadcastCursor({ x: Math.round(flowPos.x), y: Math.round(flowPos.y) });
    };
    const onLeave = () => {
      broadcastCursor(null);
    };

    container.addEventListener('mousemove', onMove);
    container.addEventListener('mouseleave', onLeave);
    return () => {
      container.removeEventListener('mousemove', onMove);
      container.removeEventListener('mouseleave', onLeave);
    };
  }, [status, screenToFlowPosition, broadcastCursor]);

  if (status !== 'connected') return null;

  const visiblePeers = peers.filter((p) => p.state.activeView === view && p.state.cursor !== null);
  if (visiblePeers.length === 0) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-40 overflow-hidden">
      {visiblePeers.map((peer) => {
        const cur = peer.state.cursor!;
        const left = cur.x * zoom + vx;
        const top = cur.y * zoom + vy;
        return (
          <div
            key={peer.clientId}
            className="absolute top-0 left-0 transition-transform duration-75 ease-out"
            style={{ transform: `translate3d(${left}px, ${top}px, 0)` }}
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" className="drop-shadow-xs">
              <path
                d="M1 1L6.2 14.5L8.4 8.7L14.2 6.5L1 1Z"
                fill={peer.state.color}
                stroke="#FFFFFF"
                strokeWidth="1.25"
                strokeLinejoin="round"
              />
            </svg>
            <div
              className="ml-3 -mt-1 inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium text-white shadow-xs"
              style={{ backgroundColor: peer.state.color }}
            >
              {peer.state.name}
            </div>
          </div>
        );
      })}
    </div>
  );
}
