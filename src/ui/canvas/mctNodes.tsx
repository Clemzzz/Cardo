import { Handle, Position as RFPosition, type NodeProps } from '@xyflow/react';
import type { MctEvent, MctOperation, MctSync } from '../../core/types';

export function MctEventNode({ data, selected }: NodeProps) {
  const { event, isDark } = data as unknown as { event: MctEvent; isDark: boolean };
  const isResult = event.kind === 'result';

  return (
    <div
      className={`min-w-[155px] max-w-[220px] rounded-full border px-4 py-2 text-center text-xs shadow-[0_2px_8px_rgba(0,0,0,0.05)] ${
        selected
          ? 'border-[#0071E3] ring-2 ring-[#0071E3]/25'
          : isDark
            ? 'border-white/15 bg-[#2C2C2E] text-[#F5F5F7]'
            : isResult
              ? 'border-emerald-500/35 bg-white text-[#1D1D1F]'
              : 'border-amber-500/35 bg-white text-[#1D1D1F]'
      }`}
    >
      <Handle type="source" position={RFPosition.Top} id="top" className="!bg-[#0071E3] !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform" />
      <Handle type="source" position={RFPosition.Right} id="right" className="!bg-[#0071E3] !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform" />
      <Handle type="source" position={RFPosition.Bottom} id="bottom" className="!bg-[#0071E3] !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform" />
      <Handle type="source" position={RFPosition.Left} id="left" className="!bg-[#0071E3] !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform" />
      <div className="font-medium">{event.name}</div>
    </div>
  );
}

export function MctSyncNode({ data, selected }: NodeProps) {
  const { sync, isDark } = data as unknown as { sync: MctSync; isDark?: boolean };
  return (
    <div
      className={`min-w-[90px] rounded-lg border px-3 py-1.5 text-center text-xs font-semibold shadow-xs ${
        selected
          ? 'border-[#0071E3] bg-[#0071E3] text-white ring-2 ring-[#0071E3]/25'
          : isDark
            ? 'border-white/15 bg-[#3A3A3C] text-[#F5F5F7]'
            : 'border-black/[0.12] bg-[#F5F5F7] text-[#1D1D1F]'
      }`}
    >
      <Handle type="source" position={RFPosition.Top} id="top" className="!bg-[#0071E3] !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform" />
      <Handle type="source" position={RFPosition.Right} id="right" className="!bg-[#0071E3] !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform" />
      <Handle type="source" position={RFPosition.Bottom} id="bottom" className="!bg-[#0071E3] !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform" />
      <Handle type="source" position={RFPosition.Left} id="left" className="!bg-[#0071E3] !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform" />
      {sync.expression}
    </div>
  );
}

export function MctOperationNode({ data, selected }: NodeProps) {
  const { operation, isDark } = data as unknown as { operation: MctOperation; isDark: boolean };
  return (
    <div
      className={`min-w-[235px] max-w-[290px] rounded-xl border overflow-hidden text-xs shadow-[0_2px_12px_rgba(0,0,0,0.06)] ${
        selected
          ? 'border-[#0071E3] ring-2 ring-[#0071E3]/25'
          : isDark
            ? 'border-white/12 bg-[#2C2C2E] text-[#F5F5F7]'
            : 'border-black/[0.09] bg-white text-[#1D1D1F]'
      }`}
    >
      <Handle type="source" position={RFPosition.Top} id="top" className="!bg-[#0071E3] !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform" />
      <Handle type="source" position={RFPosition.Right} id="right" className="!bg-[#0071E3] !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform" />
      <Handle type="source" position={RFPosition.Bottom} id="bottom" className="!bg-[#0071E3] !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform" />
      <Handle type="source" position={RFPosition.Left} id="left" className="!bg-[#0071E3] !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform" />
      <div
        className={`px-3.5 py-2 font-semibold text-center border-b ${
          isDark ? 'bg-[#3A3A3C] border-white/10 text-white' : 'bg-[#FBFBFD] border-black/[0.06] text-[#1D1D1F]'
        }`}
        style={{ borderTop: '3px solid #0071E3' }}
      >
        {operation.name}
      </div>
      <div className={`px-3.5 py-2.5 space-y-1 border-b ${isDark ? 'border-white/8' : 'border-black/[0.06]'}`}>
        {operation.actions.length === 0 ? (
          <div className="italic text-[#86868B] text-[11px]">Aucune action</div>
        ) : (
          operation.actions.map((act, i) => (
            <div key={i} className="text-[11px] text-[#4A4A4F] dark:text-[#D1D1D6]">
              • {act}
            </div>
          ))
        )}
      </div>
      <div
        className={`flex divide-x text-[10px] font-medium ${
          isDark
            ? 'divide-white/8 bg-[#242426] text-[#AEAEB2]'
            : 'divide-black/[0.06] bg-[#FBFBFD] text-[#6E6E73]'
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
