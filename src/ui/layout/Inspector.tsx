import { useState } from 'react';
import { Trash2, Key, Plus, Copy } from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { LOGICAL_TYPES, type FkAction, type InheritanceConstraint, type InheritanceMappingStrategy, type LogicalType, type McdConstraintType, type MotExecutionMode } from '../../core/types';
import { createId } from '../../core/persistence';

export function Inspector() {
  const store = useProjectStore();
  const { project, selectedItem, theme } = store;
  const isDark = theme === 'dark';

  const [newAttrCode, setNewAttrCode] = useState('');
  const [newAttrType, setNewAttrType] = useState<LogicalType>('VARCHAR');
  const [newIndexName, setNewIndexName] = useState('');

  const inputCls = `w-full rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#0071E3]/30 ${
    isDark
      ? 'bg-[#1C1C1E] border-white/10 text-[#F5F5F7]'
      : 'bg-white border-black/[0.12] text-[#1D1D1F]'
  }`;

  const labelCls = 'block text-[10px] font-semibold uppercase tracking-wider text-[#86868B] mb-1';

  const renderContent = () => {
    if (!selectedItem) {
      return (
        <div className="p-4 text-xs opacity-60 space-y-2">
          <p className="font-medium">Aucun élément sélectionné.</p>
          <p>Cliquez sur une entité, association, lien, table, acteur ou opération pour modifier ses propriétés.</p>
        </div>
      );
    }

    // MCD Entity
    if (selectedItem.kind === 'mcd-entity') {
      const ent = project.mcd.entities.find((e) => e.id === selectedItem.id);
      if (!ent) return null;
      const dictMap = new Map(project.dictionary.map((d) => [d.id, d]));

      return (
        <div className="p-3 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-blue-400">Entité MCD</span>
            <button onClick={() => store.deleteMcdEntity(ent.id)} className="p-1 text-rose-400 hover:bg-rose-500/15 rounded cursor-pointer" title="Supprimer">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
          <div>
            <label className={labelCls}>Nom</label>
            <input className={inputCls} value={ent.name} onChange={(e) => store.updateMcdEntity(ent.id, { name: e.target.value })} />
          </div>
          <div>
            <label className={labelCls}>Code technique</label>
            <input className={inputCls} value={ent.code} onChange={(e) => store.updateMcdEntity(ent.id, { code: e.target.value })} />
          </div>
          <div>
            <label className={labelCls}>Couleur d'en-tête</label>
            <input type="color" value={ent.color ?? '#3b82f6'} onChange={(e) => store.updateMcdEntity(ent.id, { color: e.target.value })} className="h-7 w-full rounded cursor-pointer" />
          </div>

          <div className="space-y-1.5 pt-2 border-t border-slate-700/40">
            <label className={labelCls}>Attributs ({ent.attributes.length})</label>
            {ent.attributes.map((a) => {
              const entry = dictMap.get(a.dictionaryId);
              return (
                <div key={a.dictionaryId} className="flex items-center justify-between gap-1 rounded px-2 py-1 bg-slate-500/10">
                  <button
                    onClick={() => store.toggleMcdEntityIdentifier(ent.id, a.dictionaryId)}
                    title="Basculer identifiant (PK)"
                    className={`cursor-pointer ${a.isIdentifier ? 'text-amber-400' : 'opacity-30 hover:opacity-80'}`}
                  >
                    <Key className="h-3 w-3" />
                  </button>
                  <span className={`flex-1 truncate ${a.isIdentifier ? 'underline font-semibold' : ''}`}>
                    {entry?.code ?? a.dictionaryId}
                  </span>
                  <span className="text-[10px] opacity-60">{entry?.logicalType}</span>
                  <button
                    onClick={() => {
                      const dupId = store.duplicateDictionaryEntry(a.dictionaryId);
                      if (dupId) {
                        store.removeAttributeFromMcdEntity(ent.id, a.dictionaryId);
                        store.addAttributeToMcdEntity(ent.id, dupId, a.isIdentifier);
                      }
                    }}
                    title="Dupliquer l'attribut dans le dictionnaire"
                    className="opacity-50 hover:opacity-100 cursor-pointer"
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                  <button
                    onClick={() => store.removeAttributeFromMcdEntity(ent.id, a.dictionaryId)}
                    className="text-rose-400 opacity-70 hover:opacity-100 cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              );
            })}

            <div className="pt-2 space-y-1.5">
              <div className="text-[10px] opacity-60">Ajout rapide (crée dans le dictionnaire)</div>
              <div className="flex gap-1">
                <input
                  placeholder="code_attribut"
                  className={inputCls}
                  value={newAttrCode}
                  onChange={(e) => setNewAttrCode(e.target.value)}
                />
                <select className={inputCls} value={newAttrType} onChange={(e) => setNewAttrType(e.target.value as LogicalType)}>
                  {LOGICAL_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <button
                onClick={() => {
                  if (!newAttrCode.trim()) return;
                  store.quickAddAttributeToMcdEntity(ent.id, newAttrCode.trim(), newAttrType, false);
                  setNewAttrCode('');
                }}
                className="flex w-full items-center justify-center gap-1 rounded bg-blue-600 py-1 text-xs font-medium text-white hover:bg-blue-500 cursor-pointer"
              >
                <Plus className="h-3 w-3" /> Ajouter l'attribut
              </button>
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

      return (
        <div className="p-3 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-emerald-400">Association MCD</span>
            <button onClick={() => store.deleteMcdAssociation(assoc.id)} className="p-1 text-rose-400 hover:bg-rose-500/15 rounded cursor-pointer">
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
          <div>
            <label className={labelCls}>Nom</label>
            <input className={inputCls} value={assoc.name} onChange={(e) => store.updateMcdAssociation(assoc.id, { name: e.target.value })} />
          </div>
          <div>
            <label className={labelCls}>Code technique</label>
            <input className={inputCls} value={assoc.code} onChange={(e) => store.updateMcdAssociation(assoc.id, { code: e.target.value })} />
          </div>
          <div className="space-y-1.5 pt-2 border-t border-slate-700/40">
            <label className={labelCls}>Attributs portés ({assoc.attributes.length})</label>
            {assoc.attributes.map((a) => {
              const entry = dictMap.get(a.dictionaryId);
              return (
                <div key={a.dictionaryId} className="flex items-center justify-between rounded px-2 py-1 bg-slate-500/10">
                  <span>{entry?.code ?? a.dictionaryId}</span>
                  <button onClick={() => store.removeAttributeFromMcdAssociation(assoc.id, a.dictionaryId)} className="text-rose-400 cursor-pointer">
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
            <select
              className={inputCls}
              value=""
              onChange={(e) => {
                if (e.target.value) store.addAttributeToMcdAssociation(assoc.id, e.target.value);
              }}
            >
              <option value="">+ Lier un attribut du dictionnaire...</option>
              {project.dictionary.map((d) => (
                <option key={d.id} value={d.id}>{d.code} ({d.logicalType})</option>
              ))}
            </select>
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
          ? 'bg-[#242426] border-white/10 text-[#F5F5F7]'
          : 'bg-[#FBFBFD] border-black/[0.08] text-[#1D1D1F]'
      }`}
    >
      <div
        className={`px-3.5 py-2.5 border-b text-[10px] font-semibold uppercase tracking-wider text-[#86868B] ${
          isDark ? 'border-white/10' : 'border-black/[0.07]'
        }`}
      >
        Inspecteur
      </div>
      {renderContent()}
    </aside>
  );
}

// Keep unused type import clean
type MccActor = { kind: 'internal' | 'external' | 'domain' };
