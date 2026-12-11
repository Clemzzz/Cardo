import { Handle, Position as RFPosition, type NodeProps } from '@xyflow/react';
import type { MctEvent, MctOperation, MctSync } from '../../core/types';

export function MctEventNode({ data, selected }: NodeProps) {
  const { event, isDark } = data as unknown as { event: MctEvent; isDark: boolean };
  const isResult = event.kind === 'result';

  return (
    <div
      className={`min-w-[150px] max-w-[210px] rounded-full border-2 px-4 py-2 text-center text-xs shadow ${
        selected
          ? 'border-blue-400 ring-2 ring-blue-500/40'
          : isResult
            ? isDark
              ? 'border-emerald-500 bg-emerald-950/40 text-emerald-100'
              : 'border-emerald-600 bg-emerald-50 text-emerald-950'
            : isDark
              ? 'border-amber-500 bg-amber-950/40 text-amber-100'
              : 'border-amber-600 bg-amber-50 text-amber-950'
      }`}
    >
      <Handle type="target" position={RFPosition.Top} className="!bg-amber-400 !w-2.5 !h-2.5" />
      <div className="font-medium">{event.name}</div>
      <Handle type="source" position={RFPosition.Bottom} className="!bg-amber-400 !w-2.5 !h-2.5" />
    </div>
  );
}

export function MctSyncNode({ data, selected }: NodeProps) {
  const { sync } = data as unknown as { sync: MctSync };
  return (
    <div
      className={`min-w-[90px] rounded-md border-2 px-3 py-1.5 text-center text-xs font-bold shadow ${
        selected
          ? 'border-violet-300 bg-violet-600 text-white ring-2 ring-violet-400/40'
          : 'border-violet-500 bg-violet-950/90 text-violet-200'
      }`}
    >
      <Handle type="target" position={RFPosition.Top} className="!bg-violet-400 !w-2.5 !h-2.5" />
      {sync.expression}
      <Handle type="source" position={RFPosition.Bottom} className="!bg-violet-400 !w-2.5 !h-2.5" />
    </div>
  );
}

export function MctOperationNode({ data, selected }: NodeProps) {
  const { operation, isDark } = data as unknown as { operation: MctOperation; isDark: boolean };
  return (
    <div
      className={`min-w-[230px] max-w-[280px] rounded-lg border-2 shadow-md overflow-hidden text-xs ${
        selected
          ? 'border-blue-400 ring-2 ring-blue-500/40'
          : isDark
            ? 'border-blue-600/80 bg-slate-900 text-slate-100'
            : 'border-blue-600 bg-white text-slate-900'
      }`}
    >
      <Handle type="target" position={RFPosition.Top} className="!bg-blue-400 !w-2.5 !h-2.5" />
      <div className="bg-blue-700 px-3 py-1.5 font-bold text-white text-center">{operation.name}</div>
      <div className={`px-3 py-2 space-y-1 border-b ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
        {operation.actions.length === 0 ? (
          <div className="italic opacity-40 text-[11px]">Aucune action</div>
        ) : (
          operation.actions.map((act, i) => (
            <div key={i} className="text-[11px]">• {act}</div>
          ))
        )}
      </div>
      <div className={`flex divide-x text-[10px] font-semibold ${isDark ? 'divide-slate-800 bg-slate-950/60' : 'divide-slate-200 bg-slate-50'}`}>
        {operation.emissionRules.length === 0 ? (
          <div className="flex-1 px-2 py-1 text-center opacity-50">Sans règle d'émission</div>
        ) : (
          operation.emissionRules.map((r) => (
            <div key={r.id} className="flex-1 px-2 py-1 text-center truncate" title={r.condition}>
              {r.condition}
            </div>
          ))
        )}
      </div>
      <Handle type="source" position={RFPosition.Bottom} className="!bg-emerald-400 !w-2.5 !h-2.5" />
    </div>
  );
}

export const mctNodeTypes = {
  mctEvent: MctEventNode,
  mctSync: MctSyncNode,
  mctOperation: MctOperationNode,
};
