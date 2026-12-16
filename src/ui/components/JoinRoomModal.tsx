import { useState, useEffect } from 'react';
import { Users, ArrowRight } from 'lucide-react';
import { useProjectStore } from '../../store/useProjectStore';
import { COLLAB_COLORS, useCollabStore } from '../../store/useCollabStore';

interface JoinRoomModalProps {
  roomId: string | null;
  onJoined: () => void;
  onCancel: () => void;
}

export function JoinRoomModal({ roomId, onJoined, onCancel }: JoinRoomModalProps) {
  const theme = useProjectStore((s) => s.theme);
  const { userName, userColor, setUserName, setUserColor, joinRoom } = useCollabStore();
  const [nameInput, setNameInput] = useState(userName.startsWith('Membre-') ? '' : userName);

  useEffect(() => {
    if (roomId) {
      setNameInput(userName.startsWith('Membre-') ? '' : userName);
    }
  }, [roomId, userName]);

  if (!roomId) return null;

  const isDark = theme === 'dark';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) return;
    setUserName(trimmed);
    joinRoom(roomId);
    onJoined();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 backdrop-blur-[2px] p-4">
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="join-room-modal-title"
        onSubmit={handleSubmit}
        className={`w-full max-w-sm rounded-xl border shadow-2xl overflow-hidden ${
          isDark
            ? 'bg-[#18181B] border-[#27272A] text-[#F1F5F9]'
            : 'bg-white border-[#E2E8F0] text-[#0F172A]'
        }`}
      >
        <div
          className={`flex items-center gap-3 px-5 py-4 border-b ${
            isDark ? 'border-[#27272A]' : 'border-[#F1F5F9]'
          }`}
        >
          <img src="/logo.png" alt="Cardo" className="h-8 w-8 object-contain shrink-0" />
          <div className="min-w-0">
            <h2 id="join-room-modal-title" className="text-[15px] font-semibold leading-tight truncate">
              Rejoindre la session
            </h2>
            <p className={`text-xs mt-0.5 flex items-center gap-1 ${isDark ? 'text-[#94A3B8]' : 'text-[#64748B]'}`}>
              <Users className="h-3 w-3 shrink-0" />
              <span className="font-mono truncate">{roomId}</span>
            </p>
          </div>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label className="block text-[13px] font-semibold">Ton prénom ou pseudo</label>
            <input
              autoFocus
              required
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="Ex. Lucas, Sarah..."
              maxLength={32}
              className={`w-full rounded-lg border px-3 py-2 text-[13px] transition focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20 focus:border-[#2563EB] ${
                isDark
                  ? 'bg-[#0F1117] border-[#3F3F46] text-[#F1F5F9]'
                  : 'bg-white border-[#CBD5E1] text-[#0F172A]'
              }`}
            />
          </div>

          <div className="space-y-1.5">
            <label className={`block text-xs font-medium ${isDark ? 'text-[#94A3B8]' : 'text-[#64748B]'}`}>
              Couleur de ton curseur
            </label>
            <div className="flex items-center gap-2">
              {COLLAB_COLORS.map((c) => (
                <button
                  type="button"
                  key={c}
                  onClick={() => setUserColor(c)}
                  className={`h-7 w-7 rounded-full cursor-pointer transition ${
                    userColor === c ? 'ring-2 ring-offset-2 ring-[#2563EB] scale-105' : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c }}
                  title={`Choisir la couleur ${c}`}
                  aria-label={`Choisir la couleur ${c}`}
                  aria-pressed={userColor === c}
                />
              ))}
            </div>
          </div>

          <div className="pt-1 flex flex-col gap-2">
            <button
              type="submit"
              disabled={!nameInput.trim()}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#2563EB] py-2.5 text-[13px] font-medium text-white hover:bg-[#1D4ED8] transition shadow-xs cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <span>Rejoindre la session</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onCancel}
              className={`w-full rounded-lg py-1.5 text-xs font-medium transition cursor-pointer ${
                isDark
                  ? 'text-[#94A3B8] hover:bg-white/5 hover:text-white'
                  : 'text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
              }`}
            >
              Travailler en solo
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
