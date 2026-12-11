import { Handle, Position as RFPosition, type NodeProps } from '@xyflow/react';
import type { MccActor } from '../../core/types';

export function MccActorNode({ data, selected }: NodeProps) {
  const { actor, isDark } = data as unknown as { actor: MccActor; isDark: boolean };
  const isExternal = actor.kind === 'external';
  const isDomain = actor.kind === 'domain';

  return (
    <div
      className={`min-w-[160px] rounded-lg px-4 py-3 text-center text-xs shadow-md ${
        isExternal ? 'border-2 border-dashed' : 'border-2'
      } ${
        selected
          ? 'border-blue-400 ring-2 ring-blue-500/40'
          : isExternal
            ? isDark
              ? 'border-amber-500/80 bg-amber-950/30 text-amber-100'
              : 'border-amber-600 bg-amber-50 text-amber-950'
            : isDomain
              ? isDark
                ? 'border-violet-500 bg-violet-950/30 text-violet-100'
                : 'border-violet-600 bg-violet-50 text-violet-950'
              : isDark
                ? 'border-blue-500/80 bg-slate-900 text-slate-100'
                : 'border-blue-600 bg-blue-50 text-slate-900'
      }`}
    >
      <Handle type="target" position={RFPosition.Left} className="!bg-blue-400 !w-2.5 !h-2.5" />
      <Handle type="source" position={RFPosition.Right} className="!bg-blue-400 !w-2.5 !h-2.5" />
      <Handle type="target" position={RFPosition.Top} id="top" className="!bg-blue-400 !w-2.5 !h-2.5" />
      <Handle type="source" position={RFPosition.Bottom} id="bottom" className="!bg-blue-400 !w-2.5 !h-2.5" />

      <div className="text-[9px] uppercase tracking-wider opacity-60 mb-0.5">
        {isExternal ? 'Acteur externe' : isDomain ? 'Domaine' : 'Acteur interne'}
      </div>
      <div className="font-bold">{actor.name}</div>
      {actor.description && <div className="mt-1 text-[10px] opacity-70 max-w-[180px]">{actor.description}</div>}
    </div>
  );
}

export const mccNodeTypes = {
  mccActor: MccActorNode,
};
