import { useState, useEffect, useRef } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Keyboard } from 'lucide-react';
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

interface DiagnosticsPanelProps {
  onOpenShortcuts?: () => void;
}

export function DiagnosticsPanel({ onOpenShortcuts }: DiagnosticsPanelProps) {
  const [expanded, setExpanded] = useState(false);
  const project = useProjectStore((s) => s.project);
  const theme = useProjectStore((s) => s.theme);
  const setActiveView = useProjectStore((s) => s.setActiveView);
  const setSelectedItem = useProjectStore((s) => s.setSelectedItem);
  const isDark = theme === 'dark';

  const [diagnostics, setDiagnostics] = useState<ValidationDiagnostic[]>(() => validateProject(project));
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      setDiagnostics(validateProject(project));
    }, 120);
    return () => window.clearTimeout(timer);
  }, [project]);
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
      className={`shrink-0 border-t ${
        isDark
          ? 'bg-[#18181B] border-[#27272A] text-[#E2E8F0]'
          : 'bg-white border-[#E2E8F0] text-[#334155]'
      }`}
    >
      <div className="flex items-center justify-between">
        <button
          onClick={() => setExpanded((v) => !v)}
          className={`flex flex-1 items-center justify-between px-4 py-1.5 text-xs cursor-pointer transition ${
            isDark ? 'hover:bg-white/5' : 'hover:bg-[#F8FAFC]'
          }`}
        >
          <div className="flex items-center gap-3">
            <span className={`font-semibold ${isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'}`}>Cohérence Merise</span>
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
          {expanded ? <ChevronDown className="h-3.5 w-3.5 text-[#64748B]" /> : <ChevronUp className="h-3.5 w-3.5 text-[#64748B]" />}
        </button>

        {onOpenShortcuts && (
          <button
            onClick={onOpenShortcuts}
            title="Raccourcis clavier (?)"
            className={`flex items-center gap-1.5 border-l px-3 py-1.5 text-xs font-medium cursor-pointer transition ${
              isDark
                ? 'border-[#27272A] text-[#94A3B8] hover:bg-white/5 hover:text-white'
                : 'border-[#E2E8F0] text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
            }`}
          >
            <Keyboard className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Raccourcis</span>
          </button>
        )}
      </div>

      {expanded && (
        <div
          className={`max-h-40 overflow-y-auto border-t divide-y text-xs ${
            isDark ? 'border-[#27272A] divide-[#27272A]' : 'border-[#E2E8F0] divide-[#F1F5F9]'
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
