import { useState } from 'react';
import { Plus, Download, Trash2, Grid3X3, LayoutGrid } from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import type { CrudOperation, MotExecutionMode } from '../../core/types';

const MODE_LABELS: Record<MotExecutionMode, { label: string; color: string }> = {
  manual: { label: 'Manuel', color: 'bg-amber-500/20 text-amber-400' },
  automated: { label: 'Automatisé', color: 'bg-blue-500/20 text-blue-400' },
  realtime: { label: 'Temps réel', color: 'bg-emerald-500/20 text-emerald-400' },
  batch: { label: 'Différé', color: 'bg-violet-500/20 text-violet-400' },
};

const CRUD_OPS: CrudOperation[] = ['C', 'R', 'U', 'D'];

export function MotView() {
  const store = useProjectStore();
  const { project, theme, selectedItem, setSelectedItem } = store;
  const [subTab, setSubTab] = useState<'swimlane' | 'crud'>('swimlane');
  const isDark = theme === 'dark';

  const workstations = [...project.mot.workstations].sort((a, b) => a.order - b.order);
  const phases = [...project.mot.phases].sort((a, b) => a.order - b.order);

  return (
    <div className="flex h-full flex-col overflow-hidden p-6 gap-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Modèle Organisationnel des Traitements (MOT)</h2>
          <p className="text-xs text-[#86868B]">
            Répartition chronologique des traitements par poste de travail, mode d'exécution et matrice CRUD.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div
            className={`flex rounded-xl p-1 text-xs ${
              isDark ? 'bg-white/[0.07]' : 'bg-black/[0.045]'
            }`}
          >
            <button
              onClick={() => setSubTab('swimlane')}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium cursor-pointer transition ${
                subTab === 'swimlane'
                  ? isDark
                    ? 'bg-[#3A3A3C] text-white shadow-xs'
                    : 'bg-white text-[#1D1D1F] shadow-xs'
                  : 'text-[#6E6E73] hover:text-[#1D1D1F]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Tableau MOT
            </button>
            <button
              onClick={() => setSubTab('crud')}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium cursor-pointer transition ${
                subTab === 'crud'
                  ? isDark
                    ? 'bg-[#3A3A3C] text-white shadow-xs'
                    : 'bg-white text-[#1D1D1F] shadow-xs'
                  : 'text-[#6E6E73] hover:text-[#1D1D1F]'
              }`}
            >
              <Grid3X3 className="h-3.5 w-3.5" /> Matrice CRUD
            </button>
          </div>

          <button
            onClick={() => store.importMctToMot()}
            className="flex items-center gap-1.5 rounded-lg bg-[#0071E3] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0077ED] shadow-xs cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Importer du MCT
          </button>
        </div>
      </div>

      {/* Swimlane view */}
      {subTab === 'swimlane' && (
        <div
          className={`flex-1 overflow-auto rounded-xl border shadow-[0_1px_4px_rgba(0,0,0,0.04)] ${
            isDark ? 'border-white/10 bg-[#242426]' : 'border-black/[0.08] bg-white'
          }`}
        >
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className={isDark ? 'bg-slate-900 border-b border-slate-800' : 'bg-slate-50 border-b border-slate-200'}>
                <th className="w-44 border-r border-slate-700/40 px-3 py-2 text-left font-semibold">
                  Période / Déroulement
                </th>
                {workstations.map((ws) => (
                  <th key={ws.id} className="min-w-[230px] border-r border-slate-700/40 px-3 py-2 text-left">
                    <div className="flex items-center justify-between gap-1">
                      <input
                        value={ws.name}
                        onChange={(e) => store.updateMotWorkstation(ws.id, { name: e.target.value })}
                        className="bg-transparent font-semibold focus:outline-none focus:ring-1 focus:ring-blue-500 rounded px-1"
                      />
                      <button
                        onClick={() => store.deleteMotWorkstation(ws.id)}
                        className="text-rose-400 opacity-50 hover:opacity-100 cursor-pointer"
                        title="Supprimer le poste"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-700/40">
              {phases.map((ph) => (
                <tr key={ph.id}>
                  <td className="align-top border-r border-slate-700/40 p-2.5 bg-slate-500/5">
                    <div className="flex items-center justify-between gap-1">
                      <input
                        value={ph.periodLabel}
                        onChange={(e) => store.updateMotPhase(ph.id, { periodLabel: e.target.value })}
                        className="w-full bg-transparent font-medium focus:outline-none focus:ring-1 focus:ring-blue-500 rounded px-1"
                      />
                      <button
                        onClick={() => store.deleteMotPhase(ph.id)}
                        className="text-rose-400 opacity-50 hover:opacity-100 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </td>
                  {workstations.map((ws) => {
                    const cellTasks = project.mot.tasks.filter(
                      (t) => t.phaseId === ph.id && t.workstationId === ws.id
                    );
                    return (
                      <td key={ws.id} className="align-top border-r border-slate-700/40 p-2 space-y-2">
                        {cellTasks.map((task) => {
                          const modeMeta = MODE_LABELS[task.mode];
                          const isSelected = selectedItem?.id === task.id;
                          return (
                            <div
                              key={task.id}
                              onClick={() => setSelectedItem({ kind: 'mot-task', id: task.id })}
                              className={`rounded-lg border p-2.5 space-y-1.5 cursor-pointer transition ${
                                isSelected
                                  ? 'border-blue-400 ring-2 ring-blue-500/30 bg-blue-500/10'
                                  : isDark
                                    ? 'border-slate-700 bg-slate-900 hover:border-slate-600'
                                    : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-1">
                                <span className="font-semibold">{task.name}</span>
                                <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium shrink-0 ${modeMeta.color}`}>
                                  {modeMeta.label}
                                </span>
                              </div>
                              {task.actions.length > 0 && (
                                <ul className="text-[11px] opacity-75 space-y-0.5">
                                  {task.actions.map((a, i) => (
                                    <li key={i}>• {a}</li>
                                  ))}
                                </ul>
                              )}
                              {task.linkedMctOperationId && (
                                <div className="text-[10px] text-sky-400/80">Lié au MCT</div>
                              )}
                            </div>
                          );
                        })}

                        <button
                          onClick={() => store.addMotTask(ph.id, ws.id)}
                          className="flex w-full items-center justify-center gap-1 rounded border border-dashed border-slate-600/60 py-1 text-[11px] opacity-60 hover:opacity-100 hover:border-blue-500 cursor-pointer"
                        >
                          <Plus className="h-3 w-3" /> Ajouter une tâche
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* CRUD Matrix view */}
      {subTab === 'crud' && (
        <div
          className={`flex-1 overflow-auto rounded-lg border ${
            isDark ? 'border-slate-800 bg-slate-900/50' : 'border-slate-200 bg-white'
          }`}
        >
          {project.mcd.entities.length === 0 || project.mot.tasks.length === 0 ? (
            <div className="p-6 text-xs opacity-60">
              Ajoutez au moins une entité dans le MCD et une tâche dans le MOT pour utiliser la matrice CRUD.
            </div>
          ) : (
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className={isDark ? 'bg-slate-900 border-b border-slate-800' : 'bg-slate-50 border-b border-slate-200'}>
                  <th className="px-3 py-2 text-left font-semibold">Tâche MOT \ Entité MCD</th>
                  {project.mcd.entities.map((e) => (
                    <th key={e.id} className="px-3 py-2 text-center font-semibold">
                      {e.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/40">
                {project.mot.tasks.map((task) => (
                  <tr key={task.id}>
                    <td className="px-3 py-2 font-medium">{task.name}</td>
                    {project.mcd.entities.map((ent) => {
                      const ops = task.crudLinks.find((c) => c.entityId === ent.id)?.ops ?? [];
                      return (
                        <td key={ent.id} className="px-2 py-2 text-center">
                          <div className="inline-flex gap-1">
                            {CRUD_OPS.map((op) => {
                              const active = ops.includes(op);
                              return (
                                <button
                                  key={op}
                                  onClick={() => store.toggleMotCrud(task.id, ent.id, op)}
                                  className={`h-6 w-6 rounded text-[11px] font-bold cursor-pointer transition ${
                                    active
                                      ? 'bg-blue-600 text-white'
                                      : isDark
                                        ? 'bg-slate-800 text-slate-500 hover:text-slate-200'
                                        : 'bg-slate-100 text-slate-400 hover:text-slate-800'
                                  }`}
                                >
                                  {op}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
