import { useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  KeyRound,
  LayoutDashboard,
  Link2,
  MessageSquare,
  MousePointer2,
  PanelTop,
  Plus,
  RefreshCw,
  ShieldAlert,
  Triangle,
} from 'lucide-react';

interface EditorPreviewProps {
  isDark: boolean;
}

type PreviewTab = 'mcd' | 'mld' | 'sql' | 'dictionary' | 'mcc' | 'mct' | 'mot';
type PreviewEntityId = 'client' | 'commande' | 'produit';

const PREVIEW_TABS: { id: PreviewTab; label: string }[] = [
  { id: 'mcd', label: 'MCD' },
  { id: 'mld', label: 'MLD' },
  { id: 'sql', label: 'SQL' },
  { id: 'dictionary', label: 'Dictionnaire' },
  { id: 'mcc', label: 'MCC' },
  { id: 'mct', label: 'MCT' },
  { id: 'mot', label: 'MOT' },
];

const ENTITIES: Record<
  PreviewEntityId,
  {
    name: string;
    code: string;
    attributes: { code: string; type: string; pk?: boolean }[];
  }
> = {
  client: {
    name: 'Client',
    code: 'client',
    attributes: [
      { code: 'id_client', type: 'INT', pk: true },
      { code: 'nom_client', type: 'VARCHAR' },
      { code: 'email_client', type: 'VARCHAR' },
    ],
  },
  commande: {
    name: 'Commande',
    code: 'commande',
    attributes: [
      { code: 'id_commande', type: 'INT', pk: true },
      { code: 'date_commande', type: 'DATETIME' },
      { code: 'statut_commande', type: 'VARCHAR' },
    ],
  },
  produit: {
    name: 'Produit',
    code: 'produit',
    attributes: [
      { code: 'id_produit', type: 'INT', pk: true },
      { code: 'libelle_produit', type: 'VARCHAR' },
      { code: 'prix_unitaire', type: 'DECIMAL' },
    ],
  },
};

function SelectionCorners() {
  const corner =
    'pointer-events-none absolute h-1.5 w-1.5 bg-white border-[1.5px] border-[#2563EB] rounded-[1px] z-10';
  return (
    <>
      <span className={`${corner} -top-[4px] -left-[4px]`} />
      <span className={`${corner} -top-[4px] -right-[4px]`} />
      <span className={`${corner} -bottom-[4px] -left-[4px]`} />
      <span className={`${corner} -bottom-[4px] -right-[4px]`} />
    </>
  );
}

function PreviewEntityCard({
  entityId,
  selected,
  isDark,
  onSelect,
  className = '',
  style,
}: {
  entityId: PreviewEntityId;
  selected: boolean;
  isDark: boolean;
  onSelect: (id: PreviewEntityId) => void;
  className?: string;
  style?: React.CSSProperties;
}) {
  const entity = ENTITIES[entityId];

  return (
    <button
      type="button"
      onClick={() => onSelect(entityId)}
      style={style}
      className={`group text-left rounded-lg transition focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 cursor-pointer ${className}`}
      aria-pressed={selected}
      aria-label={`Sélectionner l'entité ${entity.name}`}
    >
      <div className="relative">
        {selected && <SelectionCorners />}
        <div
          className={`rounded-lg overflow-hidden ${
            selected
              ? isDark
                ? 'border-2 border-[#3B82F6] bg-[#18181B] text-[#F1F5F9] shadow-sm'
                : 'border-2 border-[#2563EB] bg-white text-[#0F172A] shadow-xs'
              : isDark
                ? 'border border-[#3F3F46] bg-[#18181B] text-[#F1F5F9] hover:border-[#52525B]'
                : 'border border-[#94A3B8] bg-white text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.05)] hover:border-[#64748B]'
          }`}
        >
          <div
            className={`px-3 py-1.5 text-[12px] font-semibold text-center tracking-tight border-b ${
              isDark
                ? 'bg-[#27272A] border-[#3F3F46] text-[#F8FAFC]'
                : 'bg-[#EFF3F8] border-[#CBD5E1] text-[#0F172A]'
            }`}
          >
            {entity.name}
          </div>
          <div className={`px-3 py-2 space-y-0.5 ${isDark ? 'bg-[#18181B]' : 'bg-white'}`}>
            {entity.attributes.map((attr) => (
              <div
                key={attr.code}
                className={`text-[11px] leading-snug truncate ${
                  attr.pk
                    ? isDark
                      ? 'underline font-semibold text-[#F8FAFC]'
                      : 'underline font-semibold text-[#0F172A]'
                    : isDark
                      ? 'text-[#CBD5E1]'
                      : 'text-[#334155]'
                }`}
              >
                {attr.code}
              </div>
            ))}
          </div>
        </div>
      </div>
    </button>
  );
}

export function EditorPreview({ isDark }: EditorPreviewProps) {
  const [activeTab, setActiveTab] = useState<PreviewTab>('mcd');
  const [selectedEntity, setSelectedEntity] = useState<PreviewEntityId>('client');

  const currentEntity = ENTITIES[selectedEntity];

  const surfaceCls = isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-white border-[#E2E8F0]';
  const subtleBorderCls = isDark ? 'border-[#27272A]' : 'border-[#F1F5F9]';
  const mutedTextCls = isDark ? 'text-[#94A3B8]' : 'text-[#64748B]';
  const cardBgPill = isDark ? 'bg-[#0F1117] text-[#E2E8F0]' : 'bg-[#F8FAFC] text-[#334155]';

  return (
    <div
      className={`rounded-xl border overflow-hidden ${surfaceCls} ${
        isDark
          ? 'shadow-[0_14px_40px_-20px_rgba(0,0,0,0.65)]'
          : 'shadow-[0_14px_40px_-20px_rgba(15,23,42,0.14)]'
      }`}
      aria-label="Aperçu interactif de l'éditeur Cardo"
    >
      {/* Top Bar */}
      <div
        className={`flex items-center justify-between gap-2 border-b px-3 sm:px-4 h-12 ${
          isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-white border-[#E2E8F0]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <img src="/logo.png" alt="" aria-hidden="true" className="h-5 w-5 object-contain shrink-0" />
          <span
            className={`text-[13px] font-semibold tracking-tight truncate ${
              isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'
            }`}
          >
            Gestion de Commandes
          </span>
        </div>

        {/* Segmented tabs */}
        <div
          role="tablist"
          aria-label="Modèles Merise dans l'aperçu"
          className={`hidden sm:inline-flex items-center gap-0.5 rounded-lg p-0.5 overflow-x-auto max-w-full ${
            isDark ? 'bg-[#27272A]' : 'bg-[#F1F5F9]'
          }`}
        >
          {PREVIEW_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-md px-2.5 py-1 text-[11.5px] transition cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 ${
                  active
                    ? isDark
                      ? 'bg-[#18181B] text-[#60A5FA] font-semibold shadow-xs'
                      : 'bg-white text-[#2563EB] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : isDark
                      ? 'text-[#A1A1AA] hover:text-white font-medium'
                      : 'text-[#475569] hover:text-[#0F172A] font-medium'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Right actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`hidden md:inline-flex items-center rounded-lg border px-2.5 py-1 text-[11.5px] font-medium select-none ${
              isDark
                ? 'border-[#3F3F46] bg-[#18181B] text-[#E2E8F0]'
                : 'border-[#CBD5E1] bg-white text-[#1E293B]'
            }`}
          >
            Partager
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-2.5 py-1 text-[11.5px] font-medium text-white select-none">
            <span>Exporter</span>
            <ChevronDown className="h-3 w-3 opacity-85" aria-hidden="true" />
          </span>
        </div>
      </div>

      {/* Mobile compact tab strip */}
      <div
        role="tablist"
        aria-label="Modèles Merise"
        className={`flex sm:hidden flex-wrap items-center justify-center gap-1 border-b px-3 py-2 ${
          isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-white border-[#E2E8F0]'
        }`}
      >
        {PREVIEW_TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-md px-2 py-0.5 text-[11px] shrink-0 transition cursor-pointer ${
                active
                  ? isDark
                    ? 'bg-[#2563EB]/20 text-[#60A5FA] font-semibold'
                    : 'bg-[#EFF6FF] text-[#2563EB] font-semibold'
                  : isDark
                    ? 'text-[#A1A1AA]'
                    : 'text-[#475569]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Workspace Body */}
      <div className="flex min-h-[380px] sm:min-h-[410px]">
        {/* Left Sidebar: Outils & Objets */}
        <div
          className={`hidden md:flex w-44 shrink-0 flex-col border-r text-left select-none ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-white border-[#E2E8F0]'
          }`}
        >
          <div className={`px-2.5 pt-3 pb-2.5 border-b ${subtleBorderCls}`}>
            <div className={`text-[11.5px] font-semibold px-2 mb-1.5 ${isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'}`}>
              Outils
            </div>
            <div className="space-y-0.5 text-[11.5px]">
              {[
                { label: 'Sélection', icon: MousePointer2, active: true },
                { label: 'Entité', icon: PanelTop, active: false },
                { label: 'Association', icon: Link2, active: false },
                { label: 'Héritage', icon: Triangle, active: false },
                { label: 'Contrainte', icon: ShieldAlert, active: false },
                { label: 'Commentaire', icon: MessageSquare, active: false },
              ].map((tool) => {
                const Icon = tool.icon;
                return (
                  <div
                    key={tool.label}
                    className={`flex items-center gap-2 rounded-md px-2 py-1.5 ${
                      tool.active
                        ? isDark
                          ? 'bg-[#2563EB]/20 text-[#60A5FA] font-medium'
                          : 'bg-[#EFF6FF] text-[#2563EB] font-medium'
                        : isDark
                          ? 'text-[#CBD5E1]'
                          : 'text-[#334155]'
                    }`}
                  >
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        tool.active ? (isDark ? 'text-[#60A5FA]' : 'text-[#2563EB]') : mutedTextCls
                      }`}
                      aria-hidden="true"
                    />
                    <span>{tool.label}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="px-2.5 py-3 flex-1">
            <div className={`text-[11.5px] font-semibold px-2 mb-1.5 ${isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'}`}>
              Objets du modèle
            </div>
            <div className="space-y-0.5 text-[11.5px]">
              {(['client', 'commande', 'produit'] as PreviewEntityId[]).map((id) => {
                const active = activeTab === 'mcd' && selectedEntity === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setActiveTab('mcd');
                      setSelectedEntity(id);
                    }}
                    className={`flex w-full items-center gap-2 rounded-md px-2 py-1 text-left transition cursor-pointer ${
                      active
                        ? isDark
                          ? 'bg-[#2563EB]/20 text-[#60A5FA] font-medium'
                          : 'bg-[#EFF6FF] text-[#2563EB] font-medium'
                        : isDark
                          ? 'text-[#CBD5E1] hover:bg-white/5'
                          : 'text-[#334155] hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <PanelTop
                      className={`h-3.5 w-3.5 shrink-0 ${
                        active ? (isDark ? 'text-[#60A5FA]' : 'text-[#2563EB]') : mutedTextCls
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{ENTITIES[id].name}</span>
                  </button>
                );
              })}
              {['Passer', 'Contenir'].map((assoc) => (
                <div
                  key={assoc}
                  className={`flex items-center gap-2 rounded-md px-2 py-1 ${
                    isDark ? 'text-[#94A3B8]' : 'text-[#475569]'
                  }`}
                >
                  <Link2 className={`h-3.5 w-3.5 shrink-0 ${mutedTextCls}`} aria-hidden="true" />
                  <span className="truncate">{assoc}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Center Dotted Canvas */}
        <div className="relative flex-1 min-w-0 cardo-dot-grid flex flex-col justify-center overflow-hidden p-3 sm:p-4">
          {activeTab === 'mcd' && (
            <>
              {/* Floating canvas actions */}
              <div className="absolute top-3 right-3 z-10 hidden sm:flex items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium select-none ${
                    isDark
                      ? 'bg-[#18181B] border-[#3F3F46] text-[#F1F5F9]'
                      : 'bg-white border-[#CBD5E1] text-[#334155]'
                  }`}
                >
                  <LayoutDashboard className="h-3 w-3 text-[#2563EB]" aria-hidden="true" />
                  Auto-layout
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('mld')}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#2563EB] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#1D4ED8] transition cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  Générer le MLD
                </button>
              </div>

              {/* Desktop / Tablet MCD Diagram (exact straight connectors + cardinalities) */}
              <div className="hidden sm:flex items-center justify-center w-full pt-5">
                <div className="relative w-full max-w-[640px] aspect-[640/330]">
                  <svg
                    viewBox="0 0 640 330"
                    className="pointer-events-none absolute inset-0 h-full w-full"
                    aria-hidden="true"
                  >
                    {/* Client (right 168, 92) -> Passer (left 252, 92) */}
                    <line
                      x1="168"
                      y1="92"
                      x2="252"
                      y2="92"
                      stroke={isDark ? '#64748B' : '#94A3B8'}
                      strokeWidth="1.5"
                    />
                    {/* Passer (right 348, 92) -> Commande (left 436, 92) */}
                    <line
                      x1="348"
                      y1="92"
                      x2="436"
                      y2="92"
                      stroke={isDark ? '#64748B' : '#94A3B8'}
                      strokeWidth="1.5"
                    />
                    {/* Commande (bottom 524, 146) -> Contenir (top 524, 214) */}
                    <line
                      x1="524"
                      y1="146"
                      x2="524"
                      y2="214"
                      stroke={isDark ? '#64748B' : '#94A3B8'}
                      strokeWidth="1.5"
                    />
                    {/* Contenir (left 436, 256) -> Produit (right 334, 256) */}
                    <line
                      x1="436"
                      y1="256"
                      x2="334"
                      y2="256"
                      stroke={isDark ? '#64748B' : '#94A3B8'}
                      strokeWidth="1.5"
                    />
                  </svg>

                  {/* Cardinality badges */}
                  <span
                    style={{ left: '32.8%', top: '27.9%' }}
                    className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded px-1.5 py-0.5 text-[11px] font-medium ${cardBgPill}`}
                  >
                    0,n
                  </span>
                  <span
                    style={{ left: '61.2%', top: '27.9%' }}
                    className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded px-1.5 py-0.5 text-[11px] font-medium ${cardBgPill}`}
                  >
                    1,1
                  </span>
                  <span
                    style={{ left: '81.9%', top: '54.5%' }}
                    className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded px-1.5 py-0.5 text-[11px] font-medium ${cardBgPill}`}
                  >
                    1,n
                  </span>
                  <span
                    style={{ left: '60.2%', top: '77.6%' }}
                    className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded px-1.5 py-0.5 text-[11px] font-medium ${cardBgPill}`}
                  >
                    0,n
                  </span>

                  {/* Client Entity */}
                  <PreviewEntityCard
                    entityId="client"
                    selected={selectedEntity === 'client'}
                    isDark={isDark}
                    onSelect={setSelectedEntity}
                    className="absolute w-[24.5%]"
                    style={{ left: '1.8%', top: '10%' }}
                  />

                  {/* Passer Association */}
                  <div
                    style={{ left: '39.4%', top: '21.8%', width: '15%' }}
                    className={`absolute rounded-full border px-3 py-1.5 text-center text-[12px] font-semibold tracking-tight ${
                      isDark
                        ? 'border-[#3F3F46] bg-[#18181B] text-[#F8FAFC]'
                        : 'border-[#94A3B8] bg-white text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.05)]'
                    }`}
                  >
                    Passer
                  </div>

                  {/* Commande Entity */}
                  <PreviewEntityCard
                    entityId="commande"
                    selected={selectedEntity === 'commande'}
                    isDark={isDark}
                    onSelect={setSelectedEntity}
                    className="absolute w-[27.5%]"
                    style={{ left: '68.1%', top: '10%' }}
                  />

                  {/* Produit Entity */}
                  <PreviewEntityCard
                    entityId="produit"
                    selected={selectedEntity === 'produit'}
                    isDark={isDark}
                    onSelect={setSelectedEntity}
                    className="absolute w-[26.5%]"
                    style={{ left: '25.8%', top: '60.5%' }}
                  />

                  {/* Contenir Association (with attributes) */}
                  <div
                    style={{ left: '68.1%', top: '64.5%', width: '27.5%' }}
                    className={`absolute rounded-[22px] overflow-hidden border text-center ${
                      isDark
                        ? 'border-[#3F3F46] bg-[#18181B] text-[#F1F5F9]'
                        : 'border-[#94A3B8] bg-white text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.05)]'
                    }`}
                  >
                    <div
                      className={`px-3 py-1.5 text-[12px] font-semibold tracking-tight border-b ${
                        isDark
                          ? 'bg-[#27272A] border-[#3F3F46] text-[#F8FAFC]'
                          : 'bg-[#EFF3F8] border-[#CBD5E1] text-[#0F172A]'
                      }`}
                    >
                      Contenir
                    </div>
                    <div
                      className={`px-3 py-1.5 space-y-0.5 text-[11px] ${
                        isDark ? 'text-[#CBD5E1]' : 'text-[#334155]'
                      }`}
                    >
                      <div className="truncate">quantite_commandee</div>
                      <div className="truncate">remise_ligne</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Mobile Stacked MCD Preview (zero overflow, high legibility) */}
              <div className="flex sm:hidden flex-col items-center gap-1.5 py-2">
                <PreviewEntityCard
                  entityId="client"
                  selected={selectedEntity === 'client'}
                  isDark={isDark}
                  onSelect={setSelectedEntity}
                  className="w-full max-w-[230px]"
                />
                <div className="flex flex-col items-center">
                  <div className={`h-3 w-px ${isDark ? 'bg-[#64748B]' : 'bg-[#94A3B8]'}`} />
                  <span className={`px-1.5 text-[11px] font-medium ${cardBgPill}`}>0,n</span>
                  <div className={`h-2 w-px ${isDark ? 'bg-[#64748B]' : 'bg-[#94A3B8]'}`} />
                </div>
                <div
                  className={`rounded-full border px-5 py-1.5 text-[12px] font-semibold ${
                    isDark
                      ? 'border-[#3F3F46] bg-[#18181B] text-[#F8FAFC]'
                      : 'border-[#94A3B8] bg-white text-[#0F172A]'
                  }`}
                >
                  Passer
                </div>
                <div className="flex flex-col items-center">
                  <div className={`h-2 w-px ${isDark ? 'bg-[#64748B]' : 'bg-[#94A3B8]'}`} />
                  <span className={`px-1.5 text-[11px] font-medium ${cardBgPill}`}>1,1</span>
                  <div className={`h-3 w-px ${isDark ? 'bg-[#64748B]' : 'bg-[#94A3B8]'}`} />
                </div>
                <PreviewEntityCard
                  entityId="commande"
                  selected={selectedEntity === 'commande'}
                  isDark={isDark}
                  onSelect={setSelectedEntity}
                  className="w-full max-w-[230px]"
                />
                <div className="flex flex-col items-center">
                  <div className={`h-3 w-px ${isDark ? 'bg-[#64748B]' : 'bg-[#94A3B8]'}`} />
                  <span className={`px-1.5 text-[11px] font-medium ${cardBgPill}`}>1,n</span>
                  <div className={`h-2 w-px ${isDark ? 'bg-[#64748B]' : 'bg-[#94A3B8]'}`} />
                </div>
                <div
                  className={`w-full max-w-[200px] rounded-[22px] overflow-hidden border text-center ${
                    isDark
                      ? 'border-[#3F3F46] bg-[#18181B] text-[#F1F5F9]'
                      : 'border-[#94A3B8] bg-white text-[#0F172A]'
                  }`}
                >
                  <div
                    className={`px-3 py-1 text-[12px] font-semibold border-b ${
                      isDark ? 'bg-[#27272A] border-[#3F3F46]' : 'bg-[#EFF3F8] border-[#CBD5E1]'
                    }`}
                  >
                    Contenir
                  </div>
                  <div className={`px-3 py-1.5 text-[11px] ${isDark ? 'text-[#CBD5E1]' : 'text-[#334155]'}`}>
                    quantite_commandee, remise_ligne
                  </div>
                </div>
                <div className="flex flex-col items-center">
                  <div className={`h-2 w-px ${isDark ? 'bg-[#64748B]' : 'bg-[#94A3B8]'}`} />
                  <span className={`px-1.5 text-[11px] font-medium ${cardBgPill}`}>0,n</span>
                  <div className={`h-3 w-px ${isDark ? 'bg-[#64748B]' : 'bg-[#94A3B8]'}`} />
                </div>
                <PreviewEntityCard
                  entityId="produit"
                  selected={selectedEntity === 'produit'}
                  isDark={isDark}
                  onSelect={setSelectedEntity}
                  className="w-full max-w-[230px]"
                />
              </div>
            </>
          )}

          {activeTab === 'mld' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-[560px] mx-auto py-3">
              {[
                {
                  name: 'client',
                  cols: [
                    { name: 'id_client', type: 'INT', badge: 'PK' },
                    { name: 'nom_client', type: 'VARCHAR(120)' },
                    { name: 'email_client', type: 'VARCHAR(180)' },
                  ],
                },
                {
                  name: 'commande',
                  cols: [
                    { name: 'id_commande', type: 'INT', badge: 'PK' },
                    { name: 'date_commande', type: 'DATETIME' },
                    { name: 'id_client', type: 'INT', badge: 'FK' },
                  ],
                },
                {
                  name: 'contenir',
                  cols: [
                    { name: 'id_commande', type: 'INT', badge: 'PK/FK' },
                    { name: 'id_produit', type: 'INT', badge: 'PK/FK' },
                    { name: 'quantite_commandee', type: 'INT' },
                  ],
                },
                {
                  name: 'produit',
                  cols: [
                    { name: 'id_produit', type: 'INT', badge: 'PK' },
                    { name: 'libelle_produit', type: 'VARCHAR(160)' },
                    { name: 'prix_unitaire', type: 'DECIMAL(10,2)' },
                  ],
                },
              ].map((table) => (
                <div
                  key={table.name}
                  className={`rounded-lg border overflow-hidden text-left ${
                    isDark
                      ? 'border-[#3F3F46] bg-[#18181B] text-[#F1F5F9]'
                      : 'border-[#94A3B8] bg-white text-[#0F172A]'
                  }`}
                >
                  <div
                    className={`px-3 py-1.5 text-[12px] font-semibold font-mono border-b ${
                      isDark ? 'bg-[#27272A] border-[#3F3F46]' : 'bg-[#EFF3F8] border-[#CBD5E1]'
                    }`}
                  >
                    {table.name}
                  </div>
                  <div className="p-2.5 space-y-1 text-[11px]">
                    {table.cols.map((col) => (
                      <div key={col.name} className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 min-w-0 truncate">
                          {col.badge && (
                            <span
                              className={`rounded px-1 py-0.5 text-[9px] font-semibold shrink-0 ${
                                col.badge.includes('PK')
                                  ? isDark
                                    ? 'bg-[#2563EB]/25 text-[#60A5FA]'
                                    : 'bg-[#EFF6FF] text-[#2563EB]'
                                  : isDark
                                    ? 'bg-[#27272A] text-[#CBD5E1]'
                                    : 'bg-[#F1F5F9] text-[#475569]'
                              }`}
                            >
                              {col.badge}
                            </span>
                          )}
                          <span className="truncate font-mono">{col.name}</span>
                        </span>
                        <span className={`text-[10px] shrink-0 ${mutedTextCls}`}>{col.type}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'sql' && (
            <div
              className={`w-full max-w-[560px] mx-auto rounded-lg border text-left overflow-hidden ${
                isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-white border-[#CBD5E1]'
              }`}
            >
              <div
                className={`flex items-center justify-between px-3.5 py-2 border-b text-[11px] font-medium ${
                  isDark
                    ? 'bg-[#27272A]/60 border-[#27272A] text-[#CBD5E1]'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]'
                }`}
              >
                <span>Script DDL généré automatiquement</span>
                <span className="font-mono text-[10.5px] text-[#2563EB] dark:text-[#60A5FA]">PostgreSQL</span>
              </div>
              <pre
                className={`p-3.5 text-[11px] leading-relaxed font-mono overflow-x-auto ${
                  isDark ? 'text-[#E2E8F0]' : 'text-[#1E293B]'
                }`}
              >{`CREATE TABLE client (
  id_client INT PRIMARY KEY,
  nom_client VARCHAR(120) NOT NULL,
  email_client VARCHAR(180) NOT NULL
);

CREATE TABLE commande (
  id_commande INT PRIMARY KEY,
  date_commande TIMESTAMP NOT NULL,
  id_client INT NOT NULL REFERENCES client(id_client)
);

CREATE TABLE contenir (
  id_commande INT REFERENCES commande(id_commande),
  id_produit INT REFERENCES produit(id_produit),
  quantite_commandee INT NOT NULL,
  PRIMARY KEY (id_commande, id_produit)
);`}</pre>
            </div>
          )}

          {(activeTab === 'dictionary' ||
            activeTab === 'mcc' ||
            activeTab === 'mct' ||
            activeTab === 'mot') && (
            <div
              className={`w-full max-w-[520px] mx-auto rounded-lg border p-4 text-left ${
                isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-white border-[#CBD5E1]'
              }`}
            >
              {activeTab === 'dictionary' && (
                <div className="space-y-2">
                  <div className="text-[12px] font-semibold">Dictionnaire des données</div>
                  <div className="divide-y divide-[#E2E8F0] dark:divide-[#27272A] text-[11px]">
                    {[
                      ['id_client', 'Identifiant client', 'INT'],
                      ['nom_client', 'Nom du client', 'VARCHAR(120)'],
                      ['date_commande', 'Date de commande', 'DATETIME'],
                      ['prix_unitaire', 'Prix unitaire HT', 'DECIMAL(10,2)'],
                      ['quantite_commandee', 'Quantité commandée', 'INT'],
                    ].map(([code, label, type]) => (
                      <div key={code} className="flex items-center justify-between gap-2 py-1.5">
                        <span className="font-mono font-medium">{code}</span>
                        <span className={`hidden sm:inline truncate ${mutedTextCls}`}>{label}</span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                            isDark ? 'bg-[#27272A] text-[#CBD5E1]' : 'bg-[#F1F5F9] text-[#475569]'
                          }`}
                        >
                          {type}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {activeTab === 'mcc' && (
                <div className="space-y-2 text-[12px]">
                  <div className="font-semibold">Modèle Conceptuel de Communication (MCC)</div>
                  <p className={`text-[11.5px] ${mutedTextCls}`}>
                    Représente les acteurs internes et externes ainsi que leurs flux numérotés (F1 Bon de commande, F2 Confirmation, F3 Ordre de préparation…).
                  </p>
                </div>
              )}
              {activeTab === 'mct' && (
                <div className="space-y-2 text-[12px]">
                  <div className="font-semibold">Modèle Conceptuel des Traitements (MCT)</div>
                  <p className={`text-[11.5px] ${mutedTextCls}`}>
                    Modélise les événements déclencheurs, synchronisations logiques (ET/OU), opérations et règles d'émission.
                  </p>
                </div>
              )}
              {activeTab === 'mot' && (
                <div className="space-y-2 text-[12px]">
                  <div className="font-semibold">Modèle Organisationnel des Traitements (MOT)</div>
                  <p className={`text-[11.5px] ${mutedTextCls}`}>
                    Organise les tâches par périodes et postes de travail, avec le suivi des accès CRUD sur les entités du MCD.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Panel: Propriétés */}
        <div
          className={`hidden lg:flex w-56 shrink-0 flex-col border-l text-left select-none ${
            isDark ? 'bg-[#18181B] border-[#27272A]' : 'bg-white border-[#E2E8F0]'
          }`}
        >
          <div className={`px-3.5 py-3 border-b ${subtleBorderCls}`}>
            <div className={`text-[13px] font-semibold tracking-tight ${isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'}`}>
              Propriétés
            </div>
            <div className={`text-[11px] mt-0.5 truncate ${mutedTextCls}`}>
              Entité : {currentEntity.name}
            </div>
          </div>

          <div className="p-3.5 space-y-3.5 text-[11.5px] flex-1">
            <div>
              <div className={`font-semibold mb-1 ${isDark ? 'text-[#E2E8F0]' : 'text-[#0F172A]'}`}>Nom</div>
              <div
                className={`rounded-lg border px-2.5 py-1.5 text-[12px] ${
                  isDark
                    ? 'bg-[#0F1117] border-[#3F3F46] text-[#F1F5F9]'
                    : 'bg-white border-[#CBD5E1] text-[#0F172A]'
                }`}
              >
                {currentEntity.name}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className={`font-semibold ${isDark ? 'text-[#E2E8F0]' : 'text-[#0F172A]'}`}>Attributs</div>
              <div className="space-y-1.5">
                {currentEntity.attributes.map((attr) => (
                  <div key={attr.code} className="flex items-center gap-1.5">
                    <div
                      className={`flex flex-1 min-w-0 items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1 ${
                        isDark
                          ? 'bg-[#0F1117] border-[#3F3F46] text-[#F1F5F9]'
                          : 'bg-white border-[#CBD5E1] text-[#1E293B]'
                      }`}
                    >
                      <span className={`truncate text-[11px] ${attr.pk ? 'font-medium' : ''}`}>{attr.code}</span>
                      <span
                        className={`shrink-0 rounded px-1 py-0.5 text-[9px] font-semibold uppercase ${
                          isDark ? 'bg-[#27272A] text-[#CBD5E1]' : 'bg-[#F1F5F9] text-[#475569]'
                        }`}
                      >
                        {attr.type}
                      </span>
                    </div>
                    {attr.pk && (
                      <KeyRound
                        className={`h-3.5 w-3.5 shrink-0 ${isDark ? 'text-[#E2E8F0]' : 'text-[#475569]'}`}
                        aria-hidden="true"
                      />
                    )}
                  </div>
                ))}
              </div>
              <div className="pt-1">
                <div className="flex w-full items-center justify-center gap-1 rounded-lg bg-[#2563EB] py-1.5 text-[11.5px] font-medium text-white">
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ajouter un attribut</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Diagnostics Bar */}
      <div
        className={`flex items-center justify-between border-t px-3.5 py-1.5 text-[11px] ${
          isDark
            ? 'bg-[#18181B] border-[#27272A] text-[#E2E8F0]'
            : 'bg-white border-[#E2E8F0] text-[#334155]'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <span className={`font-semibold ${isDark ? 'text-[#F8FAFC]' : 'text-[#0F172A]'}`}>Cohérence Merise</span>
          <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Aucun problème détecté</span>
          </span>
        </div>
        <span className={`hidden sm:inline ${mutedTextCls}`}>
          Clique sur une entité ou un onglet pour explorer
        </span>
      </div>
    </div>
  );
}
