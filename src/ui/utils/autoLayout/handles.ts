import type { Position } from '../../../core/types';
import type { AutoLayoutDirection } from './types';

export interface SmartHandleOptions {
  /** Preferred layout flow direction; slightly biases ties toward the flow axis. */
  direction?: AutoLayoutDirection;
  /** Index of this edge among parallel edges sharing the same pair of nodes (0-based). */
  parallelIndex?: number;
  /** Total number of parallel edges sharing the same pair of nodes. */
  parallelTotal?: number;
}

const HANDLE_ORDER_HORIZONTAL: Array<{ aHandle: string; bHandle: string }> = [
  { aHandle: 'right', bHandle: 'left' },
  { aHandle: 'top', bHandle: 'top' },
  { aHandle: 'bottom', bHandle: 'bottom' },
  { aHandle: 'left', bHandle: 'right' },
];

const HANDLE_ORDER_HORIZONTAL_REV: Array<{ aHandle: string; bHandle: string }> = [
  { aHandle: 'left', bHandle: 'right' },
  { aHandle: 'top', bHandle: 'top' },
  { aHandle: 'bottom', bHandle: 'bottom' },
  { aHandle: 'right', bHandle: 'left' },
];

const HANDLE_ORDER_VERTICAL: Array<{ aHandle: string; bHandle: string }> = [
  { aHandle: 'bottom', bHandle: 'top' },
  { aHandle: 'right', bHandle: 'right' },
  { aHandle: 'left', bHandle: 'left' },
  { aHandle: 'top', bHandle: 'bottom' },
];

const HANDLE_ORDER_VERTICAL_REV: Array<{ aHandle: string; bHandle: string }> = [
  { aHandle: 'top', bHandle: 'bottom' },
  { aHandle: 'right', bHandle: 'right' },
  { aHandle: 'left', bHandle: 'left' },
  { aHandle: 'bottom', bHandle: 'top' },
];

export function pickSmartHandles(
  a: Position,
  b: Position,
  aSize?: { width: number; height: number },
  bSize?: { width: number; height: number },
  options?: SmartHandleOptions
): { aHandle: string; bHandle: string } {
  const ax = a.x + (aSize?.width ?? 0) / 2;
  const ay = a.y + (aSize?.height ?? 0) / 2;
  const bx = b.x + (bSize?.width ?? 0) / 2;
  const by = b.y + (bSize?.height ?? 0) / 2;
  const dx = bx - ax;
  const dy = by - ay;

  // Gently favor the layout's primary axis when dx and dy are similar
  const bias = options?.direction === 'LR' ? 1.15 : options?.direction === 'TB' ? 0.85 : 1;
  const horizontal = Math.abs(dx) * bias >= Math.abs(dy);

  const parallelTotal = options?.parallelTotal ?? 1;
  const parallelIndex = options?.parallelIndex ?? 0;

  if (parallelTotal > 1) {
    const candidates = horizontal
      ? dx >= 0
        ? HANDLE_ORDER_HORIZONTAL
        : HANDLE_ORDER_HORIZONTAL_REV
      : dy >= 0
        ? HANDLE_ORDER_VERTICAL
        : HANDLE_ORDER_VERTICAL_REV;
    return candidates[parallelIndex % candidates.length];
  }

  if (horizontal) {
    return dx >= 0 ? { aHandle: 'right', bHandle: 'left' } : { aHandle: 'left', bHandle: 'right' };
  }
  return dy >= 0 ? { aHandle: 'bottom', bHandle: 'top' } : { aHandle: 'top', bHandle: 'bottom' };
}
