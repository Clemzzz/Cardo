import { useEffect, useState } from 'react';
import { Copy, KeyRound, Pencil, Trash2 } from 'lucide-react';
import { LOGICAL_TYPES, type DataDictionaryEntry, type LogicalType, type McdAttributeRef } from '../../core/types';

interface AttributeItemRowProps {
  attr: McdAttributeRef;
  entry: DataDictionaryEntry | undefined;
  isDark: boolean;
  isEditing: boolean;
  usageCount: number;
  showIdentifierToggle?: boolean;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onSaveEdit: (patch: Partial<DataDictionaryEntry>) => void;
  onToggleIdentifier?: () => void;
  onDuplicate?: () => void;
  onRemove: () => void;
}

export function AttributeItemRow({
  attr,
  entry,
  isDark,
  isEditing,
  usageCount,
  showIdentifierToggle = false,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onToggleIdentifier,
  onDuplicate,
  onRemove,
}: AttributeItemRowProps) {
  const [draftCode, setDraftCode] = useState(entry?.code ?? '');
  const [draftLabel, setDraftLabel] = useState(entry?.label ?? '');
  const [draftType, setDraftType] = useState<LogicalType>(entry?.logicalType ?? 'VARCHAR');
  const [draftLength, setDraftLength] = useState(entry?.length != null ? String(entry.length) : '');
  const [draftPrecision, setDraftPrecision] = useState(entry?.precision != null ? String(entry.precision) : '');
  const [draftNullable, setDraftNullable] = useState(entry?.nullable ?? true);

  useEffect(() => {
    if (isEditing && entry) {
      setDraftCode(entry.code);
      setDraftLabel(entry.label);
      setDraftType(entry.logicalType);
      setDraftLength(entry.length != null ? String(entry.length) : '');
      setDraftPrecision(entry.precision != null ? String(entry.precision) : '');
      setDraftNullable(entry.nullable);
    }
  }, [isEditing, entry]);

  const inputCls = `w-full rounded-lg border px-2.5 py-1.5 text-xs transition focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] ${
    isDark
      ? 'bg-[#0F1117] border-[#3F3F46] text-[#F1F5F9]'
      : 'bg-white border-[#CBD5E1] text-[#0F172A]'
  }`;

  const smallLabelCls = `block text-[11px] font-medium mb-1 ${isDark ? 'text-[#94A3B8]' : 'text-[#64748B]'}`;

  const handleTypeChange = (nextType: LogicalType) => {
    setDraftType(nextType);
    if (nextType === 'VARCHAR' && !draftLength) {
      setDraftLength('100');
    } else if (nextType === 'DECIMAL') {
      if (!draftLength) setDraftLength('10');
      if (!draftPrecision) setDraftPrecision('2');
    }
  };

  const handleSave = () => {
    if (!entry) return;
    const trimmedCode = draftCode.trim();
    if (!trimmedCode) return;

    const trimmedLabel = draftLabel.trim();
    const shouldSyncLabel = trimmedLabel === entry.label && entry.label === entry.code;
    const nextLabel = shouldSyncLabel ? trimmedCode : trimmedLabel || trimmedCode;

    const parsedLength =
      (draftType === 'VARCHAR' || draftType === 'DECIMAL') && draftLength.trim() !== ''
        ? Number(draftLength)
        : undefined;
    const parsedPrecision =
      draftType === 'DECIMAL' && draftPrecision.trim() !== ''
        ? Number(draftPrecision)
        : undefined;

    onSaveEdit({
      code: trimmedCode,
      label: nextLabel,
      logicalType: draftType,
      length: parsedLength !== undefined && !Number.isNaN(parsedLength) && parsedLength > 0 ? parsedLength : undefined,
      precision:
        parsedPrecision !== undefined && !Number.isNaN(parsedPrecision) && parsedPrecision >= 0
          ? parsedPrecision
          : undefined,
      nullable: draftNullable,
    });
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSave();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onCancelEdit();
    }
  };

  if (isEditing && entry) {
    return (
      <div
        className={`p-2.5 rounded-lg border space-y-2.5 ${
          isDark ? 'bg-[#0F1117] border-[#2563EB]/50' : 'bg-[#F8FAFC] border-[#2563EB]/40'
        }`}
      >
        <div className="space-y-2">
          <div>
            <label className={smallLabelCls}>Nom / Code</label>
            <input
              autoFocus
              className={inputCls}
              value={draftCode}
              onChange={(e) => setDraftCode(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="code_attribut"
            />
          </div>

          <div>
            <label className={smallLabelCls}>Libellé métier</label>
            <input
              className={inputCls}
              value={draftLabel}
              onChange={(e) => setDraftLabel(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Libellé lisible"
            />
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <div className={draftType === 'VARCHAR' || draftType === 'DECIMAL' ? '' : 'col-span-2'}>
              <label className={smallLabelCls}>Type</label>
              <select
                className={inputCls}
                value={draftType}
                onChange={(e) => handleTypeChange(e.target.value as LogicalType)}
              >
                {LOGICAL_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            {(draftType === 'VARCHAR' || draftType === 'DECIMAL') && (
              <div>
                <label className={smallLabelCls}>Taille</label>
                <input
                  type="number"
                  min={1}
                  className={inputCls}
                  value={draftLength}
                  onChange={(e) => setDraftLength(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={draftType === 'VARCHAR' ? '100' : '10'}
                />
              </div>
            )}
          </div>

          {draftType === 'DECIMAL' && (
            <div>
              <label className={smallLabelCls}>Précision (décimales)</label>
              <input
                type="number"
                min={0}
                className={inputCls}
                value={draftPrecision}
                onChange={(e) => setDraftPrecision(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="2"
              />
            </div>
          )}

          <label className="flex items-center gap-2 text-xs cursor-pointer pt-0.5">
            <input
              type="checkbox"
              checked={draftNullable}
              onChange={(e) => setDraftNullable(e.target.checked)}
              className="cursor-pointer"
            />
            <span>Nullable (valeur optionnelle)</span>
          </label>
        </div>

        {usageCount > 1 && (
          <p className={`text-[11px] leading-snug ${isDark ? 'text-amber-400/90' : 'text-amber-700'}`}>
            Partagé avec {usageCount} éléments du MCD (la modification s&apos;appliquera partout).
          </p>
        )}

        <div className="flex justify-end gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={onCancelEdit}
            className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
              isDark ? 'text-[#94A3B8] hover:bg-white/5' : 'text-[#64748B] hover:bg-[#E2E8F0]/60'
            }`}
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={!draftCode.trim()}
            className="rounded-md bg-[#2563EB] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#1D4ED8] disabled:opacity-40 cursor-pointer"
          >
            Enregistrer
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="group flex items-center gap-1">
      <button
        type="button"
        onClick={() => entry && onStartEdit()}
        disabled={!entry}
        title={entry ? 'Cliquer pour modifier cet attribut' : undefined}
        className={`flex flex-1 min-w-0 items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-left transition ${
          entry ? 'cursor-pointer' : 'cursor-default opacity-70'
        } ${
          isDark
            ? 'bg-[#0F1117] border-[#3F3F46] text-[#F1F5F9] hover:border-[#3B82F6]/70'
            : 'bg-white border-[#CBD5E1] text-[#1E293B] hover:border-[#2563EB]/70'
        }`}
      >
        <span className={`truncate text-[13px] ${attr.isIdentifier ? 'font-medium' : ''}`}>
          {entry?.code ?? attr.dictionaryId}
        </span>
        <span
          className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
            isDark ? 'bg-[#27272A] text-[#CBD5E1]' : 'bg-[#F1F5F9] text-[#475569]'
          }`}
        >
          {entry?.logicalType ?? 'TEXT'}
        </span>
      </button>

      {showIdentifierToggle && onToggleIdentifier && (
        <button
          type="button"
          onClick={onToggleIdentifier}
          title={attr.isIdentifier ? 'Identifiant (PK) — cliquer pour retirer' : 'Définir comme identifiant (PK)'}
          className={`p-1 rounded-md cursor-pointer transition shrink-0 ${
            attr.isIdentifier
              ? isDark
                ? 'text-[#E2E8F0]'
                : 'text-[#475569]'
              : 'text-[#CBD5E1] opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-[#64748B]'
          }`}
        >
          <KeyRound className="h-4 w-4" />
        </button>
      )}

      {entry && (
        <button
          type="button"
          onClick={onStartEdit}
          title="Modifier l'attribut"
          className="p-1 rounded-md text-[#94A3B8] opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-[#2563EB] cursor-pointer transition shrink-0"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
      )}

      {onDuplicate && (
        <button
          type="button"
          onClick={onDuplicate}
          title="Dupliquer dans le dictionnaire"
          className="p-1 rounded-md text-[#94A3B8] opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-[#2563EB] cursor-pointer transition shrink-0"
        >
          <Copy className="h-3.5 w-3.5" />
        </button>
      )}

      <button
        type="button"
        onClick={onRemove}
        title="Retirer l'attribut"
        className="p-1 rounded-md text-[#94A3B8] opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-rose-500 cursor-pointer transition shrink-0"
      >
        <Trash2 className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
