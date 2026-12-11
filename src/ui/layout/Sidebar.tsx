import {
  MousePointer2,
  Plus,
  PanelTop,
  Link2,
  Triangle,
  ShieldAlert,
  MessageSquare,
  Table2,
  User,
  Zap,
  GitMerge,
  Cpu,
  Clock,
  Briefcase,
} from 'lucide-react';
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

  const toolRowCls = (active = false) =>
    `flex items-center gap-2.5 w-full rounded-lg px-2.5 py-2 text-[13px] transition cursor-pointer text-left ${
      active
        ? isDark
          ? 'bg-[#2563EB]/20 text-[#60A5FA] font-medium'
          : 'bg-[#EFF6FF] text-[#2563EB] font-medium'
        : isDark
          ? 'text-[#CBD5E1] hover:bg-white/5 hover:text-white'
          : 'text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
    }`;

  const itemRowCls = (active: boolean) =>
    `flex items-center justify-between gap-2 w-full rounded-lg px-2.5 py-1.5 text-[13px] truncate cursor-pointer text-left transition ${
      active
        ? isDark
          ? 'bg-[#2563EB]/20 text-[#60A5FA] font-medium'
          : 'bg-[#EFF6FF] text-[#2563EB] font-medium'
        : isDark
          ? 'text-[#CBD5E1] hover:bg-white/5 hover:text-white'
          : 'text-[#334155] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
    }`;

  const iconTone = (active = false) =>
    active ? (isDark ? 'text-[#60A5FA]' : 'text-[#2563EB]') : isDark ? 'text-[#94A3B8]' : 'text-[#64748B]';

  const sectionTitleCls = `text-[13px] font-semibold tracking-tight px-2 mb-2 ${
    isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'
  }`;

  return (
    <aside
      className={`w-56 shrink-0 border-r flex flex-col overflow-hidden ${
        isDark
          ? 'bg-[#18181B] border-[#27272A] text-[#F1F5F9]'
          : 'bg-white border-[#E2E8F0] text-[#0F172A]'
      }`}
    >
      {/* Outils */}
      <div className={`px-3 pt-4 pb-3 border-b ${isDark ? 'border-[#27272A]' : 'border-[#F1F5F9]'}`}>
        <div className={sectionTitleCls}>Outils</div>

        {activeView === 'dictionary' && (
          <div className="space-y-0.5">
            <button onClick={() => addDictionaryEntry()} className={toolRowCls()}>
              <Plus className={`h-4 w-4 shrink-0 ${iconTone()}`} />
              <span>Nouvel attribut</span>
            </button>
          </div>
        )}

        {activeView === 'mcd' && (
          <div className="space-y-0.5">
            <button onClick={() => setSelectedItem(null)} className={toolRowCls(!selectedItem)}>
              <MousePointer2 className={`h-4 w-4 shrink-0 ${iconTone(!selectedItem)}`} />
              <span>Sélection</span>
            </button>
            <button
              onClick={() => addMcdEntity(`Entite_${project.mcd.entities.length + 1}`)}
              className={toolRowCls()}
            >
              <PanelTop className={`h-4 w-4 shrink-0 ${iconTone()}`} />
              <span>Entité</span>
            </button>
            <button
              onClick={() => addMcdAssociation(`Assoc_${project.mcd.associations.length + 1}`)}
              className={toolRowCls()}
            >
              <Link2 className={`h-4 w-4 shrink-0 ${iconTone()}`} />
              <span>Association</span>
            </button>
            <button
              onClick={() => {
                if (project.mcd.entities.length >= 2) {
                  addMcdInheritance(project.mcd.entities[0].id, [project.mcd.entities[1].id]);
                }
              }}
              disabled={project.mcd.entities.length < 2}
              className={`${toolRowCls()} disabled:opacity-40 disabled:cursor-not-allowed`}
            >
              <Triangle className={`h-4 w-4 shrink-0 ${iconTone()}`} />
              <span>Héritage</span>
            </button>
            <button onClick={() => addMcdConstraint('CIF')} className={toolRowCls()}>
              <ShieldAlert className={`h-4 w-4 shrink-0 ${iconTone()}`} />
              <span>Contrainte</span>
            </button>
            <button onClick={() => addMcdNote()} className={toolRowCls()}>
              <MessageSquare className={`h-4 w-4 shrink-0 ${iconTone()}`} />
              <span>Commentaire</span>
            </button>
          </div>
        )}

        {activeView === 'mld' && (
          <div className="space-y-0.5">
            <button onClick={() => setSelectedItem(null)} className={toolRowCls(!selectedItem)}>
              <MousePointer2 className={`h-4 w-4 shrink-0 ${iconTone(!selectedItem)}`} />
              <span>Sélection</span>
            </button>
            <button
              onClick={() => addManualMldTable(`table_${project.mld.tables.length + 1}`)}
              className={toolRowCls()}
            >
              <Table2 className={`h-4 w-4 shrink-0 ${iconTone()}`} />
              <span>Table manuelle</span>
            </button>
          </div>
        )}

        {activeView === 'mcc' && (
          <div className="space-y-0.5">
            <button onClick={() => setSelectedItem(null)} className={toolRowCls(!selectedItem)}>
              <MousePointer2 className={`h-4 w-4 shrink-0 ${iconTone(!selectedItem)}`} />
              <span>Sélection</span>
            </button>
            <button onClick={() => addMccActor('Acteur interne', 'internal')} className={toolRowCls()}>
              <User className={`h-4 w-4 shrink-0 ${iconTone()}`} />
              <span>Acteur interne</span>
            </button>
            <button onClick={() => addMccActor('Acteur externe', 'external')} className={toolRowCls()}>
              <User className={`h-4 w-4 shrink-0 ${iconTone()}`} />
              <span>Acteur externe</span>
            </button>
          </div>
        )}

        {activeView === 'mct' && (
          <div className="space-y-0.5">
            <button onClick={() => setSelectedItem(null)} className={toolRowCls(!selectedItem)}>
              <MousePointer2 className={`h-4 w-4 shrink-0 ${iconTone(!selectedItem)}`} />
              <span>Sélection</span>
            </button>
            <button onClick={() => addMctEvent('Événement déclencheur', 'trigger')} className={toolRowCls()}>
              <Zap className={`h-4 w-4 shrink-0 ${iconTone()}`} />
              <span>Événement déclencheur</span>
            </button>
            <button onClick={() => addMctEvent('Événement résultat', 'result')} className={toolRowCls()}>
              <Zap className={`h-4 w-4 shrink-0 ${iconTone()}`} />
              <span>Événement résultat</span>
            </button>
            <button onClick={() => addMctOperation()} className={toolRowCls()}>
              <Cpu className={`h-4 w-4 shrink-0 ${iconTone()}`} />
              <span>Opération</span>
            </button>
            <button
              onClick={() => {
                if (project.mct.operations.length > 0) {
                  addMctSync(project.mct.operations[0].id);
                }
              }}
              disabled={project.mct.operations.length === 0}
              className={`${toolRowCls()} disabled:opacity-40 disabled:cursor-not-allowed`}
            >
              <GitMerge className={`h-4 w-4 shrink-0 ${iconTone()}`} />
              <span>Synchronisation</span>
            </button>
          </div>
        )}

        {activeView === 'mot' && (
          <div className="space-y-0.5">
            <button onClick={() => addMotWorkstation()} className={toolRowCls()}>
              <Briefcase className={`h-4 w-4 shrink-0 ${iconTone()}`} />
              <span>Poste de travail</span>
            </button>
            <button onClick={() => addMotPhase()} className={toolRowCls()}>
              <Clock className={`h-4 w-4 shrink-0 ${iconTone()}`} />
              <span>Période / Phase</span>
            </button>
          </div>
        )}

        {activeView === 'mpd' && (
          <div className={`text-xs px-2 leading-relaxed ${isDark ? 'text-[#94A3B8]' : 'text-[#64748B]'}`}>
            Configurez le SGBD et les options SQL directement dans la vue principale.
          </div>
        )}
      </div>

      {/* Objets du modèle */}
      <div className="flex-1 overflow-y-auto px-3 py-4">
        <div className={sectionTitleCls}>Objets du modèle</div>

        {(activeView === 'mcd' || activeView === 'dictionary') && (
          <div className="space-y-0.5">
            {project.mcd.entities.map((e) => {
              const active = selectedItem?.id === e.id;
              return (
                <button
                  key={e.id}
                  onClick={() => setSelectedItem({ kind: 'mcd-entity', id: e.id })}
                  className={itemRowCls(active)}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <PanelTop className={`h-4 w-4 shrink-0 ${iconTone(active)}`} />
                    <span className="truncate">{e.name}</span>
                  </span>
                </button>
              );
            })}

            {project.mcd.associations.map((a) => {
              const active = selectedItem?.id === a.id;
              return (
                <button
                  key={a.id}
                  onClick={() => setSelectedItem({ kind: 'mcd-association', id: a.id })}
                  className={itemRowCls(active)}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Link2 className={`h-4 w-4 shrink-0 ${iconTone(active)}`} />
                    <span className="truncate">{a.name}</span>
                  </span>
                </button>
              );
            })}

            {project.mcd.inheritances.map((i) => {
              const parent = project.mcd.entities.find((e) => e.id === i.parentEntityId)?.name ?? i.parentEntityId;
              const active = selectedItem?.id === i.id;
              return (
                <button
                  key={i.id}
                  onClick={() => setSelectedItem({ kind: 'mcd-inheritance', id: i.id })}
                  className={itemRowCls(active)}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Triangle className={`h-4 w-4 shrink-0 ${iconTone(active)}`} />
                    <span className="truncate">
                      {parent} ({i.constraint})
                    </span>
                  </span>
                </button>
              );
            })}

            {project.mcd.constraints.map((c) => {
              const active = selectedItem?.id === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => setSelectedItem({ kind: 'mcd-constraint', id: c.id })}
                  className={itemRowCls(active)}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <ShieldAlert className={`h-4 w-4 shrink-0 ${iconTone(active)}`} />
                    <span className="truncate">{c.label || c.type}</span>
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {(activeView === 'mld' || activeView === 'mpd') && (
          <div className="space-y-0.5">
            {project.mld.tables.map((t) => {
              const active = selectedItem?.id === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setSelectedItem({ kind: 'mld-table', id: t.id })}
                  className={itemRowCls(active)}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Table2 className={`h-4 w-4 shrink-0 ${iconTone(active)}`} />
                    <span className="truncate">{t.name}</span>
                  </span>
                  <span className="text-[11px] text-[#94A3B8] shrink-0">{t.columns.length}</span>
                </button>
              );
            })}
          </div>
        )}

        {activeView === 'mcc' && (
          <div className="space-y-0.5">
            {project.mcc.actors.map((a) => {
              const active = selectedItem?.id === a.id;
              return (
                <button
                  key={a.id}
                  onClick={() => setSelectedItem({ kind: 'mcc-actor', id: a.id })}
                  className={itemRowCls(active)}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <User className={`h-4 w-4 shrink-0 ${iconTone(active)}`} />
                    <span className="truncate">{a.name}</span>
                  </span>
                </button>
              );
            })}
            {project.mcc.flows.map((f) => {
              const active = selectedItem?.id === f.id;
              return (
                <button
                  key={f.id}
                  onClick={() => setSelectedItem({ kind: 'mcc-flow', id: f.id })}
                  className={itemRowCls(active)}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Link2 className={`h-4 w-4 shrink-0 ${iconTone(active)}`} />
                    <span className="truncate">
                      {f.number} — {f.label}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {activeView === 'mct' && (
          <div className="space-y-0.5">
            {project.mct.operations.map((o) => {
              const active = selectedItem?.id === o.id;
              return (
                <button
                  key={o.id}
                  onClick={() => setSelectedItem({ kind: 'mct-operation', id: o.id })}
                  className={itemRowCls(active)}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Cpu className={`h-4 w-4 shrink-0 ${iconTone(active)}`} />
                    <span className="truncate">{o.name}</span>
                  </span>
                </button>
              );
            })}
            {project.mct.events.map((e) => {
              const active = selectedItem?.id === e.id;
              return (
                <button
                  key={e.id}
                  onClick={() => setSelectedItem({ kind: 'mct-event', id: e.id })}
                  className={itemRowCls(active)}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Zap className={`h-4 w-4 shrink-0 ${iconTone(active)}`} />
                    <span className="truncate">{e.name}</span>
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {activeView === 'mot' && (
          <div className="space-y-0.5">
            {project.mot.tasks.map((t) => {
              const active = selectedItem?.id === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setSelectedItem({ kind: 'mot-task', id: t.id })}
                  className={itemRowCls(active)}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Briefcase className={`h-4 w-4 shrink-0 ${iconTone(active)}`} />
                    <span className="truncate">{t.name}</span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
