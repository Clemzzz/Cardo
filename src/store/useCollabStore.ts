import { create } from 'zustand';
import * as Y from 'yjs';
import { useProjectStore, type ActiveView } from './useProjectStore';
import {
  base64ToUint8,
  readProjectFromYDoc,
  syncProjectToYDoc,
  uint8ToBase64,
} from '../collab/yjsProjectSync';

export const COLLAB_COLORS = [
  '#2563EB', // blue
  '#7C3AED', // violet
  '#DB2777', // pink
  '#EA580C', // orange
  '#059669', // emerald
  '#0891B2', // cyan
];

export interface PeerAwareness {
  name: string;
  color: string;
  activeView: ActiveView;
  selectedId: string | null;
  cursor: { x: number; y: number } | null;
}

export interface CollabPeer {
  clientId: string;
  state: PeerAwareness;
}

export type CollabStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

const NAME_STORAGE_KEY = 'merise-studio:collab-name';
const COLOR_STORAGE_KEY = 'merise-studio:collab-color';
const SERVER_STORAGE_KEY = 'merise-studio:collab-server';
const HOST_TOKEN_PREFIX = 'merise-studio:collab-host:';

function getStoredHostToken(roomId: string): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(`${HOST_TOKEN_PREFIX}${roomId}`);
}

function saveStoredHostToken(roomId: string, token: string) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(`${HOST_TOKEN_PREFIX}${roomId}`, token);
}

function loadStoredName(): string {
  if (typeof window === 'undefined') return 'Étudiant';
  return window.localStorage.getItem(NAME_STORAGE_KEY) || `Membre-${Math.floor(100 + Math.random() * 900)}`;
}

function loadStoredColor(): string {
  if (typeof window === 'undefined') return COLLAB_COLORS[0];
  const saved = window.localStorage.getItem(COLOR_STORAGE_KEY);
  if (saved && COLLAB_COLORS.includes(saved)) return saved;
  const pick = COLLAB_COLORS[Math.floor(Math.random() * COLLAB_COLORS.length)];
  window.localStorage.setItem(COLOR_STORAGE_KEY, pick);
  return pick;
}

export function getDefaultWsBaseUrl(): string {
  if (typeof window === 'undefined') return 'ws://localhost:1234/ws';
  const envUrl = (import.meta as any).env?.VITE_COLLAB_WS_URL as string | undefined;
  if (envUrl && envUrl.trim()) return envUrl.replace(/\/$/, '');
  const saved = window.localStorage.getItem(SERVER_STORAGE_KEY);
  if (saved && saved.trim()) return saved.replace(/\/$/, '');
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export function generateRoomCode(): string {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `sae-${suffix}`;
}

export function extractRoomId(input: string): string {
  const trimmed = input.trim();
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const url = new URL(trimmed);
      const fromQuery = url.searchParams.get('room');
      if (fromQuery) return fromQuery.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
    }
  } catch {
    // Fallback to raw string
  }
  return trimmed.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

// Runtime session references (kept outside Zustand state to avoid serialization/re-render issues)
const LOCAL_UPDATE_FLUSH_MS = 40;
const REMOTE_UPDATE_THROTTLE_MS = 50;
const AWARENESS_FLUSH_INTERVAL_MS = 33;

let activeSocket: WebSocket | null = null;
let activeDoc: Y.Doc | null = null;
let projectUnsub: (() => void) | null = null;
let pingTimer: ReturnType<typeof setInterval> | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let pendingLocalUpdates: Uint8Array[] = [];
let localUpdateFlushTimer: ReturnType<typeof setTimeout> | null = null;
let lastLocalUpdateSentAt = 0;
let resyncReplyTimer: ReturnType<typeof setTimeout> | null = null;
let remoteSyncTimer: ReturnType<typeof setTimeout> | null = null;
let lastRemoteSyncAt = 0;
let awarenessFlushTimer: ReturnType<typeof setTimeout> | null = null;
const pendingAwarenessUpdates = new Map<string, PeerAwareness>();
let isApplyingRemote = false;
let shouldReconnect = false;
let lastCursorSentAt = 0;

function flushPendingLocalUpdates() {
  if (localUpdateFlushTimer !== null) {
    clearTimeout(localUpdateFlushTimer);
    localUpdateFlushTimer = null;
  }
  if (pendingLocalUpdates.length === 0) return;
  if (!activeSocket || activeSocket.readyState !== WebSocket.OPEN) return;
  const updates = pendingLocalUpdates;
  pendingLocalUpdates = [];
  const merged = updates.length === 1 ? updates[0] : Y.mergeUpdates(updates);
  lastLocalUpdateSentAt = Date.now();
  activeSocket.send(
    JSON.stringify({
      type: 'update',
      update: uint8ToBase64(merged),
    })
  );
}

function cleanupRuntime(keepReconnect = false) {
  if (!keepReconnect) shouldReconnect = false;
  if (pingTimer !== null) {
    clearInterval(pingTimer);
    pingTimer = null;
  }
  if (reconnectTimer !== null) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (localUpdateFlushTimer !== null) {
    clearTimeout(localUpdateFlushTimer);
    localUpdateFlushTimer = null;
  }
  if (resyncReplyTimer !== null) {
    clearTimeout(resyncReplyTimer);
    resyncReplyTimer = null;
  }
  pendingLocalUpdates = [];
  if (remoteSyncTimer !== null) {
    clearTimeout(remoteSyncTimer);
    remoteSyncTimer = null;
  }
  if (awarenessFlushTimer !== null) {
    clearTimeout(awarenessFlushTimer);
    awarenessFlushTimer = null;
  }
  pendingAwarenessUpdates.clear();
  if (projectUnsub) {
    projectUnsub();
    projectUnsub = null;
  }
  if (activeSocket) {
    activeSocket.onopen = null;
    activeSocket.onmessage = null;
    activeSocket.onclose = null;
    activeSocket.onerror = null;
    try {
      activeSocket.close();
    } catch {
      // Ignore
    }
    activeSocket = null;
  }
  if (activeDoc) {
    activeDoc.destroy();
    activeDoc = null;
  }
}

interface CollabStoreState {
  status: CollabStatus;
  roomId: string | null;
  clientId: string | null;
  isHost: boolean;
  hostClientId: string | null;
  userName: string;
  userColor: string;
  serverUrl: string;
  peers: CollabPeer[];
  error: string | null;
  kickedNotice: string | null;

  setUserName: (name: string) => void;
  setUserColor: (color: string) => void;
  setServerUrl: (url: string) => void;
  joinRoom: (roomId: string) => void;
  createAndJoinRoom: () => string;
  leaveRoom: () => void;
  kickPeer: (targetClientId: string) => void;
  clearKickedNotice: () => void;
  broadcastCursor: (cursor: { x: number; y: number } | null) => void;
  broadcastAwareness: () => void;
}

export const useCollabStore = create<CollabStoreState>((set, get) => {
  const sendAwareness = (cursorOverride?: { x: number; y: number } | null) => {
    if (!activeSocket || activeSocket.readyState !== WebSocket.OPEN) return;
    const { userName, userColor } = get();
    const { activeView, selectedItem } = useProjectStore.getState();
    const state: PeerAwareness = {
      name: userName.trim() || 'Membre',
      color: userColor,
      activeView,
      selectedId: selectedItem?.id ?? null,
      cursor: cursorOverride === undefined ? null : cursorOverride,
    };
    activeSocket.send(JSON.stringify({ type: 'awareness', state }));
  };

  const connect = (roomId: string, attempt = 0) => {
    cleanupRuntime(true);
    shouldReconnect = true;

    const cleanRoom = extractRoomId(roomId);
    if (!cleanRoom) return;

    const baseUrl = get().serverUrl.replace(/\/$/, '') || getDefaultWsBaseUrl();
    const storedHostToken = getStoredHostToken(cleanRoom);
    const wsUrl = `${baseUrl}/${encodeURIComponent(cleanRoom)}`;

    set({
      roomId: cleanRoom,
      status: attempt > 0 ? 'reconnecting' : 'connecting',
      error: null,
      kickedNotice: null,
    });

    const doc = new Y.Doc();
    activeDoc = doc;

    doc.on('update', (update: Uint8Array, origin: unknown) => {
      if (origin === 'remote') return;
      pendingLocalUpdates.push(update);
      const now = Date.now();
      const elapsed = now - lastLocalUpdateSentAt;
      if (elapsed >= LOCAL_UPDATE_FLUSH_MS && localUpdateFlushTimer === null) {
        flushPendingLocalUpdates();
      } else if (localUpdateFlushTimer === null) {
        localUpdateFlushTimer = setTimeout(
          flushPendingLocalUpdates,
          Math.max(5, LOCAL_UPDATE_FLUSH_MS - elapsed)
        );
      }
    });

    let ws: WebSocket;
    try {
      ws = new WebSocket(wsUrl);
    } catch (err) {
      set({ status: 'disconnected', error: `URL WebSocket invalide : ${(err as Error).message}` });
      return;
    }
    activeSocket = ws;

    ws.onopen = () => {
      if (storedHostToken && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'claim-host', hostToken: storedHostToken }));
      }
      // Keep-alive ping every 25s (prevents Render/Nginx idle timeout)
      pingTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 25000);
    };

    ws.onmessage = (event) => {
      let msg: any;
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }

      if (msg.type === 'sync') {
        const bytes = msg.update ? base64ToUint8(msg.update) : new Uint8Array();
        if (bytes.length > 0) {
          Y.applyUpdate(doc, bytes, 'remote');
        }

        if (msg.hasContent) {
          const remoteProj = readProjectFromYDoc(doc);
          if (remoteProj) {
            isApplyingRemote = true;
            try {
              useProjectStore.getState().applyRemoteProject(remoteProj, { skipClone: true });
            } finally {
              isApplyingRemote = false;
            }
          }
        } else {
          // Seed empty room with current local project
          syncProjectToYDoc(doc, useProjectStore.getState().project, 'local');
        }

        // Subscribe to local project & view/selection changes
        if (projectUnsub) projectUnsub();
        projectUnsub = useProjectStore.subscribe((state, prev) => {
          if (!isApplyingRemote && state.project !== prev.project && activeDoc) {
            syncProjectToYDoc(activeDoc, state.project, 'local');
          }
          if (state.activeView !== prev.activeView || state.selectedItem?.id !== prev.selectedItem?.id) {
            sendAwareness(null);
          }
        });

        if (msg.hostToken && typeof msg.hostToken === 'string') {
          saveStoredHostToken(cleanRoom, msg.hostToken);
        }

        set({
          status: 'connected',
          clientId: msg.clientId ?? null,
          isHost: Boolean(msg.isHost),
          hostClientId: msg.hostClientId ?? null,
          peers: Array.isArray(msg.peers) ? msg.peers : [],
          error: null,
        });

        sendAwareness(null);
        return;
      }

      if (msg.type === 'host-changed') {
        set((s) => ({
          hostClientId: msg.hostClientId ?? null,
          isHost: Boolean(msg.hostClientId && msg.hostClientId === s.clientId),
        }));
        return;
      }

      if (msg.type === 'kicked') {
        cleanupRuntime(false);
        if (typeof window !== 'undefined') {
          const url = new URL(window.location.href);
          url.searchParams.delete('room');
          window.history.replaceState({}, '', url.toString());
        }
        set({
          status: 'disconnected',
          roomId: null,
          clientId: null,
          isHost: false,
          hostClientId: null,
          peers: [],
          error: null,
          kickedNotice: msg.reason || "Vous avez été expulsé de la session par l'hôte.",
        });
        return;
      }

      if (msg.type === 'error') {
        cleanupRuntime(false);
        set({
          status: 'disconnected',
          peers: [],
          clientId: null,
          isHost: false,
          hostClientId: null,
          error:
            typeof msg.reason === 'string' && msg.reason
              ? msg.reason
              : 'Impossible de rejoindre cette session collaborative.',
        });
        return;
      }

      if (msg.type === 'resync-needed' && typeof msg.update === 'string') {
        try {
          const bytes = base64ToUint8(msg.update);
          if (bytes.length > 0) {
            Y.applyUpdate(doc, bytes, 'remote');
          }
          const remoteProj = readProjectFromYDoc(doc);
          if (remoteProj) {
            isApplyingRemote = true;
            try {
              useProjectStore.getState().applyRemoteProject(remoteProj, { skipClone: true });
            } finally {
              isApplyingRemote = false;
            }
          }
          if (resyncReplyTimer === null) {
            resyncReplyTimer = setTimeout(() => {
              resyncReplyTimer = null;
              if (doc !== activeDoc || !activeSocket || activeSocket.readyState !== WebSocket.OPEN) {
                return;
              }
              if (localUpdateFlushTimer !== null) {
                clearTimeout(localUpdateFlushTimer);
                localUpdateFlushTimer = null;
              }
              pendingLocalUpdates = [];
              lastLocalUpdateSentAt = Date.now();
              activeSocket.send(
                JSON.stringify({
                  type: 'update',
                  update: uint8ToBase64(Y.encodeStateAsUpdate(doc)),
                })
              );
            }, 100);
          }
        } catch {
          // Ignore invalid resync payload
        }
        return;
      }

      if (msg.type === 'update' && typeof msg.update === 'string') {
        try {
          const bytes = base64ToUint8(msg.update);
          Y.applyUpdate(doc, bytes, 'remote');
          const flushRemoteDoc = () => {
            if (remoteSyncTimer !== null) {
              clearTimeout(remoteSyncTimer);
              remoteSyncTimer = null;
            }
            if (doc !== activeDoc) return;
            lastRemoteSyncAt = Date.now();
            const remoteProj = readProjectFromYDoc(doc);
            if (remoteProj) {
              isApplyingRemote = true;
              try {
                useProjectStore.getState().applyRemoteProject(remoteProj, { skipClone: true });
              } finally {
                isApplyingRemote = false;
              }
            }
          };
          const elapsed = Date.now() - lastRemoteSyncAt;
          if (elapsed >= REMOTE_UPDATE_THROTTLE_MS && remoteSyncTimer === null) {
            flushRemoteDoc();
          } else if (remoteSyncTimer === null) {
            remoteSyncTimer = setTimeout(flushRemoteDoc, Math.max(10, REMOTE_UPDATE_THROTTLE_MS - elapsed));
          }
        } catch {
          // Ignore invalid update
        }
        return;
      }

      if (msg.type === 'awareness' && msg.clientId && msg.state) {
        pendingAwarenessUpdates.set(msg.clientId, msg.state);
        if (awarenessFlushTimer === null) {
          awarenessFlushTimer = setTimeout(() => {
            awarenessFlushTimer = null;
            if (pendingAwarenessUpdates.size === 0) return;
            const batch = new Map(pendingAwarenessUpdates);
            pendingAwarenessUpdates.clear();
            set((s) => {
              const peerMap = new Map(s.peers.map((p) => [p.clientId, p.state]));
              for (const [cid, st] of batch.entries()) {
                peerMap.set(cid, st);
              }
              return {
                peers: Array.from(peerMap.entries()).map(([clientId, state]) => ({ clientId, state })),
              };
            });
          }, AWARENESS_FLUSH_INTERVAL_MS);
        }
        return;
      }

      if (msg.type === 'peer-left' && msg.clientId) {
        pendingAwarenessUpdates.delete(msg.clientId);
        set((s) => ({
          peers: s.peers.filter((p) => p.clientId !== msg.clientId),
        }));
      }
    };

    ws.onerror = () => {
      set({
        error:
          'Impossible de joindre le serveur de cowork. Vérifie que "npm run collab" tourne en local ou que le serveur distant est actif.',
      });
    };

    ws.onclose = (event) => {
      if (pingTimer !== null) {
        clearInterval(pingTimer);
        pingTimer = null;
      }
      if (!shouldReconnect || event.code === 4001 || event.code === 4002 || event.code === 4003) {
        shouldReconnect = false;
        set({ status: 'disconnected', peers: [], clientId: null });
        return;
      }
      set({ status: 'reconnecting', peers: [] });
      const delay = Math.min(1000 * Math.pow(1.5, attempt), 8000);
      reconnectTimer = setTimeout(() => {
        if (shouldReconnect && get().roomId) {
          connect(get().roomId!, attempt + 1);
        }
      }, delay);
    };
  };

  return {
    status: 'disconnected',
    roomId: null,
    clientId: null,
    isHost: false,
    hostClientId: null,
    userName: loadStoredName(),
    userColor: loadStoredColor(),
    serverUrl: getDefaultWsBaseUrl(),
    peers: [],
    error: null,
    kickedNotice: null,

    setUserName: (name) => {
      if (typeof window !== 'undefined') window.localStorage.setItem(NAME_STORAGE_KEY, name);
      set({ userName: name });
      sendAwareness(null);
    },

    setUserColor: (color) => {
      if (typeof window !== 'undefined') window.localStorage.setItem(COLOR_STORAGE_KEY, color);
      set({ userColor: color });
      sendAwareness(null);
    },

    setServerUrl: (url) => {
      const clean = url.trim().replace(/\/$/, '');
      if (typeof window !== 'undefined') {
        if (clean) window.localStorage.setItem(SERVER_STORAGE_KEY, clean);
        else window.localStorage.removeItem(SERVER_STORAGE_KEY);
      }
      set({ serverUrl: clean || getDefaultWsBaseUrl() });
    },

    joinRoom: (roomId) => {
      const clean = extractRoomId(roomId);
      if (!clean) return;
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        url.searchParams.set('room', clean);
        window.history.replaceState({}, '', url.toString());
      }
      connect(clean, 0);
    },

    createAndJoinRoom: () => {
      const code = generateRoomCode();
      get().joinRoom(code);
      return code;
    },

    leaveRoom: () => {
      flushPendingLocalUpdates();
      useProjectStore.getState().flushRemotePersistence();
      cleanupRuntime(false);
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        url.searchParams.delete('room');
        window.history.replaceState({}, '', url.toString());
      }
      set({
        status: 'disconnected',
        roomId: null,
        clientId: null,
        isHost: false,
        hostClientId: null,
        peers: [],
        error: null,
      });
    },

    kickPeer: (targetClientId) => {
      if (!get().isHost) return;
      if (activeSocket && activeSocket.readyState === WebSocket.OPEN) {
        activeSocket.send(JSON.stringify({ type: 'kick', targetClientId }));
      }
    },

    clearKickedNotice: () => set({ kickedNotice: null }),

    broadcastCursor: (cursor) => {
      const now = Date.now();
      if (cursor !== null && now - lastCursorSentAt < 33) return;
      lastCursorSentAt = now;
      sendAwareness(cursor);
    },

    broadcastAwareness: () => sendAwareness(null),
  };
});
