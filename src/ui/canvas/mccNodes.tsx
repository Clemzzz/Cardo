import { Handle, Position as RFPosition, type NodeProps } from '@xyflow/react';
import type { MccActor } from '../../core/types';

export function MccActorNode({ data, selected }: NodeProps) {
  const { actor, isDark } = data as unknown as { actor: MccActor; isDark: boolean };
  const isExternal = actor.kind === 'external';
  const isDomain = actor.kind === 'domain';

  return (
    <div
      className={`min-w-[165px] rounded-xl px-4 py-3 text-center text-xs transition-shadow ${
        isExternal ? 'border-2 border-dashed' : 'border'
      } ${
        selected
          ? 'border-[#0071E3] ring-2 ring-[#0071E3]/25 shadow-md'
          : isDark
            ? 'border-white/15 bg-[#2C2C2E] text-[#F5F5F7] shadow-sm'
            : isExternal
              ? 'border-[#86868B]/60 bg-[#FBFBFD] text-[#1D1D1F] shadow-[0_2px_8px_rgba(0,0,0,0.04)]'
              : 'border-black/[0.1] bg-white text-[#1D1D1F] shadow-[0_2px_10px_rgba(0,0,0,0.05)]'
      }`}
    >
      <Handle type="source" position={RFPosition.Left} id="left" className="!bg-[#0071E3] !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform" />
      <Handle type="source" position={RFPosition.Right} id="right" className="!bg-[#0071E3] !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform" />
      <Handle type="source" position={RFPosition.Top} id="top" className="!bg-[#0071E3] !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform" />
      <Handle type="source" position={RFPosition.Bottom} id="bottom" className="!bg-[#0071E3] !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform" />

      <div className="text-[9px] uppercase tracking-wider text-[#86868B] mb-0.5 font-medium">
        {isExternal ? 'Acteur externe' : isDomain ? 'Domaine' : 'Acteur interne'}
      </div>
      <div className="font-semibold tracking-tight">{actor.name}</div>
      {actor.description && <div className="mt-1 text-[10px] text-[#6E6E73] max-w-[180px]">{actor.description}</div>}
    </div>
  );
}

export const mccNodeTypes = {
  mccActor: MccActorNode,
};
