import { X, Keyboard } from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';

interface ShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const GROUPS: { title: string; items: { keys: string[]; label: string }[] }[] = [
  {
    title: 'Édition & Manipulation',
    items: [
      { keys: ['Suppr'], label: "Supprimer l'élément sélectionné" },
      { keys: ['Échap'], label: 'Désélectionner ou fermer une fenêtre' },
      { keys: ['Ctrl', 'D'], label: "Dupliquer l'élément sélectionné" },
      { keys: ['↑', '↓', '←', '→'], label: 'Déplacer sur le canevas (10 px)' },
      { keys: ['Shift', 'Flèches'], label: 'Déplacement précis (1 px)' },
      { keys: ['Ctrl', 'Z'], label: 'Annuler' },
      { keys: ['Ctrl', 'Y'], label: 'Rétablir (ou Ctrl + Shift + Z)' },
      { keys: ['Shift', 'L'], label: 'Auto-layout du diagramme actif' },
    ],
  },
  {
    title: 'Création rapide',
    items: [
      { keys: ['Shift', 'E'], label: 'Ajouter une Entité (MCD) ou un Événement (MCT)' },
      { keys: ['Shift', 'A'], label: 'Ajouter une Association (MCD) ou un Acteur (MCC)' },
      { keys: ['Shift', 'N'], label: 'Ajouter un Commentaire / Note (MCD)' },
      { keys: ['Shift', 'C'], label: 'Ajouter une Contrainte (MCD)' },
    ],
  },
  {
    title: 'Navigation & Projet',
    items: [
      { keys: ['1', '…', '7'], label: 'Changer de vue (MCD, MLD, SQL, Dict, MCC, MCT, MOT)' },
      { keys: ['Ctrl', 'G'], label: 'Générer / Synchroniser le MLD' },
      { keys: ['Ctrl', 'S'], label: 'Télécharger la sauvegarde (.merise.json)' },
      { keys: ['?'], label: 'Afficher / masquer cette aide' },
    ],
  },
];

export function ShortcutsModal({ open, onClose }: ShortcutsModalProps) {
  const theme = useProjectStore((s) => s.theme);
  if (!open) return null;

  const isDark = theme === 'dark';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-[2px] p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-modal-title"
        className={`w-full max-w-lg rounded-xl border shadow-2xl overflow-hidden ${
          isDark
            ? 'bg-[#18181B] border-[#27272A] text-[#F1F5F9]'
            : 'bg-white border-[#E2E8F0] text-[#0F172A]'
        }`}
      >
        <div
          className={`flex items-center justify-between px-5 py-3.5 border-b ${
            isDark ? 'border-[#27272A]' : 'border-[#F1F5F9]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                isDark ? 'bg-[#2563EB]/20 text-[#60A5FA]' : 'bg-[#EFF6FF] text-[#2563EB]'
              }`}
            >
              <Keyboard className="h-4 w-4" />
            </div>
            <div>
              <h2 id="shortcuts-modal-title" className="text-[15px] font-semibold leading-tight">
                Raccourcis clavier
              </h2>
              <p className={`text-xs ${isDark ? 'text-[#94A3B8]' : 'text-[#64748B]'}`}>
                Désactivés automatiquement lors de la saisie dans un champ texte
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            title="Fermer"
            aria-label="Fermer les raccourcis clavier"
            className={`p-1.5 rounded-lg cursor-pointer transition ${
              isDark ? 'text-[#94A3B8] hover:bg-white/10' : 'text-[#64748B] hover:bg-[#F1F5F9]'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
          {GROUPS.map((group) => (
            <div key={group.title} className="space-y-2">
              <div className={`text-xs font-semibold uppercase tracking-wider ${isDark ? 'text-[#94A3B8]' : 'text-[#64748B]'}`}>
                {group.title}
              </div>
              <div className="space-y-1.5">
                {group.items.map((item) => (
                  <div
                    key={item.label}
                    className={`flex items-center justify-between gap-3 rounded-lg px-2.5 py-1.5 text-[13px] ${
                      isDark ? 'bg-[#0F1117]' : 'bg-[#F8FAFC]'
                    }`}
                  >
                    <span className={isDark ? 'text-[#E2E8F0]' : 'text-[#334155]'}>{item.label}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k, idx) => (
                        <kbd
                          key={idx}
                          className={`rounded border px-1.5 py-0.5 font-mono text-[11px] font-semibold ${
                            isDark
                              ? 'border-[#3F3F46] bg-[#18181B] text-[#E2E8F0]'
                              : 'border-[#CBD5E1] bg-white text-[#0F172A] shadow-[0_1px_0_#CBD5E1]'
                          }`}
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
