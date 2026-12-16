import { Handle, Position as RFPosition, type NodeProps } from '@xyflow/react';
import type { MldTable } from '../../core/types';
import { PinnedBadge } from './PinnedBadge';

const HANDLE_CLS =
  '!bg-[#2563EB] !border-2 !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform';

export function MldTableNode({ data, selected }: NodeProps) {
  const { table, isDark } = data as unknown as { table: MldTable; isDark: boolean };
  const corner =
    'pointer-events-none absolute h-2 w-2 bg-white border-2 border-[#2563EB] rounded-[1px] z-10';

  return (
    <div className={`merise-node relative min-w-[235px] text-xs ${selected ? 'is-selected' : ''}`}>
      {selected && (
        <>
          <span className={`${corner} -top-[5px] -left-[5px]`} />
          <span className={`${corner} -top-[5px] -right-[5px]`} />
          <span className={`${corner} -bottom-[5px] -left-[5px]`} />
          <span className={`${corner} -bottom-[5px] -right-[5px]`} />
        </>
      )}
      {table.pinned && <PinnedBadge />}

      <div
        className={`rounded-lg overflow-hidden ${
          selected
            ? isDark
              ? 'border-2 border-[#3B82F6] bg-[#18181B] text-[#F1F5F9] shadow-md'
              : 'border-2 border-[#2563EB] bg-white text-[#0F172A] shadow-sm'
            : isDark
              ? 'border border-[#3F3F46] bg-[#18181B] text-[#F1F5F9] shadow-sm'
              : 'border border-[#94A3B8] bg-white text-[#0F172A] shadow-[0_1px_3px_rgba(15,23,42,0.06)]'
        }`}
      >
        <div
          className={`px-3.5 py-2 font-mono font-semibold flex items-center justify-between border-b ${
            isDark
              ? 'bg-[#27272A] border-[#3F3F46] text-[#F8FAFC]'
              : 'bg-[#EFF3F8] border-[#CBD5E1] text-[#0F172A]'
          }`}
        >
          <span>{table.name}</span>
          <span className="text-[9px] uppercase font-sans font-semibold text-[#64748B]">{table.sourceKind}</span>
        </div>

        <div className={`divide-y ${isDark ? 'divide-[#27272A] bg-[#18181B]' : 'divide-[#F1F5F9] bg-white'}`}>
          {table.columns.map((col) => (
            <div key={col.id} className="flex items-center justify-between gap-3 px-3 py-1.5">
              <div className="flex items-center gap-1.5 min-w-0">
                {col.isPrimaryKey && (
                  <span className="rounded bg-[#EFF6FF] px-1.5 py-0.5 text-[9px] font-semibold text-[#2563EB]">
                    PK
                  </span>
                )}
                {col.isForeignKey && (
                  <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 text-[9px] font-semibold text-[#475569]">
                    FK
                  </span>
                )}
                {col.isUnique && !col.isPrimaryKey && (
                  <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[9px] font-semibold text-indigo-600">
                    UQ
                  </span>
                )}
                <span className={`font-mono truncate ${col.isPrimaryKey ? 'underline font-semibold' : ''}`}>
                  {col.name}
                </span>
              </div>
              <span className="font-mono text-[10px] text-[#64748B] shrink-0">
                {col.logicalType}
                {col.length ? `(${col.length})` : ''}
                {!col.nullable ? ' NN' : ''}
              </span>
            </div>
          ))}
        </div>
      </div>

      <Handle type="source" position={RFPosition.Left} id="left" className={HANDLE_CLS} />
      <Handle type="source" position={RFPosition.Right} id="right" className={HANDLE_CLS} />
      <Handle type="source" position={RFPosition.Top} id="top" className={HANDLE_CLS} />
      <Handle type="source" position={RFPosition.Bottom} id="bottom" className={HANDLE_CLS} />
    </div>
  );
}

export const mldNodeTypes = {
  mldTable: MldTableNode,
};
