import { Handle, Position as RFPosition, type NodeProps } from '@xyflow/react';
import type { DataDictionaryEntry, McdAssociation, McdConstraint, McdEntity, McdInheritance, McdNote } from '../../core/types';

const HANDLE_CLS =
  '!bg-[#2563EB] !border-2 !border-white !w-2.5 !h-2.5 hover:!scale-125 transition-transform';

function SelectionCorners() {
  const corner =
    'pointer-events-none absolute h-2 w-2 bg-white border-2 border-[#2563EB] rounded-[1px] z-10';
  return (
    <>
      <span className={`${corner} -top-[5px] -left-[5px]`} />
      <span className={`${corner} -top-[5px] -right-[5px]`} />
      <span className={`${corner} -bottom-[5px] -left-[5px]`} />
      <span className={`${corner} -bottom-[5px] -right-[5px]`} />
    </>
  );
}

export function McdEntityNode({ data, selected }: NodeProps) {
  const { entity, dictMap, isDark } = data as unknown as {
    entity: McdEntity;
    dictMap: Map<string, DataDictionaryEntry>;
    isDark: boolean;
  };

  return (
    <div
      className={`merise-node relative min-w-[180px] rounded-lg text-[13px] transition-shadow ${
        selected ? 'is-selected' : ''
      }`}
    >
      {selected && <SelectionCorners />}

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
          className={`px-4 py-2 font-semibold text-center tracking-tight border-b ${
            isDark
              ? 'bg-[#27272A] border-[#3F3F46] text-[#F8FAFC]'
              : 'bg-[#EFF3F8] border-[#CBD5E1] text-[#0F172A]'
          }`}
        >
          {entity.name}
        </div>
        <div className={`px-3.5 py-2.5 space-y-1 ${isDark ? 'bg-[#18181B]' : 'bg-white'}`}>
          {entity.attributes.length === 0 ? (
            <div className="italic text-[#94A3B8] text-xs">Aucun attribut</div>
          ) : (
            entity.attributes.map((a) => {
              const entry = dictMap.get(a.dictionaryId);
              return (
                <div
                  key={a.dictionaryId}
                  className={`text-[12.5px] leading-snug ${
                    a.isIdentifier
                      ? isDark
                        ? 'underline font-semibold text-[#F8FAFC]'
                        : 'underline font-semibold text-[#0F172A]'
                      : isDark
                        ? 'text-[#CBD5E1]'
                        : 'text-[#334155]'
                  }`}
                >
                  {entry?.code ?? a.dictionaryId}
                </div>
              );
            })
          )}
        </div>
      </div>

      <Handle type="source" position={RFPosition.Left} id="left" className={HANDLE_CLS} />
      <Handle type="source" position={RFPosition.Right} id="right" className={HANDLE_CLS} />
      <Handle type="source" position={RFPosition.Top} id="top" className={HANDLE_CLS} />
      <Handle type="source" position={RFPosition.Bottom} id="bottom" className={HANDLE_CLS} />
    </div>
  );
}

export function McdAssociationNode({ data, selected }: NodeProps) {
  const { association, dictMap, isDark } = data as unknown as {
    association: McdAssociation;
    dictMap: Map<string, DataDictionaryEntry>;
    isDark: boolean;
  };
  const hasAttrs = association.attributes.length > 0;

  return (
    <div
      className={`merise-node relative min-w-[115px] text-center text-[13px] transition-shadow ${
        selected ? 'is-selected' : ''
      }`}
    >
      <div
        className={`overflow-hidden ${hasAttrs ? 'rounded-[28px]' : 'rounded-full'} ${
          selected
            ? isDark
              ? 'border-2 border-[#3B82F6] bg-[#18181B] text-[#F1F5F9] shadow-md'
              : 'border-2 border-[#2563EB] bg-white text-[#0F172A] shadow-sm'
            : isDark
              ? 'border border-[#3F3F46] bg-[#18181B] text-[#F1F5F9] shadow-sm'
              : 'border border-[#94A3B8] bg-white text-[#0F172A] shadow-[0_1px_3px_rgba(15,23,42,0.05)]'
        }`}
      >
        <div
          className={`px-5 py-2 font-semibold tracking-tight ${
            hasAttrs
              ? isDark
                ? 'bg-[#27272A] border-b border-[#3F3F46] text-[#F8FAFC]'
                : 'bg-[#EFF3F8] border-b border-[#CBD5E1] text-[#0F172A]'
              : ''
          }`}
        >
          {association.name}
        </div>
        {hasAttrs && (
          <div
            className={`px-5 py-2 space-y-0.5 text-[12px] ${
              isDark ? 'bg-[#18181B] text-[#CBD5E1]' : 'bg-white text-[#334155]'
            }`}
          >
            {association.attributes.map((a) => {
              const entry = dictMap.get(a.dictionaryId);
              return <div key={a.dictionaryId}>{entry?.code ?? a.dictionaryId}</div>;
            })}
          </div>
        )}
      </div>

      <Handle type="source" position={RFPosition.Left} id="left" className={HANDLE_CLS} />
      <Handle type="source" position={RFPosition.Right} id="right" className={HANDLE_CLS} />
      <Handle type="source" position={RFPosition.Top} id="top" className={HANDLE_CLS} />
      <Handle type="source" position={RFPosition.Bottom} id="bottom" className={HANDLE_CLS} />
    </div>
  );
}

export function McdInheritanceNode({ data, selected }: NodeProps) {
  const { inheritance, isDark } = data as unknown as { inheritance: McdInheritance; isDark?: boolean };
  const label = inheritance.constraint === 'NONE' ? '∅' : inheritance.constraint;

  return (
    <div
      className={`merise-node relative h-[48px] w-[56px] flex items-center justify-center transition-transform ${
        selected ? 'is-selected scale-105' : ''
      }`}
    >
      <Handle
        type="source"
        position={RFPosition.Top}
        id="top"
        style={{ top: 3, left: '50%' }}
        className="!bg-[#2563EB] !border-2 !border-white !w-2.5 !h-2.5"
      />
      <Handle
        type="source"
        position={RFPosition.Bottom}
        id="bottom-left"
        style={{ left: 4, bottom: 4 }}
        className="!bg-[#2563EB] !border-2 !border-white !w-2.5 !h-2.5"
      />
      <Handle
        type="source"
        position={RFPosition.Bottom}
        id="bottom-right"
        style={{ left: 52, bottom: 4 }}
        className="!bg-[#2563EB] !border-2 !border-white !w-2.5 !h-2.5"
      />
      <svg
        width="56"
        height="48"
        viewBox="0 0 56 48"
        className="block overflow-visible drop-shadow-[0_1px_2px_rgba(15,23,42,0.08)]"
      >
        <path
          d="M 25.4 4.8 Q 28 0.5 30.6 4.8 L 52.4 41.2 Q 54.8 45.2 50 45.2 L 6 45.2 Q 1.2 45.2 3.6 41.2 Z"
          fill={selected ? (isDark ? '#1E3A8A' : '#EFF6FF') : isDark ? '#27272A' : '#EFF3F8'}
          stroke={selected ? '#2563EB' : isDark ? '#52525B' : '#94A3B8'}
          strokeWidth={selected ? '2' : '1.5'}
          strokeLinejoin="round"
        />
        <text
          x="28"
          y="36"
          textAnchor="middle"
          fill={selected ? (isDark ? '#93C5FD' : '#2563EB') : isDark ? '#F8FAFC' : '#0F172A'}
          fontSize="11.5"
          fontWeight="700"
          letterSpacing="0.02em"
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
      className={`merise-node flex h-10 w-10 items-center justify-center rounded-full border text-[11px] font-semibold shadow-xs ${
        selected
          ? 'is-selected border-2 border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
          : isDark
            ? 'border-[#3F3F46] bg-[#18181B] text-[#F1F5F9]'
            : 'border-[#94A3B8] bg-white text-[#0F172A]'
      }`}
      title={constraint.label}
    >
      <Handle type="source" position={RFPosition.Top} id="top" className="!bg-[#2563EB] !border-white !w-2 !h-2" />
      <Handle type="source" position={RFPosition.Right} id="right" className="!bg-[#2563EB] !border-white !w-2 !h-2" />
      <Handle type="source" position={RFPosition.Bottom} id="bottom" className="!bg-[#2563EB] !border-white !w-2 !h-2" />
      <Handle type="source" position={RFPosition.Left} id="left" className="!bg-[#2563EB] !border-white !w-2 !h-2" />
      {constraint.type}
    </div>
  );
}

export function McdNoteNode({ data, selected }: NodeProps) {
  const { note, isDark } = data as unknown as { note: McdNote; isDark?: boolean };
  return (
    <div
      className={`relative max-w-[240px] rounded-lg border px-3.5 py-2.5 text-xs leading-relaxed shadow-[0_1px_3px_rgba(15,23,42,0.05)] ${
        selected
          ? 'border-2 border-[#2563EB]'
          : isDark
            ? 'border-[#3F3F46] bg-[#18181B] text-[#CBD5E1]'
            : 'border-[#CBD5E1] bg-[#FFFBEB] text-[#334155]'
      }`}
    >
      {selected && <SelectionCorners />}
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
