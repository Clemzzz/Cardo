import { useState, useMemo } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react';
import { useProjectStore, type ActiveView, type SelectedItemKind } from '../../store/useProjectStore';
import { validateProject } from '../../core/validator';
import type { ValidationDiagnostic } from '../../core/types';

function guessSelectionKind(diag: ValidationDiagnostic): SelectedItemKind | null {
  if (!diag.targetId) return null;
  if (diag.model === 'dictionary') return 'dictionary';
  if (diag.model === 'mld') return 'mld-table';
  if (diag.model === 'mot') return 'mot-task';
  if (diag.model === 'mcc') return diag.targetId.startsWith('flw') ? 'mcc-flow' : 'mcc-actor';
  if (diag.model === 'mct') {
    if (diag.targetId.startsWith('sync')) return 'mct-sync';
    if (diag.targetId.startsWith('op')) return 'mct-operation';
    return 'mct-event';
  }
  if (diag.model === 'mcd') {
    if (diag.targetId.startsWith('assoc')) return 'mcd-association';
    if (diag.targetId.startsWith('lnk')) return 'mcd-link';
    if (diag.targetId.startsWith('inh')) return 'mcd-inheritance';
    if (diag.targetId.startsWith('cst')) return 'mcd-constraint';
    return 'mcd-entity';
  }
  return null;
}

export function DiagnosticsPanel() {
  const [expanded, setExpanded] = useState(false);
  const { project, theme, setActiveView, setSelectedItem } = useProjectStore();
  const isDark = theme === 'dark';

  const diagnostics = useMemo(() => validateProject(project), [project]);
  const errorCount = diagnostics.filter((d) => d.severity === 'error').length;
  const warnCount = diagnostics.filter((d) => d.severity === 'warning').length;

  const handleSelectDiag = (diag: ValidationDiagnostic) => {
    setActiveView(diag.model as ActiveView);
    const kind = guessSelectionKind(diag);
    if (kind && diag.targetId) {
      setSelectedItem({ kind, id: diag.targetId });
    }
  };

  return (
    <div
      className={`shrink-0 border-t backdrop-blur-xl ${
        isDark
          ? 'bg-[#2C2C2E]/90 border-white/10 text-[#F5F5F7]'
          : 'bg-white/90 border-black/[0.08] text-[#1D1D1F]'
      }`}
    >
      <button
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between px-4 py-1.5 text-xs hover:bg-black/[0.03] cursor-pointer"
      >
        <div className="flex items-center gap-3">
          <span className="font-semibold">Cohérence Merise</span>
          {errorCount === 0 && warnCount === 0 ? (
            <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-3.5 w-3.5" /> Aucun problème détecté
            </span>
          ) : (
            <>
              <span className="flex items-center gap-1 text-rose-600">
                <AlertCircle className="h-3.5 w-3.5" /> {errorCount} erreur{errorCount > 1 ? 's' : ''}
              </span>
              <span className="flex items-center gap-1 text-amber-600">
                <AlertTriangle className="h-3.5 w-3.5" /> {warnCount} avertissement{warnCount > 1 ? 's' : ''}
              </span>
            </>
          )}
        </div>
        {expanded ? <ChevronDown className="h-3.5 w-3.5 opacity-60" /> : <ChevronUp className="h-3.5 w-3.5 opacity-60" />}
      </button>

      {expanded && (
        <div
          className={`max-h-40 overflow-y-auto border-t divide-y text-xs ${
            isDark ? 'border-white/10 divide-white/5' : 'border-black/[0.06] divide-black/[0.05]'
          }`}
        >
          {diagnostics.length === 0 ? (
            <div className="px-3 py-2 opacity-60">Tous les modèles Merise sont cohérents.</div>
          ) : (
            diagnostics.map((d) => (
              <button
                key={d.id}
                onClick={() => handleSelectDiag(d)}
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left hover:bg-blue-500/10 cursor-pointer"
              >
                {d.severity === 'error' ? (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                )}
                <span className="rounded bg-slate-500/20 px-1.5 py-0.5 font-mono text-[10px] uppercase">
                  {d.model}
                </span>
                <span className="truncate">{d.message}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
