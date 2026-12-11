import { Handle, Position as RFPosition, type NodeProps } from '@xyflow/react';
import type { MldTable } from '../../core/types';

export function MldTableNode({ data, selected }: NodeProps) {
  const { table, isDark } = data as unknown as { table: MldTable; isDark: boolean };

  const accent =
    table.sourceKind === 'association'
      ? '#34C759'
      : table.sourceKind === 'inheritance'
        ? '#5856D6'
        : table.sourceKind === 'manual'
          ? '#FF9500'
          : '#0071E3';

  return (
    <div
      className={`min-w-[230px] rounded-xl border overflow-hidden text-xs transition-shadow ${
        selected
          ? 'border-[#0071E3] ring-2 ring-[#0071E3]/25 shadow-md'
          : isDark
            ? 'border-white/12 bg-[#2C2C2E] text-[#F5F5F7] shadow-md'
            : 'border-black/[0.09] bg-white text-[#1D1D1F] shadow-[0_2px_12px_rgba(0,0,0,0.06)]'
      }`}
    >
      <Handle type="source" position={RFPosition.Left} id="left" className="!bg-[#0071E3] !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform" />
      <Handle type="source" position={RFPosition.Right} id="right" className="!bg-[#0071E3] !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform" />
      <Handle type="source" position={RFPosition.Top} id="top" className="!bg-[#0071E3] !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform" />
      <Handle type="source" position={RFPosition.Bottom} id="bottom" className="!bg-[#0071E3] !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform" />

      <div
        className={`px-3.5 py-2 font-mono font-semibold flex items-center justify-between border-b ${
          isDark ? 'bg-[#3A3A3C] border-white/10 text-white' : 'bg-[#FBFBFD] border-black/[0.06] text-[#1D1D1F]'
        }`}
        style={{ borderTop: `3px solid ${accent}` }}
      >
        <span>{table.name}</span>
        <span className="text-[9px] uppercase font-sans font-medium text-[#86868B]">{table.sourceKind}</span>
      </div>

      <div className={`divide-y ${isDark ? 'divide-white/8 bg-[#2C2C2E]' : 'divide-black/[0.05] bg-white'}`}>
        {table.columns.map((col) => (
          <div key={col.id} className="flex items-center justify-between gap-3 px-3 py-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              {col.isPrimaryKey && (
                <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-amber-600">
                  PK
                </span>
              )}
              {col.isForeignKey && (
                <span className="rounded bg-[#0071E3]/12 px-1.5 py-0.5 text-[9px] font-semibold text-[#0071E3]">
                  FK
                </span>
              )}
              {col.isUnique && !col.isPrimaryKey && (
                <span className="rounded bg-indigo-500/12 px-1.5 py-0.5 text-[9px] font-semibold text-indigo-600">
                  UQ
                </span>
              )}
              <span className={`font-mono truncate ${col.isPrimaryKey ? 'underline font-semibold' : ''}`}>
                {col.name}
              </span>
            </div>
            <span className="font-mono text-[10px] text-[#86868B] shrink-0">
              {col.logicalType}
              {col.length ? `(${col.length})` : ''}
              {!col.nullable ? ' NN' : ''}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export const mldNodeTypes = {
  mldTable: MldTableNode,
};
