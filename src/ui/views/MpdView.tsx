import { useMemo, useState } from 'react';
import { Copy, Check, Download, Upload, RefreshCw } from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { generateSqlDdl } from '../../core/mldToSql';
import { downloadTextFile } from '../utils/canvasExport';
import type { NamingConvention, SqlDialect } from '../../core/types';

const DIALECTS: { id: SqlDialect; label: string }[] = [
  { id: 'postgresql', label: 'PostgreSQL' },
  { id: 'mysql', label: 'MySQL / MariaDB' },
  { id: 'sqlite', label: 'SQLite' },
  { id: 'oracle', label: 'Oracle' },
  { id: 'sqlserver', label: 'SQL Server' },
];

interface MpdViewProps {
  onOpenSqlImport: () => void;
}

export function MpdView({ onOpenSqlImport }: MpdViewProps) {
  const { project, theme, setMpdDialect, updateMpdOptions, updateMpdTableOptions, syncMldFromMcd } =
    useProjectStore();
  const [copied, setCopied] = useState(false);
  const isDark = theme === 'dark';

  const sql = useMemo(
    () => generateSqlDdl(project.mld, project.mpd, project.mcd.constraints),
    [project.mld, project.mpd, project.mcd.constraints]
  );

  const handleCopy = async () => {
    await navigator.clipboard?.writeText(sql);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownload = () => {
    const slug = project.metadata.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'schema';
    downloadTextFile(`${slug}-${project.mpd.dialect}.sql`, sql, 'text/sql');
  };

  const cardCls = `rounded-xl border p-4 space-y-3 shadow-[0_1px_4px_rgba(0,0,0,0.03)] ${
    isDark ? 'bg-[#242426] border-white/10' : 'bg-white border-black/[0.08]'
  }`;

  const inputCls = `w-full rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#0071E3]/30 ${
    isDark ? 'bg-[#1C1C1E] border-white/10 text-[#F5F5F7]' : 'bg-white border-black/[0.12] text-[#1D1D1F]'
  }`;

  return (
    <div className="grid h-full grid-cols-1 lg:grid-cols-12 gap-4 p-4 overflow-hidden">
      {/* Left config panel */}
      <div className="lg:col-span-4 flex flex-col gap-3 overflow-y-auto pr-1">
        <div className={cardCls}>
          <div className="text-xs font-semibold uppercase tracking-wider opacity-70">SGBD cible</div>
          <div className="grid grid-cols-2 gap-1.5">
            {DIALECTS.map((d) => (
              <button
                key={d.id}
                onClick={() => setMpdDialect(d.id)}
                className={`rounded-md border px-2.5 py-1.5 text-xs font-medium text-left transition cursor-pointer ${
                  project.mpd.dialect === d.id
                    ? 'border-blue-500 bg-blue-600/20 text-blue-400'
                    : isDark
                      ? 'border-slate-700 hover:bg-slate-800'
                      : 'border-slate-200 hover:bg-slate-100'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        <div className={cardCls}>
          <div className="text-xs font-semibold uppercase tracking-wider opacity-70">Options de génération DDL</div>
          <div>
            <label className="block text-[11px] opacity-70 mb-1">Convention de nommage</label>
            <select
              className={inputCls}
              value={project.mpd.options.namingConvention}
              onChange={(e) => updateMpdOptions({ namingConvention: e.target.value as NamingConvention })}
            >
              <option value="snake_case">snake_case</option>
              <option value="camelCase">camelCase</option>
              <option value="UPPER_CASE">UPPER_CASE</option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={project.mpd.options.includeDropStatements}
              onChange={(e) => updateMpdOptions({ includeDropStatements: e.target.checked })}
            />
            Inclure DROP TABLE IF EXISTS
          </label>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={project.mpd.options.includeComments}
              onChange={(e) => updateMpdOptions({ includeComments: e.target.checked })}
            />
            Inclure les commentaires SQL & Merise 2
          </label>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={project.mpd.options.quoteIdentifiers}
              onChange={(e) => updateMpdOptions({ quoteIdentifiers: e.target.checked })}
            />
            Protéger les identifiants (guillemets)
          </label>
        </div>

        <div className={cardCls}>
          <div className="text-xs font-semibold uppercase tracking-wider opacity-70">Options physiques par table</div>
          <div className="space-y-2 max-h-52 overflow-y-auto">
            {project.mld.tables.map((t) => {
              const opt = project.mpd.tableOptions[t.id] ?? {};
              return (
                <div key={t.id} className="space-y-1 border-b border-slate-700/30 pb-2 last:border-0">
                  <div className="font-mono text-xs font-semibold">{t.name}</div>
                  {project.mpd.dialect === 'mysql' && (
                    <input
                      className={inputCls}
                      placeholder="Moteur (ex. InnoDB)"
                      value={opt.engine ?? ''}
                      onChange={(e) => updateMpdTableOptions(t.id, { engine: e.target.value })}
                    />
                  )}
                  <input
                    className={inputCls}
                    placeholder="Suffixe SQL personnalisé (optionnel)"
                    value={opt.customSqlSuffix ?? ''}
                    onChange={(e) => updateMpdTableOptions(t.id, { customSqlSuffix: e.target.value })}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Right SQL preview */}
      <div
        className={`lg:col-span-8 flex flex-col min-h-0 rounded-xl border overflow-hidden shadow-[0_1px_4px_rgba(0,0,0,0.04)] ${
          isDark ? 'border-white/10 bg-[#1C1C1E]' : 'border-black/[0.08] bg-white'
        }`}
      >
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 text-xs ${
            isDark
              ? 'border-white/10 bg-[#242426] text-[#F5F5F7]'
              : 'border-black/[0.07] bg-[#FBFBFD] text-[#1D1D1F]'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="font-semibold whitespace-nowrap">Script SQL ({project.mpd.dialect.toUpperCase()})</span>
            {project.mld.isStale && (
              <button
                onClick={syncMldFromMcd}
                className="flex items-center gap-1 rounded-md bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-600 hover:bg-amber-500/25 cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="h-3 w-3 shrink-0" /> Resynchroniser
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={onOpenSqlImport}
              className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 transition cursor-pointer whitespace-nowrap ${
                isDark
                  ? 'border-white/10 bg-white/5 hover:bg-white/10'
                  : 'border-black/[0.09] bg-white hover:bg-[#F5F5F7]'
              }`}
            >
              <Upload className="h-3.5 w-3.5 shrink-0 text-[#0071E3]" /> Importer SQL
            </button>
            <button
              onClick={handleCopy}
              className={`flex items-center gap-1 rounded-lg border px-2.5 py-1 transition cursor-pointer whitespace-nowrap ${
                isDark
                  ? 'border-white/10 bg-white/5 hover:bg-white/10'
                  : 'border-black/[0.09] bg-white hover:bg-[#F5F5F7]'
              }`}
            >
              {copied ? <Check className="h-3.5 w-3.5 shrink-0 text-emerald-500" /> : <Copy className="h-3.5 w-3.5 shrink-0" />}
              {copied ? 'Copié' : 'Copier'}
            </button>
            <button
              onClick={handleDownload}
              className="flex items-center gap-1 rounded-lg bg-[#0071E3] px-3 py-1 text-white hover:bg-[#0077ED] cursor-pointer whitespace-nowrap shadow-xs"
            >
              <Download className="h-3.5 w-3.5 shrink-0" /> Télécharger .sql
            </button>
          </div>
        </div>
        <pre
          className={`flex-1 overflow-auto p-5 font-mono text-xs leading-relaxed select-all ${
            isDark ? 'text-[#E5E5EA] bg-[#1C1C1E]' : 'text-[#1D1D1F] bg-[#FAFAFC]'
          }`}
        >
          {sql}
        </pre>
      </div>
    </div>
  );
}
