import { Handle, Position as RFPosition, type NodeProps } from '@xyflow/react';
import type { MccActor } from '../../core/types';
import { PinnedBadge } from './PinnedBadge';

const HANDLE_CLS =
  '!bg-[#2563EB] !border-2 !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform';

export function MccActorNode({ data, selected }: NodeProps) {
  const { actor, isDark } = data as unknown as { actor: MccActor; isDark: boolean };
  const isExternal = actor.kind === 'external';
  const isDomain = actor.kind === 'domain';

  return (
    <div
      className={`merise-node relative min-w-[165px] rounded-lg px-4 py-3 text-center text-xs transition-shadow ${
        selected ? 'is-selected' : ''
      } ${isExternal ? 'border-2 border-dashed' : 'border'} ${
        selected
          ? 'border-[#2563EB] ring-2 ring-[#2563EB]/20 shadow-sm'
          : isDark
            ? 'border-[#3F3F46] bg-[#18181B] text-[#F1F5F9] shadow-sm'
            : isExternal
              ? 'border-[#94A3B8] bg-[#F8FAFC] text-[#0F172A]'
              : 'border-[#94A3B8] bg-white text-[#0F172A] shadow-[0_1px_3px_rgba(15,23,42,0.06)]'
      }`}
    >
      <Handle type="source" position={RFPosition.Left} id="left" className={HANDLE_CLS} />
      {actor.pinned && <PinnedBadge />}
      <Handle type="source" position={RFPosition.Right} id="right" className={HANDLE_CLS} />
      <Handle type="source" position={RFPosition.Top} id="top" className={HANDLE_CLS} />
      <Handle type="source" position={RFPosition.Bottom} id="bottom" className={HANDLE_CLS} />

      <div className="text-[10px] uppercase tracking-wider text-[#64748B] mb-0.5 font-medium">
        {isExternal ? 'Acteur externe' : isDomain ? 'Domaine' : 'Acteur interne'}
      </div>
      <div className="font-semibold tracking-tight text-[13px]">{actor.name}</div>
      {actor.description && <div className="mt-1 text-[11px] text-[#64748B] max-w-[180px]">{actor.description}</div>}
    </div>
  );
}

export const mccNodeTypes = {
  mccActor: MccActorNode,
};
