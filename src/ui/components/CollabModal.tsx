import { useState } from 'react';
import { X, Users, Copy, Check, LogOut, Link2, Settings2, Wifi, WifiOff, Loader2, Crown, UserX } from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { COLLAB_COLORS, getDefaultWsBaseUrl, useCollabStore } from '../../store/useCollabStore';

interface CollabModalProps {
  open: boolean;
  onClose: () => void;
}

const VIEW_LABELS: Record<string, string> = {
  mcd: 'MCD',
  mld: 'MLD',
  mpd: 'SQL',
  dictionary: 'Dictionnaire',
  mcc: 'MCC',
  mct: 'MCT',
  mot: 'MOT',
};

export function CollabModal({ open, onClose }: CollabModalProps) {
  const theme = useProjectStore((s) => s.theme);
  const {
    status,
    roomId,
    isHost,
    hostClientId,
    userName,
    userColor,
    serverUrl,
    peers,
    error,
    setUserName,
    setUserColor,
    setServerUrl,
    joinRoom,
    createAndJoinRoom,
    leaveRoom,
    kickPeer,
  } = useCollabStore();

  const [joinInput, setJoinInput] = useState('');
  const [copied, setCopied] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);

  if (!open) return null;

  const isDark = theme === 'dark';
  const shareUrl =
    typeof window !== 'undefined' && roomId
      ? `${window.location.origin}/editor?room=${encodeURIComponent(roomId)}`
      : '';

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handleJoin = () => {
    if (!joinInput.trim()) return;
    joinRoom(joinInput);
    setJoinInput('');
  };

  const inputCls = `w-full rounded-lg border px-3 py-2 text-[13px] transition focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] ${
    isDark
      ? 'bg-[#0F1117] border-[#3F3F46] text-[#F1F5F9]'
      : 'bg-white border-[#CBD5E1] text-[#0F172A]'
  }`;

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
        aria-labelledby="collab-modal-title"
        className={`w-full max-w-md rounded-xl border shadow-2xl overflow-hidden ${
          isDark
            ? 'bg-[#18181B] border-[#27272A] text-[#F1F5F9]'
            : 'bg-white border-[#E2E8F0] text-[#0F172A]'
        }`}
      >
        {/* Header */}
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
              <Users className="h-4 w-4" />
            </div>
            <div>
              <h2 id="collab-modal-title" className="text-[15px] font-semibold leading-tight">
                Collaboration temps réel
              </h2>
              <p className={`text-xs ${isDark ? 'text-[#94A3B8]' : 'text-[#64748B]'}`}>
                Éditez ce projet Merise à plusieurs (SAE / équipe)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            title="Fermer"
            aria-label="Fermer la fenêtre de collaboration"
            className={`p-1.5 rounded-lg cursor-pointer transition ${
              isDark ? 'text-[#94A3B8] hover:bg-white/10' : 'text-[#64748B] hover:bg-[#F1F5F9]'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* User identity */}
          <div className="space-y-2">
            <label className="block text-[13px] font-semibold">Ton prénom / pseudo</label>
            <div className="flex items-center gap-2.5">
              <input
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                placeholder="Ex. Clément"
                className={inputCls}
              />
              <div className="flex items-center gap-1 shrink-0">
                {COLLAB_COLORS.map((c) => (
                  <button
                    type="button"
                    key={c}
                    onClick={() => setUserColor(c)}
                    className={`h-6 w-6 rounded-full cursor-pointer transition ${
                      userColor === c ? 'ring-2 ring-offset-2 ring-[#2563EB]' : 'opacity-70 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: c }}
                    title={`Couleur du curseur (${c})`}
                    aria-label={`Couleur du curseur ${c}`}
                    aria-pressed={userColor === c}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Room controls */}
          {!roomId ? (
            <div className={`pt-3 border-t space-y-3 ${isDark ? 'border-[#27272A]' : 'border-[#F1F5F9]'}`}>
              <button
                onClick={createAndJoinRoom}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] py-2.5 text-[13px] font-medium text-white hover:bg-[#1D4ED8] transition shadow-xs cursor-pointer"
              >
                <Link2 className="h-4 w-4" />
                Créer une session de cowork
              </button>

              <div className="flex items-center gap-2">
                <div className={`h-px flex-1 ${isDark ? 'bg-[#27272A]' : 'bg-[#E2E8F0]'}`} />
                <span className="text-[11px] text-[#94A3B8]">ou rejoindre une salle</span>
                <div className={`h-px flex-1 ${isDark ? 'bg-[#27272A]' : 'bg-[#E2E8F0]'}`} />
              </div>

              <div className="flex gap-2">
                <input
                  value={joinInput}
                  onChange={(e) => setJoinInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleJoin();
                  }}
                  placeholder="Code (ex. sae-a7k2m9) ou lien..."
                  className={inputCls}
                />
                <button
                  onClick={handleJoin}
                  disabled={!joinInput.trim()}
                  className={`shrink-0 rounded-lg border px-3.5 py-2 text-[13px] font-medium transition cursor-pointer disabled:opacity-40 ${
                    isDark
                      ? 'border-[#3F3F46] bg-[#27272A] text-white hover:bg-[#3F3F46]'
                      : 'border-[#CBD5E1] bg-white text-[#0F172A] hover:bg-[#F8FAFC]'
                  }`}
                >
                  Rejoindre
                </button>
              </div>
            </div>
          ) : (
            <div className={`pt-3 border-t space-y-4 ${isDark ? 'border-[#27272A]' : 'border-[#F1F5F9]'}`}>
              {/* Status bar */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-medium">
                  {status === 'connected' && (
                    <>
                      <Wifi className="h-4 w-4 text-emerald-500" />
                      <span className="text-emerald-600 dark:text-emerald-400">Connecté à la salle {roomId}</span>
                    </>
                  )}
                  {(status === 'connecting' || status === 'reconnecting') && (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin text-amber-500" />
                      <span className="text-amber-600 dark:text-amber-400">
                        {status === 'connecting' ? 'Connexion...' : 'Reconnexion...'}
                      </span>
                    </>
                  )}
                  {status === 'disconnected' && (
                    <>
                      <WifiOff className="h-4 w-4 text-rose-500" />
                      <span className="text-rose-500">Déconnecté</span>
                    </>
                  )}
                </div>

                <button
                  onClick={leaveRoom}
                  className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-rose-500 hover:bg-rose-500/10 cursor-pointer transition"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Quitter
                </button>
              </div>

              {/* Shareable link */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#64748B]">Lien de partage</label>
                <div className="flex gap-2">
                  <input readOnly value={shareUrl} className={`${inputCls} font-mono text-xs`} />
                  <button
                    onClick={handleCopy}
                    className="flex shrink-0 items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-2 text-xs font-medium text-white hover:bg-[#1D4ED8] transition cursor-pointer"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copié' : 'Copier'}
                  </button>
                </div>
              </div>

              {/* Connected peers */}
              <div className="space-y-2">
                <div className="text-xs font-medium text-[#64748B]">
                  Participants connectés ({peers.length + 1})
                </div>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  <div
                    className={`flex items-center justify-between rounded-lg px-2.5 py-1.5 text-xs ${
                      isDark ? 'bg-[#0F1117]' : 'bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white"
                        style={{ backgroundColor: userColor }}
                      >
                        {(userName.trim()[0] || 'M').toUpperCase()}
                      </span>
                      <span className="font-medium truncate">{userName.trim() || 'Moi'} (toi)</span>
                      {isHost && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                          <Crown className="h-3 w-3" />
                          Hôte
                        </span>
                      )}
                    </div>
                    <span className="text-[11px] text-[#64748B] shrink-0">En ligne</span>
                  </div>

                  {peers.map((p) => {
                    const peerIsHost = hostClientId === p.clientId;
                    return (
                      <div
                        key={p.clientId}
                        className={`flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs ${
                          isDark ? 'bg-[#0F1117]' : 'bg-[#F8FAFC]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white"
                            style={{ backgroundColor: p.state.color }}
                          >
                            {(p.state.name[0] || '?').toUpperCase()}
                          </span>
                          <span className="font-medium truncate">{p.state.name}</span>
                          {peerIsHost && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                              <Crown className="h-3 w-3" />
                              Hôte
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              isDark ? 'bg-[#27272A] text-[#CBD5E1]' : 'bg-[#E2E8F0]/70 text-[#475569]'
                            }`}
                          >
                            {VIEW_LABELS[p.state.activeView] ?? p.state.activeView}
                          </span>
                          {isHost && (
                            <button
                              onClick={() => kickPeer(p.clientId)}
                              title={`Expulser ${p.state.name}`}
                              aria-label={`Expulser ${p.state.name}`}
                              className="p-1 rounded-md text-[#94A3B8] hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer transition"
                            >
                              <UserX className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-400">
              {error}
            </div>
          )}

          {/* Advanced WebSocket server config */}
          <div className={`pt-2 border-t ${isDark ? 'border-[#27272A]' : 'border-[#F1F5F9]'}`}>
            <button
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex items-center gap-1.5 text-xs text-[#64748B] hover:text-[#0F172A] dark:hover:text-white cursor-pointer"
            >
              <Settings2 className="h-3.5 w-3.5" />
              Serveur WebSocket avancé
            </button>
            {showAdvanced && (
              <div className="mt-2 space-y-1.5">
                <input
                  value={serverUrl}
                  onChange={(e) => setServerUrl(e.target.value)}
                  placeholder={getDefaultWsBaseUrl()}
                  className={`${inputCls} font-mono text-xs`}
                />
                <p className="text-[11px] text-[#64748B]">
                  Par défaut : même origine (<code>/ws</code>) ou variable <code>VITE_COLLAB_WS_URL</code>.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
