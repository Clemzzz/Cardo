import { useEffect } from 'react';
import { useReactFlow, useStore } from '@xyflow/react';
import { registerViewportCenter, type CanvasViewKey } from '../utils/viewportCenter';

interface ViewportCenterTrackerProps {
  view: CanvasViewKey;
}

export function ViewportCenterTracker({ view }: ViewportCenterTrackerProps) {
  const { screenToFlowPosition } = useReactFlow();
  const domNode = useStore((s) => s.domNode);

  useEffect(() => {
    return registerViewportCenter(view, () => {
      const el = domNode ?? document.querySelector<HTMLElement>('.react-flow');
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      return screenToFlowPosition({
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      });
    });
  }, [view, domNode, screenToFlowPosition]);

  return null;
}
