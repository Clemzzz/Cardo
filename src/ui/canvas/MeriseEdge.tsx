import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  type EdgeProps,
} from '@xyflow/react';

export type MeriseEdgeVariant = 'bezier' | 'smoothstep' | 'straight';

export interface MeriseEdgeData extends Record<string, unknown> {
  isDark?: boolean;
  variant?: MeriseEdgeVariant;
  badge?: string;
  subBadge?: string;
  underline?: boolean;
  mono?: boolean;
  accentColor?: string;
  dashed?: boolean;
  parallelIndex?: number;
  parallelTotal?: number;
  onSelect?: () => void;
}

export function MeriseEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  selected,
  markerEnd,
  style,
  data,
}: EdgeProps) {
  const edgeData = (data ?? {}) as MeriseEdgeData;
  const isDark = edgeData.isDark ?? false;
  const variant = edgeData.variant ?? 'bezier';
  const parallelTotal = edgeData.parallelTotal ?? 1;
  const parallelIndex = edgeData.parallelIndex ?? 0;

  let edgePath: string;
  let labelX: number;
  let labelY: number;

  if (parallelTotal > 1) {
    const offsetIdx = parallelIndex - (parallelTotal - 1) / 2;
    const dx = targetX - sourceX;
    const dy = targetY - sourceY;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const spread = offsetIdx * 64;
    const cx = (sourceX + targetX) / 2 + nx * spread;
    const cy = (sourceY + targetY) / 2 + ny * spread;
    edgePath = `M ${sourceX},${sourceY} Q ${cx},${cy} ${targetX},${targetY}`;
    labelX = 0.25 * sourceX + 0.5 * cx + 0.25 * targetX;
    labelY = 0.25 * sourceY + 0.5 * cy + 0.25 * targetY;
  } else if (variant === 'smoothstep') {
    [edgePath, labelX, labelY] = getSmoothStepPath({
      sourceX,
      sourceY,
      sourcePosition,
      targetX,
      targetY,
      targetPosition,
      borderRadius: 16,
    });
  } else if (variant === 'straight') {
    [edgePath, labelX, labelY] = getStraightPath({
      sourceX,
      sourceY,
      targetX,
      targetY,
    });
  } else {
    [edgePath, labelX, labelY] = getBezierPath({
      sourceX,
      sourceY,
      sourcePosition,
      targetX,
      targetY,
      targetPosition,
      curvature: 0.28,
    });
  }

  const baseStroke =
    (style?.stroke as string | undefined) ??
    edgeData.accentColor ??
    (isDark ? '#71717A' : '#64748B');
  const activeStroke = selected ? (isDark ? '#3B82F6' : '#2563EB') : baseStroke;
  const strokeWidth = selected ? 2.5 : ((style?.strokeWidth as number | undefined) ?? 1.85);

  return (
    <>
      {selected && (
        <path
          d={edgePath}
          fill="none"
          stroke={activeStroke}
          strokeOpacity={0.18}
          strokeWidth={8}
          strokeLinecap="round"
          className="pointer-events-none"
        />
      )}
      <BaseEdge
        id={id}
        path={edgePath}
        markerEnd={markerEnd}
        interactionWidth={24}
        style={{
          ...style,
          stroke: activeStroke,
          strokeWidth,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          strokeDasharray: edgeData.dashed ? '6 4' : style?.strokeDasharray,
        }}
      />

      {edgeData.badge && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            }}
            className="nodrag nopan pointer-events-auto"
          >
            <div
              onClick={
                edgeData.onSelect
                  ? (e) => {
                      e.stopPropagation();
                      edgeData.onSelect?.();
                    }
                  : undefined
              }
              className={`merise-edge-badge inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] leading-tight transition-all select-none ${
                edgeData.onSelect ? 'cursor-pointer' : ''
              } ${
                edgeData.mono ? 'font-mono text-[10.5px]' : 'font-semibold tabular-nums tracking-tight'
              } ${
                selected
                  ? 'border-[#2563EB] bg-[#2563EB] text-white shadow-[0_2px_8px_rgba(37,99,235,0.32)]'
                  : isDark
                    ? 'border-[#3F3F46] bg-[#18181B]/95 text-[#E2E8F0] shadow-[0_1px_4px_rgba(0,0,0,0.45)] hover:border-[#60A5FA]/70'
                    : 'border-[#CBD5E1] bg-white/95 text-[#1E293B] shadow-[0_1px_3px_rgba(15,23,42,0.08)] hover:border-[#2563EB]/60'
              }`}
            >
              <span className={edgeData.underline ? 'underline underline-offset-2' : ''}>
                {edgeData.badge}
              </span>
              {edgeData.subBadge && (
                <span
                  className={`font-normal ${
                    selected
                      ? 'text-white/85'
                      : isDark
                        ? 'text-[#94A3B8]'
                        : 'text-[#64748B]'
                  }`}
                >
                  · {edgeData.subBadge}
                </span>
              )}
            </div>
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const meriseEdgeTypes = {
  merise: MeriseEdge,
};
