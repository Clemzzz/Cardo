import { create } from 'zustand';
import type { Position } from '../../../core/types';
import type { AutoLayoutView } from './types';

interface LayoutAnimationState {
  positionsByView: Partial<Record<AutoLayoutView, Record<string, Position>>>;
  animatingView: AutoLayoutView | null;
}

export const useLayoutAnimationStore = create<LayoutAnimationState>(() => ({
  positionsByView: {},
  animatingView: null,
}));

const activeFrames = new Map<AutoLayoutView, number>();

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export function cancelLayoutAnimation(view?: AutoLayoutView): void {
  if (view) {
    const rafId = activeFrames.get(view);
    if (rafId !== undefined && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
    }
    activeFrames.delete(view);
    useLayoutAnimationStore.setState((s) => {
      if (!s.positionsByView[view] && s.animatingView !== view) return s;
      const nextMap = { ...s.positionsByView };
      delete nextMap[view];
      return {
        positionsByView: nextMap,
        animatingView: s.animatingView === view ? null : s.animatingView,
      };
    });
    return;
  }

  for (const rafId of activeFrames.values()) {
    if (typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(rafId);
    }
  }
  activeFrames.clear();
  useLayoutAnimationStore.setState({ positionsByView: {}, animatingView: null });
}

export function animateLayoutTransition(
  view: AutoLayoutView,
  fromPositions: Record<string, Position>,
  toPositions: Record<string, Position>,
  onComplete: () => void,
  durationMs = 300
): void {
  cancelLayoutAnimation(view);

  const ids = Object.keys(toPositions);
  const canAnimate =
    ids.length > 0 &&
    durationMs > 0 &&
    typeof requestAnimationFrame === 'function' &&
    typeof performance !== 'undefined';

  if (!canAnimate) {
    onComplete();
    return;
  }

  const startTime = performance.now();

  const step = (now: number) => {
    // Guard against cancellation
    if (!activeFrames.has(view)) return;

    const elapsed = now - startTime;
    const rawT = Math.min(1, elapsed / durationMs);
    const t = easeOutCubic(rawT);

    if (rawT >= 1) {
      activeFrames.delete(view);
      useLayoutAnimationStore.setState((s) => {
        const nextMap = { ...s.positionsByView };
        delete nextMap[view];
        return {
          positionsByView: nextMap,
          animatingView: s.animatingView === view ? null : s.animatingView,
        };
      });
      onComplete();
      return;
    }

    const framePositions: Record<string, Position> = {};
    for (const id of ids) {
      const target = toPositions[id];
      const start = fromPositions[id] ?? target;
      framePositions[id] = {
        x: start.x + (target.x - start.x) * t,
        y: start.y + (target.y - start.y) * t,
      };
    }

    useLayoutAnimationStore.setState((s) => ({
      positionsByView: { ...s.positionsByView, [view]: framePositions },
      animatingView: view,
    }));

    const nextRaf = requestAnimationFrame(step);
    activeFrames.set(view, nextRaf);
  };

  const initialRaf = requestAnimationFrame(step);
  activeFrames.set(view, initialRaf);
}
