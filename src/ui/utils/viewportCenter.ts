import type { Position } from '../../core/types';

export type CanvasViewKey = 'mcd' | 'mld' | 'mcc' | 'mct';

type ViewportCenterGetter = () => Position | null;
type FitViewTrigger = () => void;

const getters = new Map<CanvasViewKey, ViewportCenterGetter>();
const fitTriggers = new Map<CanvasViewKey, FitViewTrigger>();

export function registerViewportCenter(view: CanvasViewKey, getter: ViewportCenterGetter): () => void {
  getters.set(view, getter);
  return () => {
    if (getters.get(view) === getter) {
      getters.delete(view);
    }
  };
}

export function registerFitView(view: CanvasViewKey, trigger: FitViewTrigger): () => void {
  fitTriggers.set(view, trigger);
  return () => {
    if (fitTriggers.get(view) === trigger) {
      fitTriggers.delete(view);
    }
  };
}

export function fitCanvasView(view: CanvasViewKey): void {
  const trigger = fitTriggers.get(view);
  if (trigger) {
    requestAnimationFrame(() => trigger());
  }
}

interface ViewportCenterOptions {
  width?: number;
  height?: number;
  existingPositions?: Position[];
}

const OVERLAP_THRESHOLD = 24;
const CASCADE_STEP = 28;
const MAX_CASCADE_STEPS = 12;

export function getViewportCenterPosition(
  view: CanvasViewKey,
  options: ViewportCenterOptions = {}
): Position | undefined {
  const getter = getters.get(view);
  if (!getter) return undefined;
  const center = getter();
  if (!center || !Number.isFinite(center.x) || !Number.isFinite(center.y)) return undefined;

  const { width = 0, height = 0, existingPositions = [] } = options;
  let x = Math.round(center.x - width / 2);
  let y = Math.round(center.y - height / 2);

  for (let step = 0; step < MAX_CASCADE_STEPS; step++) {
    const overlaps = existingPositions.some(
      (p) => Math.abs(p.x - x) < OVERLAP_THRESHOLD && Math.abs(p.y - y) < OVERLAP_THRESHOLD
    );
    if (!overlaps) break;
    x += CASCADE_STEP;
    y += CASCADE_STEP;
  }

  return { x, y };
}
