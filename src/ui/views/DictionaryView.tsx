import { useState, useMemo } from 'react';
import { Plus, Search, Trash2, Copy } from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { LOGICAL_TYPES, type LogicalType } from '../../core/types';

export function DictionaryView() {
  const {
    project,
    theme,
    addDictionaryEntry,
    updateDictionaryEntry,
    deleteDictionaryEntry,
    duplicateDictionaryEntry,
  } = useProjectStore();
  const [query, setQuery] = useState('');
  const isDark = theme === 'dark';

  const usageMap = useMemo(() => {
    const counts = new Map<string, string[]>();
    for (const e of project.mcd.entities) {
      for (const a of e.attributes) {
        const list = counts.get(a.dictionaryId) ?? [];
        list.push(e.name);
        counts.set(a.dictionaryId, list);
      }
    }
    for (const a of project.mcd.associations) {
      for (const attr of a.attributes) {
        const list = counts.get(attr.dictionaryId) ?? [];
        list.push(a.name);
        counts.set(attr.dictionaryId, list);
      }
    }
    return counts;
  }, [project.mcd]);

  const filtered = project.dictionary.filter((d) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      d.code.toLowerCase().includes(q) ||
      d.label.toLowerCase().includes(q) ||
      (d.domain ?? '').toLowerCase().includes(q)
    );
  });

  const cellInput = `w-full bg-transparent px-1.5 py-1 text-xs rounded-md focus:outline-none focus:ring-2 focus:ring-[#0071E3]/30 ${
    isDark ? 'text-[#F5F5F7] hover:bg-white/5' : 'text-[#1D1D1F] hover:bg-black/[0.03]'
  }`;

  return (
    <div className="flex h-full flex-col overflow-hidden p-6 gap-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Dictionnaire des données</h2>
          <p className="text-xs text-[#86868B]">
            Référentiel centralisé des propriétés partagées entre le MCD, le MLD et le MPD.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-2 text-[#86868B]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher..."
              className={`rounded-lg border pl-8 pr-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#0071E3]/30 ${
                isDark ? 'bg-[#2C2C2E] border-white/10' : 'bg-white border-black/[0.1]'
              }`}
            />
          </div>
          <button
            onClick={() => addDictionaryEntry()}
            className="flex items-center gap-1.5 rounded-lg bg-[#0071E3] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0077ED] shadow-xs cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Nouvel attribut
          </button>
        </div>
      </div>

      <div
        className={`flex-1 overflow-auto rounded-xl border shadow-[0_1px_4px_rgba(0,0,0,0.04)] ${
          isDark ? 'border-white/10 bg-[#242426]' : 'border-black/[0.08] bg-white'
        }`}
      >
        <table className="w-full border-collapse text-left text-xs">
          <thead
            className={`sticky top-0 z-10 border-b ${
              isDark ? 'bg-[#2C2C2E] border-white/10 text-[#AEAEB2]' : 'bg-[#FBFBFD] border-black/[0.07] text-[#6E6E73]'
            }`}
          >
            <tr>
              <th className="px-3 py-2 font-medium">Code</th>
              <th className="px-3 py-2 font-medium">Libellé métier</th>
              <th className="px-3 py-2 font-medium">Type logique</th>
              <th className="px-3 py-2 font-medium w-20">Taille</th>
              <th className="px-3 py-2 font-medium w-20">Précision</th>
              <th className="px-3 py-2 font-medium w-20 text-center">Nullable</th>
              <th className="px-3 py-2 font-medium">Domaine</th>
              <th className="px-3 py-2 font-medium">Utilisé dans</th>
              <th className="px-3 py-2 font-medium w-16"></th>
            </tr>
          </thead>
          <tbody className={`divide-y ${isDark ? 'divide-slate-800/70' : 'divide-slate-100'}`}>
            {filtered.map((entry) => {
              const usedBy = usageMap.get(entry.id) ?? [];
              return (
                <tr key={entry.id} className={isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'}>
                  <td className="px-2 py-1 font-mono">
                    <input
                      className={cellInput}
                      value={entry.code}
                      onChange={(e) => updateDictionaryEntry(entry.id, { code: e.target.value })}
                    />
                  </td>
                  <td className="px-2 py-1">
                    <input
                      className={cellInput}
                      value={entry.label}
                      onChange={(e) => updateDictionaryEntry(entry.id, { label: e.target.value })}
                    />
                  </td>
                  <td className="px-2 py-1">
                    <select
                      className={cellInput}
                      value={entry.logicalType}
                      onChange={(e) =>
                        updateDictionaryEntry(entry.id, { logicalType: e.target.value as LogicalType })
                      }
                    >
                      {LOGICAL_TYPES.map((t) => (
                        <option key={t} value={t} className={isDark ? 'bg-[#242426] text-[#F5F5F7]' : 'bg-white text-[#1D1D1F]'}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2 py-1">
                    <input
                      type="number"
                      className={cellInput}
                      value={entry.length ?? ''}
                      onChange={(e) =>
                        updateDictionaryEntry(entry.id, {
                          length: e.target.value ? Number(e.target.value) : undefined,
                        })
                      }
                    />
                  </td>
                  <td className="px-2 py-1">
                    <input
                      type="number"
                      className={cellInput}
                      value={entry.precision ?? ''}
                      onChange={(e) =>
                        updateDictionaryEntry(entry.id, {
                          precision: e.target.value ? Number(e.target.value) : undefined,
                        })
                      }
                    />
                  </td>
                  <td className="px-2 py-1 text-center">
                    <input
                      type="checkbox"
                      checked={entry.nullable}
                      onChange={(e) => updateDictionaryEntry(entry.id, { nullable: e.target.checked })}
                      className="cursor-pointer"
                    />
                  </td>
                  <td className="px-2 py-1">
                    <input
                      className={cellInput}
                      value={entry.domain ?? ''}
                      onChange={(e) => updateDictionaryEntry(entry.id, { domain: e.target.value })}
                    />
                  </td>
                  <td className="px-3 py-1">
                    {usedBy.length > 0 ? (
                      <span className="inline-flex flex-wrap gap-1">
                        {usedBy.map((n, i) => (
                          <span key={i} className="rounded bg-blue-500/15 px-1.5 py-0.5 text-[10px] text-blue-400">
                            {n}
                          </span>
                        ))}
                      </span>
                    ) : (
                      <span className="text-[10px] text-amber-400/80">Non utilisé</span>
                    )}
                  </td>
                  <td className="px-2 py-1">
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => duplicateDictionaryEntry(entry.id)}
                        title="Dupliquer"
                        className="p-1 opacity-60 hover:opacity-100 cursor-pointer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => deleteDictionaryEntry(entry.id)}
                        title="Supprimer"
                        className="p-1 text-rose-400 opacity-70 hover:opacity-100 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
