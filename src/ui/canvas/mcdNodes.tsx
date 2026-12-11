import { Handle, Position as RFPosition, type NodeProps } from '@xyflow/react';
import { Key } from 'lucide-react';
import type { DataDictionaryEntry, McdAssociation, McdConstraint, McdEntity, McdInheritance, McdNote } from '../../core/types';

export function McdEntityNode({ data, selected }: NodeProps) {
  const { entity, dictMap, isDark } = data as unknown as {
    entity: McdEntity;
    dictMap: Map<string, DataDictionaryEntry>;
    isDark: boolean;
  };
  const headerColor = entity.color ?? '#3b82f6';

  return (
    <div
      className={`min-w-[180px] rounded-lg border-2 shadow-md overflow-hidden text-xs ${
        selected
          ? 'border-blue-400 ring-2 ring-blue-500/40'
          : isDark
            ? 'border-slate-700 bg-slate-900 text-slate-100'
            : 'border-slate-300 bg-white text-slate-900'
      }`}
    >
      <Handle type="target" position={RFPosition.Left} className="!bg-blue-400 !w-2.5 !h-2.5" />
      <Handle type="source" position={RFPosition.Right} className="!bg-blue-400 !w-2.5 !h-2.5" />
      <Handle type="target" position={RFPosition.Top} id="top" className="!bg-blue-400 !w-2.5 !h-2.5" />
      <Handle type="source" position={RFPosition.Bottom} id="bottom" className="!bg-blue-400 !w-2.5 !h-2.5" />

      <div
        className="px-3 py-1.5 font-bold text-white text-center tracking-wide"
        style={{ backgroundColor: headerColor }}
      >
        {entity.name}
      </div>
      <div className={`px-3 py-2 space-y-1 ${isDark ? 'bg-slate-900' : 'bg-white'}`}>
        {entity.attributes.length === 0 ? (
          <div className="italic opacity-40 text-[11px]">Aucun attribut</div>
        ) : (
          entity.attributes.map((a) => {
            const entry = dictMap.get(a.dictionaryId);
            return (
              <div key={a.dictionaryId} className="flex items-center justify-between gap-3">
                <span className={`flex items-center gap-1 ${a.isIdentifier ? 'underline font-semibold' : ''}`}>
                  {a.isIdentifier && <Key className="h-3 w-3 text-amber-400 shrink-0" />}
                  {entry?.code ?? a.dictionaryId}
                </span>
                <span className="font-mono text-[10px] opacity-55">
                  {entry?.logicalType}
                  {entry?.length ? `(${entry.length})` : ''}
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export function McdAssociationNode({ data, selected }: NodeProps) {
  const { association, dictMap, isDark } = data as unknown as {
    association: McdAssociation;
    dictMap: Map<string, DataDictionaryEntry>;
    isDark: boolean;
  };

  return (
    <div
      className={`min-w-[130px] rounded-full border-2 px-4 py-2 shadow-md text-center text-xs ${
        selected
          ? 'border-emerald-400 ring-2 ring-emerald-500/40'
          : isDark
            ? 'border-emerald-600/80 bg-slate-900 text-slate-100'
            : 'border-emerald-600 bg-emerald-50 text-slate-900'
      }`}
    >
      <Handle type="target" position={RFPosition.Left} className="!bg-emerald-400 !w-2.5 !h-2.5" />
      <Handle type="source" position={RFPosition.Right} className="!bg-emerald-400 !w-2.5 !h-2.5" />
      <Handle type="target" position={RFPosition.Top} id="top" className="!bg-emerald-400 !w-2.5 !h-2.5" />
      <Handle type="source" position={RFPosition.Bottom} id="bottom" className="!bg-emerald-400 !w-2.5 !h-2.5" />

      <div className="font-semibold text-emerald-400">{association.name}</div>
      {association.attributes.length > 0 && (
        <div className="mt-1 pt-1 border-t border-emerald-500/30 space-y-0.5 text-[10px] opacity-85">
          {association.attributes.map((a) => {
            const entry = dictMap.get(a.dictionaryId);
            return <div key={a.dictionaryId}>{entry?.code ?? a.dictionaryId}</div>;
          })}
        </div>
      )}
    </div>
  );
}

export function McdInheritanceNode({ data, selected }: NodeProps) {
  const { inheritance } = data as unknown as { inheritance: McdInheritance };
  const label = inheritance.constraint === 'NONE' ? '∅' : inheritance.constraint;

  return (
    <div className={`relative flex flex-col items-center justify-center ${selected ? 'scale-110' : ''}`}>
      <Handle type="target" position={RFPosition.Top} className="!bg-indigo-400 !w-2 !h-2" />
      <svg width="46" height="40" viewBox="0 0 46 40">
        <polygon
          points="23,3 43,37 3,37"
          fill="#312e81"
          stroke={selected ? '#818cf8' : '#6366f1'}
          strokeWidth="2.5"
        />
        <text x="23" y="31" textAnchor="middle" fill="#e0e7ff" fontSize="11" fontWeight="bold">
          {label}
        </text>
      </svg>
      <Handle type="source" position={RFPosition.Bottom} className="!bg-indigo-400 !w-2 !h-2" />
    </div>
  );
}

export function McdConstraintNode({ data, selected }: NodeProps) {
  const { constraint } = data as unknown as { constraint: McdConstraint };
  return (
    <div
      className={`flex h-10 w-10 items-center justify-center rounded-full border-2 text-[11px] font-bold shadow ${
        selected
          ? 'border-amber-300 bg-amber-500/30 text-amber-200 ring-2 ring-amber-400/40'
          : 'border-amber-500 bg-amber-950/90 text-amber-300'
      }`}
      title={constraint.label}
    >
      <Handle type="target" position={RFPosition.Top} className="!bg-amber-400 !w-2 !h-2" />
      {constraint.type}
      <Handle type="source" position={RFPosition.Bottom} className="!bg-amber-400 !w-2 !h-2" />
    </div>
  );
}

export function McdNoteNode({ data, selected }: NodeProps) {
  const { note } = data as unknown as { note: McdNote };
  return (
    <div
      className={`max-w-[240px] rounded-md border px-3 py-2 text-[11px] shadow ${
        selected
          ? 'border-yellow-300 bg-yellow-400/20 text-yellow-100'
          : 'border-yellow-500/40 bg-yellow-500/10 text-yellow-200'
      }`}
    >
      {note.text}
    </div>
  );
}

export const mcdNodeTypes = {
  mcdEntity: McdEntityNode,
  mcdAssociation: McdAssociationNode,
  mcdInheritance: McdInheritanceNode,
  mcdConstraint: McdConstraintNode,
  mcdNote: McdNoteNode,
};
