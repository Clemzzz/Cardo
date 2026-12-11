import { Plus, Boxes, Circle, Triangle, ShieldAlert, StickyNote, Table2, User, Zap, GitMerge, Cpu } from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';

export function Sidebar() {
  const {
    project,
    activeView,
    selectedItem,
    setSelectedItem,
    theme,
    addMcdEntity,
    addMcdAssociation,
    addMcdInheritance,
    addMcdConstraint,
    addMcdNote,
    addManualMldTable,
    addMccActor,
    addMctEvent,
    addMctOperation,
    addMctSync,
    addDictionaryEntry,
    addMotWorkstation,
    addMotPhase,
  } = useProjectStore();

  const isDark = theme === 'dark';
  const btnCls = `flex items-center gap-2 w-full rounded-lg px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
    isDark
      ? 'bg-white/[0.06] hover:bg-white/[0.11] text-[#F5F5F7]'
      : 'bg-white hover:bg-[#F5F5F7] text-[#1D1D1F] border border-black/[0.07] shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
  }`;

  const itemCls = (active: boolean) =>
    `flex items-center justify-between w-full rounded-lg px-2.5 py-1.5 text-xs truncate cursor-pointer text-left transition ${
      active
        ? isDark
          ? 'bg-[#0071E3]/25 text-[#5AC8FA] font-medium'
          : 'bg-[#0071E3]/10 text-[#0071E3] font-medium'
        : isDark
          ? 'text-[#D1D1D6] hover:bg-white/[0.06]'
          : 'text-[#3A3A3C] hover:bg-black/[0.04]'
    }`;

  return (
    <aside
      className={`w-56 shrink-0 border-r flex flex-col overflow-hidden ${
        isDark
          ? 'bg-[#242426] border-white/10 text-[#F5F5F7]'
          : 'bg-[#FBFBFD] border-black/[0.08] text-[#1D1D1F]'
      }`}
    >
      {/* Palette */}
      <div className={`p-3 border-b space-y-1.5 ${isDark ? 'border-white/10' : 'border-black/[0.07]'}`}>
        <div className="text-[10px] font-semibold uppercase tracking-wider text-[#86868B] px-1">
          Palette — {activeView.toUpperCase()}
        </div>

        {activeView === 'dictionary' && (
          <button onClick={() => addDictionaryEntry()} className={btnCls}>
            <Plus className="h-3.5 w-3.5 text-blue-400" /> Nouvel attribut
          </button>
        )}

        {activeView === 'mcd' && (
          <div className="space-y-1">
            <button onClick={() => addMcdEntity(`Entite_${project.mcd.entities.length + 1}`)} className={btnCls}>
              <Boxes className="h-3.5 w-3.5 text-blue-400" /> + Entité
            </button>
            <button onClick={() => addMcdAssociation(`Assoc_${project.mcd.associations.length + 1}`)} className={btnCls}>
              <Circle className="h-3.5 w-3.5 text-emerald-400" /> + Association
            </button>
            <button
              onClick={() => {
                if (project.mcd.entities.length >= 2) {
                  addMcdInheritance(project.mcd.entities[0].id, [project.mcd.entities[1].id]);
                }
              }}
              disabled={project.mcd.entities.length < 2}
              className={`${btnCls} disabled:opacity-40`}
            >
              <Triangle className="h-3.5 w-3.5 text-indigo-400" /> + Héritage (Merise 2)
            </button>
            <button onClick={() => addMcdConstraint('CIF')} className={btnCls}>
              <ShieldAlert className="h-3.5 w-3.5 text-amber-400" /> + Contrainte (CIF/X/T)
            </button>
            <button onClick={() => addMcdNote()} className={btnCls}>
              <StickyNote className="h-3.5 w-3.5 text-yellow-400" /> + Note
            </button>
          </div>
        )}

        {activeView === 'mld' && (
          <button onClick={() => addManualMldTable(`table_${project.mld.tables.length + 1}`)} className={btnCls}>
            <Table2 className="h-3.5 w-3.5 text-blue-400" /> + Table manuelle
          </button>
        )}

        {activeView === 'mcc' && (
          <div className="space-y-1">
            <button onClick={() => addMccActor('Acteur interne', 'internal')} className={btnCls}>
              <User className="h-3.5 w-3.5 text-blue-400" /> + Acteur interne
            </button>
            <button onClick={() => addMccActor('Acteur externe', 'external')} className={btnCls}>
              <User className="h-3.5 w-3.5 text-amber-400" /> + Acteur externe
            </button>
          </div>
        )}

        {activeView === 'mct' && (
          <div className="space-y-1">
            <button onClick={() => addMctEvent('Événement déclencheur', 'trigger')} className={btnCls}>
              <Zap className="h-3.5 w-3.5 text-amber-400" /> + Événement déclencheur
            </button>
            <button onClick={() => addMctEvent('Événement résultat', 'result')} className={btnCls}>
              <Zap className="h-3.5 w-3.5 text-emerald-400" /> + Événement résultat
            </button>
            <button onClick={() => addMctOperation()} className={btnCls}>
              <Cpu className="h-3.5 w-3.5 text-blue-400" /> + Opération
            </button>
            <button
              onClick={() => {
                if (project.mct.operations.length > 0) {
                  addMctSync(project.mct.operations[0].id);
                }
              }}
              disabled={project.mct.operations.length === 0}
              className={`${btnCls} disabled:opacity-40`}
            >
              <GitMerge className="h-3.5 w-3.5 text-violet-400" /> + Synchronisation
            </button>
          </div>
        )}

        {activeView === 'mot' && (
          <div className="space-y-1">
            <button onClick={() => addMotWorkstation()} className={btnCls}>
              <Plus className="h-3.5 w-3.5 text-blue-400" /> + Poste de travail
            </button>
            <button onClick={() => addMotPhase()} className={btnCls}>
              <Plus className="h-3.5 w-3.5 text-emerald-400" /> + Période / Phase
            </button>
          </div>
        )}

        {activeView === 'mpd' && (
          <div className="text-[11px] opacity-70 px-1">
            Configurez le SGBD et les options DDL directement dans la vue MPD.
          </div>
        )}
      </div>

      {/* Explorer Tree */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
        <div className="text-[10px] font-semibold uppercase tracking-wider opacity-60 px-1">
          Explorateur du modèle
        </div>

        {(activeView === 'mcd' || activeView === 'dictionary') && (
          <>
            <div className="space-y-0.5">
              <div className="text-[11px] font-semibold opacity-70 px-1">
                Entités ({project.mcd.entities.length})
              </div>
              {project.mcd.entities.map((e) => (
                <button
                  key={e.id}
                  onClick={() => setSelectedItem({ kind: 'mcd-entity', id: e.id })}
                  className={itemCls(selectedItem?.id === e.id)}
                >
                  <span>{e.name}</span>
                  <span className="opacity-50 text-[10px]">{e.attributes.length}</span>
                </button>
              ))}
            </div>
            <div className="space-y-0.5">
              <div className="text-[11px] font-semibold opacity-70 px-1">
                Associations ({project.mcd.associations.length})
              </div>
              {project.mcd.associations.map((a) => (
                <button
                  key={a.id}
                  onClick={() => setSelectedItem({ kind: 'mcd-association', id: a.id })}
                  className={itemCls(selectedItem?.id === a.id)}
                >
                  <span>{a.name}</span>
                </button>
              ))}
            </div>
            {project.mcd.inheritances.length > 0 && (
              <div className="space-y-0.5">
                <div className="text-[11px] font-semibold opacity-70 px-1">
                  Héritages ({project.mcd.inheritances.length})
                </div>
                {project.mcd.inheritances.map((i) => {
                  const parent = project.mcd.entities.find((e) => e.id === i.parentEntityId)?.name ?? i.parentEntityId;
                  return (
                    <button
                      key={i.id}
                      onClick={() => setSelectedItem({ kind: 'mcd-inheritance', id: i.id })}
                      className={itemCls(selectedItem?.id === i.id)}
                    >
                      <span>{parent} ({i.constraint})</span>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}

        {(activeView === 'mld' || activeView === 'mpd') && (
          <div className="space-y-0.5">
            <div className="text-[11px] font-semibold opacity-70 px-1">
              Tables ({project.mld.tables.length})
            </div>
            {project.mld.tables.map((t) => (
              <button
                key={t.id}
                onClick={() => setSelectedItem({ kind: 'mld-table', id: t.id })}
                className={itemCls(selectedItem?.id === t.id)}
              >
                <span>{t.name}</span>
                <span className="opacity-50 text-[10px]">{t.columns.length} col</span>
              </button>
            ))}
          </div>
        )}

        {activeView === 'mcc' && (
          <>
            <div className="space-y-0.5">
              <div className="text-[11px] font-semibold opacity-70 px-1">Acteurs ({project.mcc.actors.length})</div>
              {project.mcc.actors.map((a) => (
                <button
                  key={a.id}
                  onClick={() => setSelectedItem({ kind: 'mcc-actor', id: a.id })}
                  className={itemCls(selectedItem?.id === a.id)}
                >
                  <span>{a.name}</span>
                </button>
              ))}
            </div>
            <div className="space-y-0.5">
              <div className="text-[11px] font-semibold opacity-70 px-1">Flux ({project.mcc.flows.length})</div>
              {project.mcc.flows.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setSelectedItem({ kind: 'mcc-flow', id: f.id })}
                  className={itemCls(selectedItem?.id === f.id)}
                >
                  <span>{f.number} — {f.label}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {activeView === 'mct' && (
          <>
            <div className="space-y-0.5">
              <div className="text-[11px] font-semibold opacity-70 px-1">Opérations ({project.mct.operations.length})</div>
              {project.mct.operations.map((o) => (
                <button
                  key={o.id}
                  onClick={() => setSelectedItem({ kind: 'mct-operation', id: o.id })}
                  className={itemCls(selectedItem?.id === o.id)}
                >
                  <span>{o.name}</span>
                </button>
              ))}
            </div>
            <div className="space-y-0.5">
              <div className="text-[11px] font-semibold opacity-70 px-1">Événements ({project.mct.events.length})</div>
              {project.mct.events.map((e) => (
                <button
                  key={e.id}
                  onClick={() => setSelectedItem({ kind: 'mct-event', id: e.id })}
                  className={itemCls(selectedItem?.id === e.id)}
                >
                  <span>{e.name}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {activeView === 'mot' && (
          <div className="space-y-0.5">
            <div className="text-[11px] font-semibold opacity-70 px-1">Tâches ({project.mot.tasks.length})</div>
            {project.mot.tasks.map((t) => (
              <button
                key={t.id}
                onClick={() => setSelectedItem({ kind: 'mot-task', id: t.id })}
                className={itemCls(selectedItem?.id === t.id)}
              >
                <span>{t.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}
