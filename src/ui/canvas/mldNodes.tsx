import { Handle, Position as RFPosition, type NodeProps } from '@xyflow/react';
import type { MldTable } from '../../core/types';

export function MldTableNode({ data, selected }: NodeProps) {
  const { table, isDark } = data as unknown as { table: MldTable; isDark: boolean };

  const headerBg =
    table.sourceKind === 'association'
      ? 'bg-emerald-700'
      : table.sourceKind === 'inheritance'
        ? 'bg-indigo-700'
        : table.sourceKind === 'manual'
          ? 'bg-amber-700'
          : 'bg-sky-700';

  return (
    <div
      className={`min-w-[220px] rounded-lg border-2 shadow-md overflow-hidden text-xs ${
        selected
          ? 'border-blue-400 ring-2 ring-blue-500/40'
          : isDark
            ? 'border-slate-700 bg-slate-900 text-slate-100'
            : 'border-slate-300 bg-white text-slate-900'
      }`}
    >
      <Handle type="target" position={RFPosition.Left} className="!bg-sky-400 !w-2.5 !h-2.5" />
      <Handle type="source" position={RFPosition.Right} className="!bg-sky-400 !w-2.5 !h-2.5" />
      <Handle type="target" position={RFPosition.Top} id="top" className="!bg-sky-400 !w-2.5 !h-2.5" />
      <Handle type="source" position={RFPosition.Bottom} id="bottom" className="!bg-sky-400 !w-2.5 !h-2.5" />

      <div className={`px-3 py-1.5 font-mono font-bold text-white flex items-center justify-between ${headerBg}`}>
        <span>{table.name}</span>
        <span className="text-[9px] uppercase opacity-80">{table.sourceKind}</span>
      </div>

      <div className={`divide-y ${isDark ? 'divide-slate-800 bg-slate-900' : 'divide-slate-100 bg-white'}`}>
        {table.columns.map((col) => (
          <div key={col.id} className="flex items-center justify-between gap-2 px-2.5 py-1">
            <div className="flex items-center gap-1 min-w-0">
              {col.isPrimaryKey && (
                <span className="rounded bg-amber-500/20 px-1 py-0.2 text-[9px] font-bold text-amber-400">PK</span>
              )}
              {col.isForeignKey && (
                <span className="rounded bg-sky-500/20 px-1 py-0.2 text-[9px] font-bold text-sky-400">FK</span>
              )}
              {col.isUnique && !col.isPrimaryKey && (
                <span className="rounded bg-violet-500/20 px-1 py-0.2 text-[9px] font-bold text-violet-400">UQ</span>
              )}
              <span className={`font-mono truncate ${col.isPrimaryKey ? 'underline font-semibold' : ''}`}>
                {col.name}
              </span>
            </div>
            <span className="font-mono text-[10px] opacity-60 shrink-0">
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
