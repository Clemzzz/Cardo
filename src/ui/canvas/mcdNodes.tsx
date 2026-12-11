import { Handle, Position as RFPosition, type NodeProps } from '@xyflow/react';
import { Key } from 'lucide-react';
import type { DataDictionaryEntry, McdAssociation, McdConstraint, McdEntity, McdInheritance, McdNote } from '../../core/types';

export function McdEntityNode({ data, selected }: NodeProps) {
  const { entity, dictMap, isDark } = data as unknown as {
    entity: McdEntity;
    dictMap: Map<string, DataDictionaryEntry>;
    isDark: boolean;
  };
  const accent = entity.color ?? '#0071E3';

  return (
    <div
      className={`min-w-[190px] rounded-xl border overflow-hidden text-xs transition-shadow ${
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
        className={`px-3.5 py-2 font-semibold text-center tracking-tight border-b ${
          isDark ? 'bg-[#3A3A3C] border-white/10 text-white' : 'bg-[#FBFBFD] border-black/[0.06] text-[#1D1D1F]'
        }`}
        style={{ borderTop: `3px solid ${accent}` }}
      >
        {entity.name}
      </div>
      <div className={`px-3.5 py-2.5 space-y-1.5 ${isDark ? 'bg-[#2C2C2E]' : 'bg-white'}`}>
        {entity.attributes.length === 0 ? (
          <div className="italic text-[#86868B] text-[11px]">Aucun attribut</div>
        ) : (
          entity.attributes.map((a) => {
            const entry = dictMap.get(a.dictionaryId);
            return (
              <div key={a.dictionaryId} className="flex items-center justify-between gap-4">
                <span className={`flex items-center gap-1.5 ${a.isIdentifier ? 'underline font-semibold' : ''}`}>
                  {a.isIdentifier && <Key className="h-3 w-3 text-amber-500 shrink-0" />}
                  {entry?.code ?? a.dictionaryId}
                </span>
                <span className="font-mono text-[10px] text-[#86868B]">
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
      className={`min-w-[130px] rounded-full border px-4 py-2 text-center text-xs transition-shadow ${
        selected
          ? 'border-[#0071E3] ring-2 ring-[#0071E3]/25 shadow-md'
          : isDark
            ? 'border-white/15 bg-[#2C2C2E] text-[#F5F5F7] shadow-sm'
            : 'border-black/[0.12] bg-white text-[#1D1D1F] shadow-[0_2px_10px_rgba(0,0,0,0.05)]'
      }`}
    >
      <Handle type="source" position={RFPosition.Left} id="left" className="!bg-[#0071E3] !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform" />
      <Handle type="source" position={RFPosition.Right} id="right" className="!bg-[#0071E3] !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform" />
      <Handle type="source" position={RFPosition.Top} id="top" className="!bg-[#0071E3] !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform" />
      <Handle type="source" position={RFPosition.Bottom} id="bottom" className="!bg-[#0071E3] !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform" />

      <div className="font-semibold tracking-tight">{association.name}</div>
      {association.attributes.length > 0 && (
        <div
          className={`mt-1 pt-1 border-t space-y-0.5 text-[10px] text-[#6E6E73] ${
            isDark ? 'border-white/10 text-[#AEAEB2]' : 'border-black/[0.07]'
          }`}
        >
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
  const { inheritance, isDark } = data as unknown as { inheritance: McdInheritance; isDark?: boolean };
  const label = inheritance.constraint === 'NONE' ? '∅' : inheritance.constraint;

  return (
    <div className={`relative flex flex-col items-center justify-center ${selected ? 'scale-110' : ''}`}>
      <Handle type="source" position={RFPosition.Top} id="top" className="!bg-[#0071E3] !border-white !w-2 !h-2" />
      <Handle type="source" position={RFPosition.Right} id="right" className="!bg-[#0071E3] !border-white !w-2 !h-2" />
      <Handle type="source" position={RFPosition.Bottom} id="bottom" className="!bg-[#0071E3] !border-white !w-2 !h-2" />
      <Handle type="source" position={RFPosition.Left} id="left" className="!bg-[#0071E3] !border-white !w-2 !h-2" />
      <svg width="46" height="40" viewBox="0 0 46 40">
        <polygon
          points="23,3 43,37 3,37"
          fill={isDark ? '#2C2C2E' : '#FFFFFF'}
          stroke={selected ? '#0071E3' : isDark ? '#636366' : '#86868B'}
          strokeWidth="1.75"
        />
        <text
          x="23"
          y="31"
          textAnchor="middle"
          fill={isDark ? '#F5F5F7' : '#1D1D1F'}
          fontSize="11"
          fontWeight="600"
        >
          {label}
        </text>
      </svg>
    </div>
  );
}

export function McdConstraintNode({ data, selected }: NodeProps) {
  const { constraint, isDark } = data as unknown as { constraint: McdConstraint; isDark?: boolean };
  return (
    <div
      className={`flex h-10 w-10 items-center justify-center rounded-full border text-[11px] font-semibold shadow-xs ${
        selected
          ? 'border-[#0071E3] bg-[#0071E3]/10 text-[#0071E3] ring-2 ring-[#0071E3]/25'
          : isDark
            ? 'border-white/20 bg-[#2C2C2E] text-[#F5F5F7]'
            : 'border-black/15 bg-white text-[#1D1D1F]'
      }`}
      title={constraint.label}
    >
      <Handle type="source" position={RFPosition.Top} id="top" className="!bg-[#0071E3] !border-white !w-2 !h-2" />
      <Handle type="source" position={RFPosition.Right} id="right" className="!bg-[#0071E3] !border-white !w-2 !h-2" />
      <Handle type="source" position={RFPosition.Bottom} id="bottom" className="!bg-[#0071E3] !border-white !w-2 !h-2" />
      <Handle type="source" position={RFPosition.Left} id="left" className="!bg-[#0071E3] !border-white !w-2 !h-2" />
      {constraint.type}
    </div>
  );
}

export function McdNoteNode({ data, selected }: NodeProps) {
  const { note, isDark } = data as unknown as { note: McdNote; isDark?: boolean };
  return (
    <div
      className={`max-w-[240px] rounded-xl border px-3.5 py-2.5 text-[11px] leading-relaxed shadow-[0_2px_8px_rgba(0,0,0,0.04)] ${
        selected
          ? 'border-[#0071E3] ring-2 ring-[#0071E3]/20'
          : isDark
            ? 'border-white/10 bg-[#2C2C2E] text-[#D1D1D6]'
            : 'border-black/[0.08] bg-[#FFFDF5] text-[#4A4A4F]'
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
