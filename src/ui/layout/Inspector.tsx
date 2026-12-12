import { useEffect, useState } from 'react';
import { Trash2, KeyRound, Plus, Copy } from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { LOGICAL_TYPES, type FkAction, type InheritanceConstraint, type InheritanceMappingStrategy, type LogicalType, type McdConstraintType, type MotExecutionMode } from '../../core/types';
import { createId } from '../../core/persistence';

export function Inspector() {
  const store = useProjectStore();
  const { project, selectedItem, theme } = store;
  const isDark = theme === 'dark';

  const [newAttrCode, setNewAttrCode] = useState('');
  const [newAttrType, setNewAttrType] = useState<LogicalType>('VARCHAR');
  const [showQuickAddAttr, setShowQuickAddAttr] = useState(false);
  const [newIndexName, setNewIndexName] = useState('');

  useEffect(() => {
    setShowQuickAddAttr(false);
    setNewAttrCode('');
  }, [selectedItem?.id, selectedItem?.kind]);

  const inputCls = `w-full rounded-lg border px-3 py-2 text-[13px] transition focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] ${
    isDark
      ? 'bg-[#0F1117] border-[#3F3F46] text-[#F1F5F9]'
      : 'bg-white border-[#CBD5E1] text-[#0F172A]'
  }`;

  const labelCls = `block text-[13px] font-semibold mb-1.5 ${isDark ? 'text-[#E2E8F0]' : 'text-[#0F172A]'}`;

  const getHeaderSubtitle = (): string | null => {
    if (!selectedItem) return null;
    if (selectedItem.kind === 'mcd-entity') {
      const e = project.mcd.entities.find((x) => x.id === selectedItem.id);
      return e ? `Entité : ${e.name}` : 'Entité';
    }
    if (selectedItem.kind === 'mcd-association') {
      const a = project.mcd.associations.find((x) => x.id === selectedItem.id);
      return a ? `Association : ${a.name}` : 'Association';
    }
    if (selectedItem.kind === 'mcd-link') {
      const l = project.mcd.links.find((x) => x.id === selectedItem.id);
      return l ? `Lien : ${l.cardinalityMin},${l.cardinalityMax}` : 'Lien';
    }
    if (selectedItem.kind === 'mcd-inheritance') return 'Héritage Merise 2';
    if (selectedItem.kind === 'mcd-constraint') {
      const c = project.mcd.constraints.find((x) => x.id === selectedItem.id);
      return c ? `Contrainte : ${c.type}` : 'Contrainte';
    }
    if (selectedItem.kind === 'mcd-note') return 'Commentaire';
    if (selectedItem.kind === 'mld-table') {
      const t = project.mld.tables.find((x) => x.id === selectedItem.id);
      return t ? `Table : ${t.name}` : 'Table MLD';
    }
    if (selectedItem.kind === 'mcc-actor') {
      const a = project.mcc.actors.find((x) => x.id === selectedItem.id);
      return a ? `Acteur : ${a.name}` : 'Acteur MCC';
    }
    if (selectedItem.kind === 'mcc-flow') {
      const f = project.mcc.flows.find((x) => x.id === selectedItem.id);
      return f ? `Flux : ${f.label}` : 'Flux MCC';
    }
    if (selectedItem.kind === 'mct-event') return 'Événement MCT';
    if (selectedItem.kind === 'mct-sync') return 'Synchronisation MCT';
    if (selectedItem.kind === 'mct-operation') return 'Opération MCT';
    if (selectedItem.kind === 'mot-task') return 'Tâche MOT';
    return null;
  };

  const subtitle = getHeaderSubtitle();

  const renderContent = () => {
    if (!selectedItem) {
      return (
        <div className={`p-4 text-[13px] space-y-2 leading-relaxed ${isDark ? 'text-[#94A3B8]' : 'text-[#64748B]'}`}>
          <p className={`font-medium ${isDark ? 'text-[#E2E8F0]' : 'text-[#334155]'}`}>Aucun élément sélectionné</p>
          <p className="text-xs">Cliquez sur une entité, association, lien ou table pour modifier ses propriétés.</p>
        </div>
      );
    }

    // MCD Entity
    if (selectedItem.kind === 'mcd-entity') {
      const ent = project.mcd.entities.find((e) => e.id === selectedItem.id);
      if (!ent) return null;
      const dictMap = new Map(project.dictionary.map((d) => [d.id, d]));

      const handleQuickAdd = () => {
        if (!newAttrCode.trim()) return;
        store.quickAddAttributeToMcdEntity(ent.id, newAttrCode.trim(), newAttrType, false);
        setNewAttrCode('');
        setShowQuickAddAttr(false);
      };

      return (
        <div className="p-4 space-y-5 text-[13px]">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className={`text-[13px] font-semibold ${isDark ? 'text-[#E2E8F0]' : 'text-[#0F172A]'}`}>Nom</label>
              <button
                onClick={() => store.deleteMcdEntity(ent.id)}
                className="p-1 text-[#94A3B8] hover:text-rose-500 hover:bg-rose-500/10 rounded-md cursor-pointer transition"
                title="Supprimer l'entité"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <input
              className={inputCls}
              value={ent.name}
              onChange={(e) => store.updateMcdEntity(ent.id, { name: e.target.value })}
            />
          </div>

          <div className="space-y-2.5">
            <label className={labelCls}>Attributs</label>
            <div className="space-y-2">
              {ent.attributes.map((a) => {
                const entry = dictMap.get(a.dictionaryId);
                return (
                  <div key={a.dictionaryId} className="group flex items-center gap-1.5">
                    <div
                      className={`flex flex-1 min-w-0 items-center justify-between gap-2 rounded-lg border px-3 py-1.5 ${
                        isDark
                          ? 'bg-[#0F1117] border-[#3F3F46] text-[#F1F5F9]'
                          : 'bg-white border-[#CBD5E1] text-[#1E293B]'
                      }`}
                    >
                      <span className={`truncate text-[13px] ${a.isIdentifier ? 'font-medium' : ''}`}>
                        {entry?.code ?? a.dictionaryId}
                      </span>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                          isDark ? 'bg-[#27272A] text-[#CBD5E1]' : 'bg-[#F1F5F9] text-[#475569]'
                        }`}
                      >
                        {entry?.logicalType ?? 'TEXT'}
                      </span>
                    </div>

                    <button
                      onClick={() => store.toggleMcdEntityIdentifier(ent.id, a.dictionaryId)}
                      title={a.isIdentifier ? 'Identifiant (PK) — cliquer pour retirer' : 'Définir comme identifiant (PK)'}
                      className={`p-1 rounded-md cursor-pointer transition shrink-0 ${
                        a.isIdentifier
                          ? isDark
                            ? 'text-[#E2E8F0]'
                            : 'text-[#475569]'
                          : 'text-[#CBD5E1] opacity-0 group-hover:opacity-100 hover:text-[#64748B]'
                      }`}
                    >
                      <KeyRound className="h-4 w-4" />
                    </button>

                    <button
                      onClick={() => {
                        const dupId = store.duplicateDictionaryEntry(a.dictionaryId);
                        if (dupId) {
                          store.removeAttributeFromMcdEntity(ent.id, a.dictionaryId);
                          store.addAttributeToMcdEntity(ent.id, dupId, a.isIdentifier);
                        }
                      }}
                      title="Dupliquer dans le dictionnaire"
                      className="p-1 rounded-md text-[#94A3B8] opacity-0 group-hover:opacity-100 hover:text-[#2563EB] cursor-pointer transition shrink-0"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>

                    <button
                      onClick={() => store.removeAttributeFromMcdEntity(ent.id, a.dictionaryId)}
                      title="Retirer l'attribut"
                      className="p-1 rounded-md text-[#94A3B8] opacity-0 group-hover:opacity-100 hover:text-rose-500 cursor-pointer transition shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>

            {showQuickAddAttr && (
              <div
                className={`p-2.5 rounded-lg border space-y-2 ${
                  isDark ? 'bg-[#0F1117] border-[#27272A]' : 'bg-[#F8FAFC] border-[#E2E8F0]'
                }`}
              >
                <div className="flex gap-1.5">
                  <input
                    autoFocus
                    placeholder="code_attribut"
                    className={inputCls}
                    value={newAttrCode}
                    onChange={(e) => setNewAttrCode(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleQuickAdd();
                      if (e.key === 'Escape') setShowQuickAddAttr(false);
                    }}
                  />
                  <select
                    className={`${inputCls} !w-28 shrink-0`}
                    value={newAttrType}
                    onChange={(e) => setNewAttrType(e.target.value as LogicalType)}
                  >
                    {LOGICAL_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex justify-end gap-1.5">
                  <button
                    onClick={() => setShowQuickAddAttr(false)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                      isDark ? 'text-[#94A3B8] hover:bg-white/5' : 'text-[#64748B] hover:bg-[#E2E8F0]/60'
                    }`}
                  >
                    Annuler
                  </button>
                  <button
                    onClick={handleQuickAdd}
                    className="rounded-md bg-[#2563EB] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#1D4ED8] cursor-pointer"
                  >
                    Valider
                  </button>
                </div>
              </div>
            )}

            <button
              onClick={() => {
                if (showQuickAddAttr && newAttrCode.trim()) {
                  handleQuickAdd();
                } else {
                  setShowQuickAddAttr(true);
                }
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] py-2 text-[13px] font-medium text-white hover:bg-[#1D4ED8] transition shadow-xs cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Ajouter un attribut</span>
            </button>
          </div>

          <div className={`pt-4 border-t space-y-3 ${isDark ? 'border-[#27272A]' : 'border-[#F1F5F9]'}`}>
            <div>
              <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-[#94A3B8]' : 'text-[#64748B]'}`}>
                Code technique
              </label>
              <input
                className={inputCls}
                value={ent.code}
                onChange={(e) => store.updateMcdEntity(ent.id, { code: e.target.value })}
              />
            </div>
          </div>
        </div>
      );
    }

    // MCD Association
    if (selectedItem.kind === 'mcd-association') {
      const assoc = project.mcd.associations.find((a) => a.id === selectedItem.id);
      if (!assoc) return null;
      const dictMap = new Map(project.dictionary.map((d) => [d.id, d]));
      const attachedIds = new Set(assoc.attributes.map((a) => a.dictionaryId));
      const availableDictEntries = project.dictionary.filter((d) => !attachedIds.has(d.id));

      const handleQuickAddAssoc = () => {
        if (!newAttrCode.trim()) return;
        store.quickAddAttributeToMcdAssociation(assoc.id, newAttrCode.trim(), newAttrType);
        setNewAttrCode('');
        setShowQuickAddAttr(false);
      };

      return (
        <div className="p-4 space-y-5 text-[13px]">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className={`text-[13px] font-semibold ${isDark ? 'text-[#E2E8F0]' : 'text-[#0F172A]'}`}>Nom</label>
              <button
                onClick={() => store.deleteMcdAssociation(assoc.id)}
                className="p-1 text-[#94A3B8] hover:text-rose-500 hover:bg-rose-500/10 rounded-md cursor-pointer transition"
                title="Supprimer l'association"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <input
              className={inputCls}
              value={assoc.name}
              onChange={(e) => store.updateMcdAssociation(assoc.id, { name: e.target.value })}
            />
          </div>

          <div className="space-y-2.5">
            <label className={labelCls}>Attributs portés</label>
            {assoc.attributes.length === 0 ? (
              <p className={`text-xs ${isDark ? 'text-[#94A3B8]' : 'text-[#64748B]'}`}>
                Aucun attribut porté pour le moment.
              </p>
            ) : (
              <div className="space-y-2">
                {assoc.attributes.map((a) => {
                  const entry = dictMap.get(a.dictionaryId);
                  return (
                    <div key={a.dictionaryId} className="group flex items-center gap-1.5">
                      <div
                        className={`flex flex-1 min-w-0 items-center justify-between gap-2 rounded-lg border px-3 py-1.5 ${
                          isDark
                            ? 'bg-[#0F1117] border-[#3F3F46] text-[#F1F5F9]'
                            : 'bg-white border-[#CBD5E1] text-[#1E293B]'
                        }`}
                      >
                        <span className="truncate text-[13px]">{entry?.code ?? a.dictionaryId}</span>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                            isDark ? 'bg-[#27272A] text-[#CBD5E1]' : 'bg-[#F1F5F9] text-[#475569]'
                          }`}
                        >
                          {entry?.logicalType ?? 'TEXT'}
                        </span>
                      </div>

                      <button
                        onClick={() => store.removeAttributeFromMcdAssociation(assoc.id, a.dictionaryId)}
                        title="Retirer l'attribut"
                        className="p-1 rounded-md text-[#94A3B8] opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-rose-500 cursor-pointer transition shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {showQuickAddAttr && (
              <div
                className={`p-2.5 rounded-lg border space-y-2 ${
                  isDark ? 'bg-[#0F1117] border-[#27272A]' : 'bg-[#F8FAFC] border-[#E2E8F0]'
                }`}
              >
                <div className="flex gap-1.5">
                  <input
                    autoFocus
                    placeholder="ex. quantite"
                    className={inputCls}
                    value={newAttrCode}
                    onChange={(e) => setNewAttrCode(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleQuickAddAssoc();
                      if (e.key === 'Escape') setShowQuickAddAttr(false);
                    }}
                  />
                  <select
                    className={`${inputCls} !w-28 shrink-0`}
                    value={newAttrType}
                    onChange={(e) => setNewAttrType(e.target.value as LogicalType)}
                  >
                    {LOGICAL_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex justify-end gap-1.5">
                  <button
                    onClick={() => setShowQuickAddAttr(false)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium cursor-pointer ${
                      isDark ? 'text-[#94A3B8] hover:bg-white/5' : 'text-[#64748B] hover:bg-[#E2E8F0]/60'
                    }`}
                  >
                    Annuler
                  </button>
                  <button
                    onClick={handleQuickAddAssoc}
                    className="rounded-md bg-[#2563EB] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#1D4ED8] cursor-pointer"
                  >
                    Valider
                  </button>
                </div>
              </div>
            )}

            <button
              onClick={() => {
                if (showQuickAddAttr && newAttrCode.trim()) {
                  handleQuickAddAssoc();
                } else {
                  setShowQuickAddAttr(true);
                }
              }}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#2563EB] py-2 text-[13px] font-medium text-white hover:bg-[#1D4ED8] transition shadow-xs cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Ajouter un attribut</span>
            </button>

            {availableDictEntries.length > 0 && (
              <select
                className={`${inputCls} text-xs`}
                value=""
                onChange={(e) => {
                  if (e.target.value) store.addAttributeToMcdAssociation(assoc.id, e.target.value);
                }}
              >
                <option value="">Ou lier depuis le dictionnaire…</option>
                {availableDictEntries.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.code} ({d.logicalType})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className={`pt-4 border-t space-y-3 ${isDark ? 'border-[#27272A]' : 'border-[#F1F5F9]'}`}>
            <div>
              <label className={`block text-xs font-medium mb-1 ${isDark ? 'text-[#94A3B8]' : 'text-[#64748B]'}`}>
                Code technique
              </label>
              <input
                className={inputCls}
                value={assoc.code}
                onChange={(e) => store.updateMcdAssociation(assoc.id, { code: e.target.value })}
              />
            </div>
          </div>
        </div>
      );
    }

    // MCD Link
    if (selectedItem.kind === 'mcd-link') {
      const link = project.mcd.links.find((l) => l.id === selectedItem.id);
      if (!link) return null;
      return (
        <div className="p-3 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-sky-400">Lien / Cardinalité</span>
            <button onClick={() => store.deleteMcdLink(link.id)} className="p-1 text-rose-400 hover:bg-rose-500/15 rounded cursor-pointer">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className={labelCls}>Min</label>
              <select
                className={inputCls}
                value={link.cardinalityMin}
                onChange={(e) => store.updateMcdLink(link.id, { cardinalityMin: e.target.value as '0' | '1' })}
              >
                <option value="0">0</option>
                <option value="1">1</option>
              </select>
            </div>
            <div>
              <label className={labelCls}>Max (1, n, 3…)</label>
              <input
                className={inputCls}
                list="mcd-card-max-presets"
                value={link.cardinalityMax}
                onChange={(e) => store.updateMcdLink(link.id, { cardinalityMax: e.target.value })}
                placeholder="1, n, 3..."
              />
              <datalist id="mcd-card-max-presets">
                <option value="1" />
                <option value="n" />
                <option value="2" />
                <option value="3" />
              </datalist>
            </div>
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={link.isRelativeIdentifier}
              onChange={(e) =>
                store.updateMcdLink(link.id, {
                  isRelativeIdentifier: e.target.checked,
                  ...(e.target.checked ? { cardinalityMin: '1', cardinalityMax: '1' } : {}),
                })
              }
            />
            Identification relative (1,1)
          </label>
          <div>
            <label className={labelCls}>Rôle (optionnel / réflexif)</label>
            <input
              className={inputCls}
              value={link.role ?? ''}
              onChange={(e) => store.updateMcdLink(link.id, { role: e.target.value })}
              placeholder="ex. parrain"
            />
          </div>
        </div>
      );
    }

    // MCD Inheritance
    if (selectedItem.kind === 'mcd-inheritance') {
      const inh = project.mcd.inheritances.find((i) => i.id === selectedItem.id);
      if (!inh) return null;
      return (
        <div className="p-3 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-indigo-400">Héritage Merise 2</span>
            <button onClick={() => store.deleteMcdInheritance(inh.id)} className="p-1 text-rose-400 hover:bg-rose-500/15 rounded cursor-pointer">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
          <div>
            <label className={labelCls}>Entité mère</label>
            <select
              className={inputCls}
              value={inh.parentEntityId}
              onChange={(e) => store.updateMcdInheritance(inh.id, { parentEntityId: e.target.value })}
            >
              {project.mcd.entities.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </select>
          </div>
          <div>
            <label className={labelCls}>Entités filles</label>
            <div className="space-y-1 max-h-32 overflow-y-auto">
              {project.mcd.entities
                .filter((e) => e.id !== inh.parentEntityId)
                .map((e) => {
                  const checked = inh.childEntityIds.includes(e.id);
                  return (
                    <label key={e.id} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const next = checked
                            ? inh.childEntityIds.filter((id) => id !== e.id)
                            : [...inh.childEntityIds, e.id];
                          store.updateMcdInheritance(inh.id, { childEntityIds: next });
                        }}
                      />
                      {e.name}
                    </label>
                  );
                })}
            </div>
          </div>
          <div>
            <label className={labelCls}>Contrainte</label>
            <select
              className={inputCls}
              value={inh.constraint}
              onChange={(e) => store.updateMcdInheritance(inh.id, { constraint: e.target.value as InheritanceConstraint })}
            >
              <option value="NONE">Aucune (∅)</option>
              <option value="X">Exclusion (X)</option>
              <option value="T">Totalité (T)</option>
              <option value="XT">Partition (XT)</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Stratégie MLD</label>
            <select
              className={inputCls}
              value={inh.mappingStrategy}
              onChange={(e) =>
                store.updateMcdInheritance(inh.id, { mappingStrategy: e.target.value as InheritanceMappingStrategy })
              }
            >
              <option value="table-per-class">Table par classe (défaut)</option>
              <option value="table-per-subclass">Table par sous-classe (T/XT)</option>
              <option value="single-table">Table unique (discriminant)</option>
            </select>
          </div>
        </div>
      );
    }

    // MCD Constraint
    if (selectedItem.kind === 'mcd-constraint') {
      const c = project.mcd.constraints.find((item) => item.id === selectedItem.id);
      if (!c) return null;
      return (
        <div className="p-3 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-amber-400">Contrainte Merise 2</span>
            <button onClick={() => store.deleteMcdConstraint(c.id)} className="p-1 text-rose-400 hover:bg-rose-500/15 rounded cursor-pointer">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
          <div>
            <label className={labelCls}>Type</label>
            <select
              className={inputCls}
              value={c.type}
              onChange={(e) => store.updateMcdConstraint(c.id, { type: e.target.value as McdConstraintType })}
            >
              {(['CIF', 'CIM', 'X', 'T', 'XT', 'I', 'S', 'E'] as McdConstraintType[]).map((t) => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Libellé / Description</label>
            <input className={inputCls} value={c.label ?? ''} onChange={(e) => store.updateMcdConstraint(c.id, { label: e.target.value })} />
          </div>
          {c.type === 'CIF' ? (
            <>
              <div>
                <label className={labelCls}>Association n-aire concernée</label>
                <select
                  className={inputCls}
                  value={c.associationId ?? ''}
                  onChange={(e) => store.updateMcdConstraint(c.id, { associationId: e.target.value || undefined })}
                >
                  <option value="">— Sélectionner —</option>
                  {project.mcd.associations.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>Entités déterminantes (sources)</label>
                <div className="space-y-1 max-h-28 overflow-y-auto">
                  {project.mcd.entities.map((e) => {
                    const checked = c.sourceIds.includes(e.id);
                    return (
                      <label key={e.id} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = checked
                              ? c.sourceIds.filter((id) => id !== e.id)
                              : [...c.sourceIds, e.id];
                            store.updateMcdConstraint(c.id, { sourceIds: next });
                          }}
                        />
                        {e.name}
                      </label>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className={labelCls}>Entité déterminée (cible)</label>
                <select
                  className={inputCls}
                  value={c.targetIds[0] ?? ''}
                  onChange={(e) =>
                    store.updateMcdConstraint(c.id, { targetIds: e.target.value ? [e.target.value] : [] })
                  }
                >
                  <option value="">— Sélectionner —</option>
                  {project.mcd.entities.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                </select>
              </div>
            </>
          ) : c.type === 'I' ? (
            <>
              <div>
                <label className={labelCls}>Association portée (source)</label>
                <select
                  className={inputCls}
                  value={c.sourceIds[0] ?? ''}
                  onChange={(e) =>
                    store.updateMcdConstraint(c.id, { sourceIds: e.target.value ? [e.target.value] : [] })
                  }
                >
                  <option value="">— Sélectionner —</option>
                  {project.mcd.associations.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>Association cible (flèche →)</label>
                <select
                  className={inputCls}
                  value={c.targetIds[0] ?? ''}
                  onChange={(e) =>
                    store.updateMcdConstraint(c.id, { targetIds: e.target.value ? [e.target.value] : [] })
                  }
                >
                  <option value="">— Sélectionner —</option>
                  {project.mcd.associations.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls}>Entités pivots (pointillés)</label>
                <div className="space-y-1 max-h-28 overflow-y-auto">
                  {project.mcd.entities.map((e) => {
                    const pivots = c.pivotEntityIds ?? [];
                    const checked = pivots.includes(e.id);
                    return (
                      <label key={e.id} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = checked ? pivots.filter((id) => id !== e.id) : [...pivots, e.id];
                            store.updateMcdConstraint(c.id, { pivotEntityIds: next });
                          }}
                        />
                        {e.name}
                      </label>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <label className={labelCls}>Associations concernées</label>
                <div className="space-y-1 max-h-28 overflow-y-auto">
                  {project.mcd.associations.map((a) => {
                    const checked = c.sourceIds.includes(a.id);
                    return (
                      <label key={a.id} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = checked
                              ? c.sourceIds.filter((id) => id !== a.id)
                              : [...c.sourceIds, a.id];
                            store.updateMcdConstraint(c.id, { sourceIds: next });
                          }}
                        />
                        {a.name}
                      </label>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className={labelCls}>Entité(s) pivot(s) (pointillés)</label>
                <div className="space-y-1 max-h-24 overflow-y-auto">
                  {project.mcd.entities.map((e) => {
                    const pivots = c.pivotEntityIds ?? [];
                    const checked = pivots.includes(e.id);
                    return (
                      <label key={e.id} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            const next = checked ? pivots.filter((id) => id !== e.id) : [...pivots, e.id];
                            store.updateMcdConstraint(c.id, { pivotEntityIds: next });
                          }}
                        />
                        {e.name}
                      </label>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      );
    }

    // MCD Note
    if (selectedItem.kind === 'mcd-note') {
      const note = project.mcd.notes.find((n) => n.id === selectedItem.id);
      if (!note) return null;
      return (
        <div className="p-3 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-yellow-400">Note MCD</span>
            <button onClick={() => store.deleteMcdNote(note.id)} className="p-1 text-rose-400 hover:bg-rose-500/15 rounded cursor-pointer">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
          <textarea
            rows={5}
            className={inputCls}
            value={note.text}
            onChange={(e) => store.updateMcdNote(note.id, { text: e.target.value })}
          />
        </div>
      );
    }

    // MLD Table
    if (selectedItem.kind === 'mld-table') {
      const tbl = project.mld.tables.find((t) => t.id === selectedItem.id);
      if (!tbl) return null;
      return (
        <div className="p-3 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-blue-400">Table MLD ({tbl.sourceKind})</span>
            {tbl.sourceKind === 'manual' && (
              <button onClick={() => store.deleteMldTable(tbl.id)} className="p-1 text-rose-400 hover:bg-rose-500/15 rounded cursor-pointer">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div>
            <label className={labelCls}>Nom de table</label>
            <input
              className={inputCls}
              value={tbl.name}
              disabled={tbl.sourceKind !== 'manual'}
              onChange={(e) => store.updateMldTable(tbl.id, { name: e.target.value })}
            />
          </div>

          {/* FK Actions */}
          {tbl.columns.some((c) => c.isForeignKey) && (
            <div className="space-y-2 pt-2 border-t border-slate-700/40">
              <label className={labelCls}>Règles FK (ON DELETE)</label>
              {tbl.columns
                .filter((c) => c.isForeignKey && c.references)
                .map((c) => (
                  <div key={c.id} className="space-y-1">
                    <div className="font-mono text-[11px]">{c.name}</div>
                    <select
                      className={inputCls}
                      value={c.references?.onDelete ?? 'RESTRICT'}
                      onChange={(e) => {
                        const updatedCols = tbl.columns.map((col) =>
                          col.id === c.id && col.references
                            ? { ...col, references: { ...col.references, onDelete: e.target.value as FkAction } }
                            : col
                        );
                        store.updateMldTable(tbl.id, { columns: updatedCols });
                      }}
                    >
                      {(['RESTRICT', 'CASCADE', 'SET NULL', 'NO ACTION'] as FkAction[]).map((a) => (
                        <option key={a} value={a}>{a}</option>
                      ))}
                    </select>
                  </div>
                ))}
            </div>
          )}

          {/* Custom Indexes */}
          <div className="space-y-1.5 pt-2 border-t border-slate-700/40">
            <label className={labelCls}>Index ({tbl.indexes.length})</label>
            {tbl.indexes.map((idx) => (
              <div key={idx.id} className="flex items-center justify-between rounded px-2 py-1 bg-slate-500/10">
                <span className="truncate">{idx.name}</span>
                <button onClick={() => store.deleteMldIndex(tbl.id, idx.id)} className="text-rose-400 cursor-pointer">
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
            <div className="flex gap-1">
              <input
                placeholder="idx_nom"
                className={inputCls}
                value={newIndexName}
                onChange={(e) => setNewIndexName(e.target.value)}
              />
              <button
                onClick={() => {
                  if (!newIndexName.trim() || tbl.columns.length === 0) return;
                  store.addMldIndex(tbl.id, {
                    id: createId('idx'),
                    name: newIndexName.trim(),
                    columnIds: [tbl.columns[0].id],
                    unique: false,
                  });
                  setNewIndexName('');
                }}
                className="rounded bg-blue-600 px-2 text-white cursor-pointer"
              >
                +
              </button>
            </div>
          </div>
        </div>
      );
    }

    // MCC Actor / Flow
    if (selectedItem.kind === 'mcc-actor') {
      const act = project.mcc.actors.find((a) => a.id === selectedItem.id);
      if (!act) return null;
      return (
        <div className="p-3 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-blue-400">Acteur MCC</span>
            <button onClick={() => store.deleteMccActor(act.id)} className="p-1 text-rose-400 cursor-pointer">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
          <div>
            <label className={labelCls}>Nom</label>
            <input className={inputCls} value={act.name} onChange={(e) => store.updateMccActor(act.id, { name: e.target.value })} />
          </div>
          <div>
            <label className={labelCls}>Nature</label>
            <select
              className={inputCls}
              value={act.kind}
              onChange={(e) => store.updateMccActor(act.id, { kind: e.target.value as MccActor['kind'] })}
            >
              <option value="internal">Interne</option>
              <option value="external">Externe</option>
              <option value="domain">Domaine</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Description</label>
            <textarea rows={3} className={inputCls} value={act.description ?? ''} onChange={(e) => store.updateMccActor(act.id, { description: e.target.value })} />
          </div>
        </div>
      );
    }

    if (selectedItem.kind === 'mcc-flow') {
      const flw = project.mcc.flows.find((f) => f.id === selectedItem.id);
      if (!flw) return null;
      return (
        <div className="p-3 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-emerald-400">Flux MCC</span>
            <button onClick={() => store.deleteMccFlow(flw.id)} className="p-1 text-rose-400 cursor-pointer">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
          <div>
            <label className={labelCls}>Numéro</label>
            <input className={inputCls} value={flw.number} onChange={(e) => store.updateMccFlow(flw.id, { number: e.target.value })} />
          </div>
          <div>
            <label className={labelCls}>Libellé</label>
            <input className={inputCls} value={flw.label} onChange={(e) => store.updateMccFlow(flw.id, { label: e.target.value })} />
          </div>
          <div>
            <label className={labelCls}>Contenu / Données échangées</label>
            <textarea rows={3} className={inputCls} value={flw.payload ?? ''} onChange={(e) => store.updateMccFlow(flw.id, { payload: e.target.value })} />
          </div>
        </div>
      );
    }

    // MCT Event / Sync / Operation
    if (selectedItem.kind === 'mct-event') {
      const ev = project.mct.events.find((e) => e.id === selectedItem.id);
      if (!ev) return null;
      return (
        <div className="p-3 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-amber-400">Événement MCT</span>
            <button onClick={() => store.deleteMctEvent(ev.id)} className="p-1 text-rose-400 cursor-pointer">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
          <div>
            <label className={labelCls}>Nom</label>
            <input className={inputCls} value={ev.name} onChange={(e) => store.updateMctEvent(ev.id, { name: e.target.value })} />
          </div>
          <div>
            <label className={labelCls}>Rôle</label>
            <select className={inputCls} value={ev.kind} onChange={(e) => store.updateMctEvent(ev.id, { kind: e.target.value as any })}>
              <option value="trigger">Déclencheur</option>
              <option value="result">Résultat</option>
              <option value="internal">Interne</option>
            </select>
          </div>
        </div>
      );
    }

    if (selectedItem.kind === 'mct-sync') {
      const s = project.mct.syncs.find((sy) => sy.id === selectedItem.id);
      if (!s) return null;
      return (
        <div className="p-3 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-violet-400">Synchronisation MCT</span>
            <button onClick={() => store.deleteMctSync(s.id)} className="p-1 text-rose-400 cursor-pointer">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
          <div>
            <label className={labelCls}>Expression booléenne</label>
            <input className={inputCls} value={s.expression} onChange={(e) => store.updateMctSync(s.id, { expression: e.target.value })} />
          </div>
          <div>
            <label className={labelCls}>Opération déclenchée</label>
            <select className={inputCls} value={s.operationId} onChange={(e) => store.updateMctSync(s.id, { operationId: e.target.value })}>
              {project.mct.operations.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          </div>
        </div>
      );
    }

    if (selectedItem.kind === 'mct-operation') {
      const op = project.mct.operations.find((o) => o.id === selectedItem.id);
      if (!op) return null;
      return (
        <div className="p-3 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-blue-400">Opération MCT</span>
            <button onClick={() => store.deleteMctOperation(op.id)} className="p-1 text-rose-400 cursor-pointer">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
          <div>
            <label className={labelCls}>Nom</label>
            <input className={inputCls} value={op.name} onChange={(e) => store.updateMctOperation(op.id, { name: e.target.value })} />
          </div>
          <div>
            <label className={labelCls}>Actions (une par ligne)</label>
            <textarea
              rows={4}
              className={inputCls}
              value={op.actions.join('\n')}
              onChange={(e) =>
                store.updateMctOperation(op.id, {
                  actions: e.target.value.split('\n').filter((l) => l.trim().length > 0),
                })
              }
            />
          </div>
        </div>
      );
    }

    // MOT Task
    if (selectedItem.kind === 'mot-task') {
      const task = project.mot.tasks.find((t) => t.id === selectedItem.id);
      if (!task) return null;
      return (
        <div className="p-3 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-blue-400">Tâche MOT</span>
            <button onClick={() => store.deleteMotTask(task.id)} className="p-1 text-rose-400 cursor-pointer">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
          <div>
            <label className={labelCls}>Nom</label>
            <input className={inputCls} value={task.name} onChange={(e) => store.updateMotTask(task.id, { name: e.target.value })} />
          </div>
          <div>
            <label className={labelCls}>Poste de travail</label>
            <select className={inputCls} value={task.workstationId} onChange={(e) => store.updateMotTask(task.id, { workstationId: e.target.value })}>
              {project.mot.workstations.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </div>
          <div>
            <label className={labelCls}>Période / Phase</label>
            <select className={inputCls} value={task.phaseId} onChange={(e) => store.updateMotTask(task.id, { phaseId: e.target.value })}>
              {project.mot.phases.map((p) => <option key={p.id} value={p.id}>{p.periodLabel}</option>)}
            </select>
          </div>
          <div>
            <label className={labelCls}>Mode d'exécution</label>
            <select className={inputCls} value={task.mode} onChange={(e) => store.updateMotTask(task.id, { mode: e.target.value as MotExecutionMode })}>
              <option value="manual">Manuel</option>
              <option value="automated">Automatisé</option>
              <option value="realtime">Temps réel</option>
              <option value="batch">Différé (Batch)</option>
            </select>
          </div>
          <div>
            <label className={labelCls}>Actions (une par ligne)</label>
            <textarea
              rows={3}
              className={inputCls}
              value={task.actions.join('\n')}
              onChange={(e) => store.updateMotTask(task.id, { actions: e.target.value.split('\n').filter(Boolean) })}
            />
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <aside
      className={`w-72 shrink-0 border-l overflow-y-auto ${
        isDark
          ? 'bg-[#18181B] border-[#27272A] text-[#F1F5F9]'
          : 'bg-white border-[#E2E8F0] text-[#0F172A]'
      }`}
    >
      <div
        className={`px-4 py-3.5 border-b ${
          isDark ? 'border-[#27272A]' : 'border-[#F1F5F9]'
        }`}
      >
        <div className={`text-[15px] font-semibold tracking-tight ${isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'}`}>
          Propriétés
        </div>
        {subtitle && (
          <div className={`text-xs mt-0.5 truncate ${isDark ? 'text-[#94A3B8]' : 'text-[#64748B]'}`}>
            {subtitle}
          </div>
        )}
      </div>
      {renderContent()}
    </aside>
  );
}

// Keep unused type import clean
type MccActor = { kind: 'internal' | 'external' | 'domain' };
