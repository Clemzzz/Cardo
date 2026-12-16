import { Handle, Position as RFPosition, type NodeProps } from '@xyflow/react';
import type { DataDictionaryEntry, McdAssociation, McdConstraint, McdEntity, McdInheritance, McdNote } from '../../core/types';
import { PinnedBadge } from './PinnedBadge';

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
      {entity.pinned && <PinnedBadge />}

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
      {association.pinned && <PinnedBadge />}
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
      className={`merise-node relative h-[40px] w-[46px] flex items-center justify-center ${
        selected ? 'is-selected scale-110' : ''
      }`}
    >
      {inheritance.pinned && <PinnedBadge />}
      <Handle
        type="source"
        position={RFPosition.Top}
        id="top"
        style={{ top: 2, left: '50%' }}
        className="!bg-[#2563EB] !border-white !w-2 !h-2"
      />
      <Handle
        type="source"
        position={RFPosition.Bottom}
        id="bottom-left"
        style={{ left: 2, bottom: 2 }}
        className="!bg-[#2563EB] !border-white !w-2 !h-2"
      />
      <Handle
        type="source"
        position={RFPosition.Bottom}
        id="bottom-right"
        style={{ left: 44, bottom: 2 }}
        className="!bg-[#2563EB] !border-white !w-2 !h-2"
      />
      <svg width="46" height="40" viewBox="0 0 46 40" className="block overflow-visible">
        <polygon
          points="23,2 44,38 2,38"
          fill={isDark ? '#18181B' : '#FFFFFF'}
          stroke={selected ? '#2563EB' : isDark ? '#52525B' : '#94A3B8'}
          strokeWidth={selected ? '2' : '1.5'}
          strokeLinejoin="round"
        />
        <text
          x="23"
          y="31"
          textAnchor="middle"
          fill={isDark ? '#F1F5F9' : '#0F172A'}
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
      className={`merise-node relative flex h-10 w-10 items-center justify-center rounded-full border text-[11px] font-semibold shadow-xs ${
        selected
          ? 'is-selected border-2 border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
          : isDark
            ? 'border-[#3F3F46] bg-[#18181B] text-[#F1F5F9]'
            : 'border-[#94A3B8] bg-white text-[#0F172A]'
      }`}
      title={constraint.label}
    >
      {constraint.pinned && <PinnedBadge />}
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
      {note.pinned && <PinnedBadge />}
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
