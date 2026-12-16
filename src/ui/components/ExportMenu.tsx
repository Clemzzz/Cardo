import { useState, useRef, useEffect } from 'react';
import { FileCode, FileJson, FileText, Image, ChevronDown, Package } from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { serializeProject } from '../../core/persistence';
import { generateSqlDdl } from '../../core/mldToSql';
import { exportProjectHtml, exportProjectMarkdown } from '../../core/reportExporter';
import {
  exportWinDesignBundleZip,
  exportWinDesignMcd,
  exportWinDesignMlr,
  exportWinDesignWorkspace,
} from '../../core/winDesignCodec';
import { downloadBinaryFile, downloadTextFile, exportCanvasElement } from '../utils/canvasExport';

export function ExportMenu() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const projectName = useProjectStore((s) => s.project.metadata.name);
  const sqlDialect = useProjectStore((s) => s.project.mpd.dialect);
  const activeView = useProjectStore((s) => s.activeView);
  const theme = useProjectStore((s) => s.theme);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', onClick);
    return () => window.removeEventListener('mousedown', onClick);
  }, []);

  const slug =
    projectName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'projet-merise';

  const bg = theme === 'dark' ? '#0F1117' : '#F8FAFC';
  const canExportCanvas = ['mcd', 'mld', 'mcc', 'mct'].includes(activeView);

  const handleCanvasExport = async (format: 'png' | 'svg') => {
    setOpen(false);
    const el = document.querySelector<HTMLElement>('.react-flow__viewport')?.parentElement ?? null;
    const ok = await exportCanvasElement(el, format, `${slug}-${activeView}`, bg);
    if (!ok) {
      window.alert("Impossible d'exporter le diagramme en image.");
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3.5 py-1.5 text-[13px] font-medium text-white hover:bg-[#1D4ED8] transition shadow-xs cursor-pointer"
      >
        <span>Exporter</span>
        <ChevronDown className="h-3.5 w-3.5 opacity-85" />
      </button>

      {open && (
        <div
          className={`absolute right-0 mt-1.5 w-60 rounded-xl border shadow-lg z-50 py-1.5 text-[13px] ${
            theme === 'dark'
              ? 'bg-[#18181B] border-[#27272A] text-[#F1F5F9]'
              : 'bg-white border-[#E2E8F0] text-[#0F172A]'
          }`}
        >
          <button
            onClick={() => {
              const { project } = useProjectStore.getState();
              downloadTextFile(`${slug}.merise.json`, serializeProject(project), 'application/json');
              setOpen(false);
            }}
            className="flex w-full items-center gap-2 px-3 py-2 hover:bg-blue-600/15 cursor-pointer text-left"
          >
            <FileJson className="h-3.5 w-3.5 text-amber-400" />
            Projet complet (.merise.json)
          </button>
          <button
            onClick={() => {
              const { project } = useProjectStore.getState();
              const sql = generateSqlDdl(project.mld, project.mpd, project.mcd.constraints);
              downloadTextFile(`${slug}-${project.mpd.dialect}.sql`, sql, 'text/sql');
              setOpen(false);
            }}
            className="flex w-full items-center gap-2 px-3 py-2 hover:bg-blue-600/15 cursor-pointer text-left"
          >
            <FileCode className="h-3.5 w-3.5 text-emerald-400" />
            Script SQL ({sqlDialect.toUpperCase()})
          </button>
          <button
            onClick={() => {
              const { project } = useProjectStore.getState();
              downloadTextFile(`${slug}-dossier.md`, exportProjectMarkdown(project), 'text/markdown');
              setOpen(false);
            }}
            className="flex w-full items-center gap-2 px-3 py-2 hover:bg-blue-600/15 cursor-pointer text-left"
          >
            <FileText className="h-3.5 w-3.5 text-sky-400" />
            Dossier Merise (.md)
          </button>
          <button
            onClick={() => {
              const { project } = useProjectStore.getState();
              downloadTextFile(`${slug}-dossier.html`, exportProjectHtml(project), 'text/html');
              setOpen(false);
            }}
            className="flex w-full items-center gap-2 px-3 py-2 hover:bg-blue-600/15 cursor-pointer text-left"
          >
            <FileText className="h-3.5 w-3.5 text-indigo-400" />
            Rapport imprimable (.html)
          </button>

          <div className={`my-1 border-t ${theme === 'dark' ? 'border-white/10' : 'border-black/[0.07]'}`} />
          <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#86868B]">
            Win'Design (IUT)
          </div>
          <button
            onClick={() => {
              const { project } = useProjectStore.getState();
              const ws = exportWinDesignWorkspace(project.metadata.name, [
                { filename: `${slug}.mcd`, label: `${slug}_MCD` },
                { filename: `${slug}.mlr`, label: `${slug}_MLR` },
              ]);
              downloadTextFile(`${slug}.ws`, ws, 'text/plain;charset=iso-8859-1');
              setOpen(false);
            }}
            className="flex w-full items-center gap-2 px-3 py-2 hover:bg-blue-600/15 cursor-pointer text-left"
          >
            <FileText className="h-3.5 w-3.5 text-[#0071E3]" />
            Workspace Win'Design (.ws)
          </button>
          <button
            onClick={() => {
              const { project } = useProjectStore.getState();
              downloadBinaryFile(`${slug}.mcd`, exportWinDesignMcd(project));
              setOpen(false);
            }}
            className="flex w-full items-center gap-2 px-3 py-2 hover:bg-blue-600/15 cursor-pointer text-left"
          >
            <Package className="h-3.5 w-3.5 text-amber-500" />
            MCD Win'Design (.mcd) <span className="ml-auto text-[9px] opacity-60">exp.</span>
          </button>
          <button
            onClick={() => {
              const { project } = useProjectStore.getState();
              downloadBinaryFile(`${slug}.mlr`, exportWinDesignMlr(project));
              setOpen(false);
            }}
            className="flex w-full items-center gap-2 px-3 py-2 hover:bg-blue-600/15 cursor-pointer text-left"
          >
            <Package className="h-3.5 w-3.5 text-emerald-500" />
            MLR Win'Design (.mlr) <span className="ml-auto text-[9px] opacity-60">exp.</span>
          </button>
          <button
            onClick={() => {
              const { project } = useProjectStore.getState();
              downloadBinaryFile(`${slug}-windesign.zip`, exportWinDesignBundleZip(project), 'application/zip');
              setOpen(false);
            }}
            className="flex w-full items-center gap-2 px-3 py-2 hover:bg-blue-600/15 cursor-pointer text-left"
          >
            <Package className="h-3.5 w-3.5 text-indigo-500" />
            Pack complet (.ws + .mcd + .mlr)
          </button>

          {canExportCanvas && (
            <>
              <div className={`my-1 border-t ${theme === 'dark' ? 'border-slate-800' : 'border-slate-200'}`} />
              <button
                onClick={() => handleCanvasExport('png')}
                className="flex w-full items-center gap-2 px-3 py-2 hover:bg-blue-600/15 cursor-pointer text-left"
              >
                <Image className="h-3.5 w-3.5 text-pink-400" />
                Diagramme actif (.png)
              </button>
              <button
                onClick={() => handleCanvasExport('svg')}
                className="flex w-full items-center gap-2 px-3 py-2 hover:bg-blue-600/15 cursor-pointer text-left"
              >
                <Image className="h-3.5 w-3.5 text-violet-400" />
                Diagramme actif (.svg)
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
