import { useState } from 'react';
import { X, Database, AlertTriangle } from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';

interface SqlImportModalProps {
  open: boolean;
  onClose: () => void;
}

const EXAMPLE_DDL = `CREATE TABLE auteur (
  id_auteur INT PRIMARY KEY,
  nom_auteur VARCHAR(100) NOT NULL
);

CREATE TABLE livre (
  id_livre INT PRIMARY KEY,
  titre VARCHAR(180) NOT NULL,
  id_auteur INT NOT NULL,
  FOREIGN KEY (id_auteur) REFERENCES auteur (id_auteur)
);`;

export function SqlImportModal({ open, onClose }: SqlImportModalProps) {
  const importSql = useProjectStore((s) => s.importSql);
  const setActiveView = useProjectStore((s) => s.setActiveView);
  const theme = useProjectStore((s) => s.theme);
  const [sql, setSql] = useState(EXAMPLE_DDL);
  const [mode, setMode] = useState<'replace-data' | 'new-project'>('replace-data');
  const [warnings, setWarnings] = useState<string[]>([]);

  if (!open) return null;

  const isDark = theme === 'dark';

  const handleImport = () => {
    const res = importSql(sql, mode);
    setWarnings(res.warnings);
    if (res.tableCount > 0) {
      setActiveView('mcd');
      if (res.warnings.length === 0) onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sql-import-modal-title"
        className={`w-full max-w-2xl rounded-xl border shadow-2xl overflow-hidden ${
          isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div
          className={`flex items-center justify-between px-4 py-3 border-b ${
            isDark ? 'border-slate-800' : 'border-slate-200'
          }`}
        >
          <h2 id="sql-import-modal-title" className="flex items-center gap-2 font-semibold text-sm">
            <Database className="h-4 w-4 text-emerald-400" />
            Rétro-ingénierie SQL → MLD → MCD
          </h2>
          <button
            onClick={onClose}
            title="Fermer"
            aria-label="Fermer l'import SQL"
            className="p-1 rounded hover:bg-slate-500/20 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
            Colle un script SQL DDL (<code>CREATE TABLE</code>, <code>PRIMARY KEY</code>, <code>FOREIGN KEY</code>,{' '}
            <code>ALTER TABLE</code>). Cardo reconstruira le Dictionnaire, le MLD et le MCD.
          </p>

          <textarea
            value={sql}
            onChange={(e) => setSql(e.target.value)}
            rows={11}
            spellCheck={false}
            aria-label="Script SQL DDL"
            className={`w-full rounded-lg border p-3 font-mono text-xs focus:outline-none focus:ring-2 focus:ring-blue-500 ${
              isDark
                ? 'bg-slate-950 border-slate-700 text-emerald-300'
                : 'bg-slate-50 border-slate-300 text-slate-800'
            }`}
          />

          <div className="flex flex-wrap gap-4 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                checked={mode === 'replace-data'}
                onChange={() => setMode('replace-data')}
              />
              Remplacer le volet Données (conserver MCC / MCT / MOT)
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                checked={mode === 'new-project'}
                onChange={() => setMode('new-project')}
              />
              Créer un nouveau projet vierge
            </label>
          </div>

          {warnings.length > 0 && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs space-y-1">
              <div className="flex items-center gap-1.5 font-medium text-amber-400">
                <AlertTriangle className="h-3.5 w-3.5" />
                Avertissements de parsing ({warnings.length})
              </div>
              <ul className="list-disc pl-5 text-amber-200/90 space-y-0.5 max-h-24 overflow-y-auto">
                {warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div
          className={`flex items-center justify-end gap-2 px-4 py-3 border-t ${
            isDark ? 'border-slate-800 bg-slate-900/60' : 'border-slate-200 bg-slate-50'
          }`}
        >
          <button
            onClick={onClose}
            className="rounded-md px-3 py-1.5 text-xs font-medium hover:bg-slate-500/20 cursor-pointer"
          >
            Fermer
          </button>
          <button
            onClick={handleImport}
            className="rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-emerald-500 cursor-pointer"
          >
            Analyser et reconstruire le MCD
          </button>
        </div>
      </div>
    </div>
  );
}
