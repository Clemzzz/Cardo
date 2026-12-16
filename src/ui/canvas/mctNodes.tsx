import { Handle, Position as RFPosition, type NodeProps } from '@xyflow/react';
import type { MctEvent, MctOperation, MctSync } from '../../core/types';
import { PinnedBadge } from './PinnedBadge';

const HANDLE_CLS =
  '!bg-[#2563EB] !border-2 !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform';

export function MctEventNode({ data, selected }: NodeProps) {
  const { event, isDark } = data as unknown as { event: MctEvent; isDark: boolean };
  const isResult = event.kind === 'result';

  return (
    <div
      className={`merise-node relative min-w-[155px] max-w-[220px] rounded-full border px-4 py-2 text-center text-xs shadow-[0_1px_3px_rgba(15,23,42,0.05)] ${
        selected
          ? 'is-selected border-2 border-[#2563EB]'
          : isDark
            ? 'border-[#3F3F46] bg-[#18181B] text-[#F1F5F9]'
            : isResult
              ? 'border-emerald-500/50 bg-white text-[#0F172A]'
              : 'border-[#94A3B8] bg-white text-[#0F172A]'
      }`}
    >
      {event.pinned && <PinnedBadge />}
      <Handle type="source" position={RFPosition.Top} id="top" className={HANDLE_CLS} />
      <Handle type="source" position={RFPosition.Right} id="right" className={HANDLE_CLS} />
      <Handle type="source" position={RFPosition.Bottom} id="bottom" className={HANDLE_CLS} />
      <Handle type="source" position={RFPosition.Left} id="left" className={HANDLE_CLS} />
      <div className="font-medium">{event.name}</div>
    </div>
  );
}

export function MctSyncNode({ data, selected }: NodeProps) {
  const { sync, isDark } = data as unknown as { sync: MctSync; isDark?: boolean };
  return (
    <div
      className={`merise-node relative min-w-[90px] rounded-lg border px-3 py-1.5 text-center text-xs font-semibold shadow-xs ${
        selected
          ? 'is-selected border-2 border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
          : isDark
            ? 'border-[#3F3F46] bg-[#27272A] text-[#F1F5F9]'
            : 'border-[#94A3B8] bg-[#EFF3F8] text-[#0F172A]'
      }`}
    >
      {sync.pinned && <PinnedBadge />}
      <Handle type="source" position={RFPosition.Top} id="top" className={HANDLE_CLS} />
      <Handle type="source" position={RFPosition.Right} id="right" className={HANDLE_CLS} />
      <Handle type="source" position={RFPosition.Bottom} id="bottom" className={HANDLE_CLS} />
      <Handle type="source" position={RFPosition.Left} id="left" className={HANDLE_CLS} />
      {sync.expression}
    </div>
  );
}

export function MctOperationNode({ data, selected }: NodeProps) {
  const { operation, isDark } = data as unknown as { operation: MctOperation; isDark: boolean };
  return (
    <div
      className={`merise-node relative min-w-[235px] max-w-[290px] rounded-lg border text-xs shadow-[0_1px_3px_rgba(15,23,42,0.06)] ${
        selected
          ? 'is-selected border-2 border-[#2563EB]'
          : isDark
            ? 'border-[#3F3F46] bg-[#18181B] text-[#F1F5F9]'
            : 'border-[#94A3B8] bg-white text-[#0F172A]'
      }`}
    >
      {operation.pinned && <PinnedBadge />}
      <Handle type="source" position={RFPosition.Top} id="top" className={HANDLE_CLS} />
      <Handle type="source" position={RFPosition.Right} id="right" className={HANDLE_CLS} />
      <Handle type="source" position={RFPosition.Bottom} id="bottom" className={HANDLE_CLS} />
      <Handle type="source" position={RFPosition.Left} id="left" className={HANDLE_CLS} />
      <div
        className={`px-3.5 py-2 font-semibold text-center border-b ${
          isDark
            ? 'bg-[#27272A] border-[#3F3F46] text-[#F8FAFC]'
            : 'bg-[#EFF3F8] border-[#CBD5E1] text-[#0F172A]'
        }`}
      >
        {operation.name}
      </div>
      <div className={`px-3.5 py-2.5 space-y-1 border-b ${isDark ? 'border-[#27272A]' : 'border-[#E2E8F0]'}`}>
        {operation.actions.length === 0 ? (
          <div className="italic text-[#94A3B8] text-[11px]">Aucune action</div>
        ) : (
          operation.actions.map((act, i) => (
            <div key={i} className={`text-[11px] ${isDark ? 'text-[#CBD5E1]' : 'text-[#334155]'}`}>
              • {act}
            </div>
          ))
        )}
      </div>
      <div
        className={`flex divide-x text-[10px] font-medium ${
          isDark
            ? 'divide-[#27272A] bg-[#18181B] text-[#94A3B8]'
            : 'divide-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]'
        }`}
      >
        {operation.emissionRules.length === 0 ? (
          <div className="flex-1 px-2 py-1.5 text-center opacity-50">Sans règle d'émission</div>
        ) : (
          operation.emissionRules.map((r) => (
            <div key={r.id} className="flex-1 px-2 py-1.5 text-center truncate" title={r.condition}>
              {r.condition}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export const mctNodeTypes = {
  mctEvent: MctEventNode,
  mctSync: MctSyncNode,
  mctOperation: MctOperationNode,
};
