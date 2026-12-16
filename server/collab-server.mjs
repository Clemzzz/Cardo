import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { WebSocketServer } from 'ws';
import * as Y from 'yjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DEFAULT_DIST_DIR = path.join(ROOT_DIR, 'dist');
const DEFAULT_DATA_DIR = process.env.COLLAB_DATA_DIR
  ? path.resolve(process.env.COLLAB_DATA_DIR)
  : path.join(ROOT_DIR, '.collab-data');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

function parsePositiveInt(value, fallback) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

function parseAllowedOrigins(raw) {
  if (!raw) return [];
  const items = Array.isArray(raw) ? raw : String(raw).split(',');
  return items
    .map((item) => String(item).trim().replace(/\/$/, ''))
    .filter(Boolean);
}

function isLoopbackHostname(hostname) {
  const h = String(hostname || '').toLowerCase();
  return h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || h === '::1';
}

export function sanitizeRoomId(raw) {
  const clean = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64);
  return clean || 'default';
}

export function createCollabServer(options = {}) {
  const distDir = options.distDir ? path.resolve(options.distDir) : DEFAULT_DIST_DIR;
  const dataDir = options.dataDir ? path.resolve(options.dataDir) : DEFAULT_DATA_DIR;
  const maxPayloadBytes = parsePositiveInt(
    options.maxPayloadBytes ?? process.env.COLLAB_MAX_PAYLOAD_BYTES,
    2 * 1024 * 1024 // 2 MiB
  );
  const maxClientsPerRoom = parsePositiveInt(
    options.maxClientsPerRoom ?? process.env.COLLAB_MAX_CLIENTS_PER_ROOM,
    30
  );
  const maxRooms = parsePositiveInt(options.maxRooms ?? process.env.COLLAB_MAX_ROOMS, 200);
  const saveDebounceMs = parsePositiveInt(
    options.saveDebounceMs ?? process.env.COLLAB_SAVE_DEBOUNCE_MS,
    1500
  );
  const saveMaxWaitMs = parsePositiveInt(
    options.saveMaxWaitMs ?? process.env.COLLAB_SAVE_MAX_WAIT_MS,
    10000
  );
  const maxBufferedBytes = parsePositiveInt(
    options.maxBufferedBytes ?? process.env.COLLAB_MAX_BUFFERED_BYTES,
    1024 * 1024 // 1 MiB
  );
  const heartbeatMs = parsePositiveInt(
    options.heartbeatMs ?? process.env.COLLAB_HEARTBEAT_MS,
    30000
  );
  const maxAwarenessPerSec = parsePositiveInt(
    options.maxAwarenessPerSec ?? process.env.COLLAB_RATE_LIMIT_AWARENESS_PER_SEC,
    40
  );
  const maxUpdatesPerSec = parsePositiveInt(
    options.maxUpdatesPerSec ?? process.env.COLLAB_RATE_LIMIT_UPDATES_PER_SEC,
    200
  );
  const maxDocBytes = parsePositiveInt(
    options.maxDocBytes ?? process.env.COLLAB_MAX_DOC_BYTES,
    10 * 1024 * 1024 // 10 MiB
  );
  const allowedOrigins = parseAllowedOrigins(
    options.allowedOrigins ?? process.env.COLLAB_ALLOWED_ORIGINS
  );
  const maxAwarenessBytes = 4096;

  function isOriginAllowed(originHeader, hostHeader) {
    if (!originHeader) return true;
    const normalizedOrigin = String(originHeader).trim().replace(/\/$/, '');
    if (allowedOrigins.length > 0) {
      return allowedOrigins.includes(normalizedOrigin);
    }
    try {
      const originUrl = new URL(normalizedOrigin);
      if (originUrl.protocol !== 'http:' && originUrl.protocol !== 'https:') {
        return false;
      }
      if (!hostHeader) return false;
      const reqHostUrl = new URL(`${originUrl.protocol}//${hostHeader}`);
      if (originUrl.host.toLowerCase() === reqHostUrl.host.toLowerCase()) {
        return true;
      }
      if (isLoopbackHostname(originUrl.hostname) && isLoopbackHostname(reqHostUrl.hostname)) {
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  /**
   * @type {Map<string, {
   *   doc: Y.Doc,
   *   hostClientId: string | null,
   *   hostToken: string | null,
   *   clients: Map<string, {
   *     ws: import('ws').WebSocket,
   *     awareness: any,
   *     isAlive: boolean,
   *     rateWindowStart: number,
   *     awarenessCount: number,
   *     updateCount: number,
   *   }>,
   *   saveTimer: NodeJS.Timeout | null,
   *   saving: boolean,
   *   dirty: boolean,
   *   firstDirtyAt: number | null,
   * }>}
   */
  const rooms = new Map();

  function getRoomFilePath(roomId) {
    return path.join(dataDir, `${roomId}.yjs`);
  }

  function evictRoomIfIdle(roomId, room) {
    if (
      rooms.get(roomId) === room &&
      room.clients.size === 0 &&
      !room.saveTimer &&
      !room.saving &&
      !room.dirty
    ) {
      rooms.delete(roomId);
      try {
        room.doc.destroy();
      } catch {
        // Ignore destroy errors
      }
    }
  }

  async function persistRoom(roomId, room) {
    if (room.saveTimer) {
      clearTimeout(room.saveTimer);
      room.saveTimer = null;
    }
    if (room.saving) return;
    if (!room.dirty) {
      evictRoomIfIdle(roomId, room);
      return;
    }

    room.saving = true;
    room.dirty = false;
    room.firstDirtyAt = null;

    try {
      await fs.promises.mkdir(dataDir, { recursive: true });
      const update = Y.encodeStateAsUpdate(room.doc);
      const targetPath = getRoomFilePath(roomId);
      const tempPath = `${targetPath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
      await fs.promises.writeFile(tempPath, Buffer.from(update));
      await fs.promises.rename(tempPath, targetPath);
    } catch (err) {
      console.warn(`[collab] Could not persist room "${roomId}":`, err.message);
    } finally {
      room.saving = false;
      if (room.dirty) {
        if (room.clients.size === 0) {
          void persistRoom(roomId, room);
        } else {
          scheduleSaveRoom(roomId, room);
        }
      } else {
        evictRoomIfIdle(roomId, room);
      }
    }
  }

  function scheduleSaveRoom(roomId, room) {
    room.dirty = true;
    const now = Date.now();
    if (room.firstDirtyAt === null) {
      room.firstDirtyAt = now;
    }

    // Enforce max wait so continuous collaborative edits still flush to disk periodically
    if (now - room.firstDirtyAt >= saveMaxWaitMs) {
      void persistRoom(roomId, room);
      return;
    }

    if (room.saveTimer) clearTimeout(room.saveTimer);
    const remainingMaxWait = Math.max(50, saveMaxWaitMs - (now - room.firstDirtyAt));
    const delay = Math.min(saveDebounceMs, remainingMaxWait);
    room.saveTimer = setTimeout(() => {
      room.saveTimer = null;
      void persistRoom(roomId, room);
    }, delay);
  }

  function getOrCreateRoom(roomId) {
    let room = rooms.get(roomId);
    if (room) return room;

    if (rooms.size >= maxRooms) {
      return null;
    }

    const doc = new Y.Doc();
    const filePath = getRoomFilePath(roomId);
    try {
      if (fs.existsSync(filePath)) {
        const saved = fs.readFileSync(filePath);
        if (saved.length > 0) {
          Y.applyUpdate(doc, new Uint8Array(saved));
        }
      }
    } catch (err) {
      console.warn(`[collab] Could not load room "${roomId}" from disk:`, err.message);
    }

    room = {
      doc,
      hostClientId: null,
      hostToken: null,
      clients: new Map(),
      saveTimer: null,
      saving: false,
      dirty: false,
      firstDirtyAt: null,
    };
    rooms.set(roomId, room);
    return room;
  }

  function safeSend(ws, text) {
    if (ws.readyState !== 1) return false;
    if (ws.bufferedAmount > maxBufferedBytes) {
      return false;
    }
    try {
      ws.send(text);
      return true;
    } catch {
      return false;
    }
  }

  function sendJson(ws, payload) {
    return safeSend(ws, JSON.stringify(payload));
  }

  function broadcast(room, excludeClientId, payload) {
    const text = JSON.stringify(payload);
    for (const [cid, entry] of room.clients.entries()) {
      if (cid !== excludeClientId) {
        safeSend(entry.ws, text);
      }
    }
  }

  function checkRateLimit(entry, kind) {
    const now = Date.now();
    if (now - entry.rateWindowStart >= 1000) {
      entry.rateWindowStart = now;
      entry.awarenessCount = 0;
      entry.updateCount = 0;
      entry.resyncNotifiedInWindow = false;
      entry.allowResyncRecovery = false;
      entry.recoveryConsumedInWindow = false;
      if (entry.resyncArmTimer) {
        clearTimeout(entry.resyncArmTimer);
        entry.resyncArmTimer = null;
      }
      if (entry.trailingResyncTimer) {
        clearTimeout(entry.trailingResyncTimer);
        entry.trailingResyncTimer = null;
      }
    }
    if (kind === 'awareness') {
      entry.awarenessCount += 1;
      return entry.awarenessCount <= maxAwarenessPerSec;
    }
    if (kind === 'update') {
      entry.updateCount += 1;
      return entry.updateCount <= maxUpdatesPerSec;
    }
    return true;
  }

  function serveStatic(req, res) {
    const urlPath = (req.url || '/').split('?')[0];

    if (urlPath === '/api/health') {
      let totalClients = 0;
      for (const r of rooms.values()) totalClients += r.clients.size;
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-cache',
      });
      res.end(
        JSON.stringify({
          ok: true,
          rooms: rooms.size,
          clients: totalClients,
          limits: {
            maxClientsPerRoom,
            maxRooms,
            maxPayloadBytes,
            maxDocBytes,
          },
        })
      );
      return;
    }

    if (!fs.existsSync(distDir)) {
      res.writeHead(200, {
        ...SECURITY_HEADERS,
        'Content-Type': 'text/plain; charset=utf-8',
      });
      res.end(
        'Cardo Collab Server is running. Run "npm run build" to serve the web app from here, or use "npm run dev".\n'
      );
      return;
    }

    let decodedPath = '/';
    try {
      decodedPath = decodeURIComponent(urlPath);
    } catch {
      decodedPath = '/';
    }

    const relativePath = decodedPath.replace(/^\/+/, '');
    const resolvedPath = path.resolve(distDir, relativePath || 'index.html');
    let filePath =
      resolvedPath.startsWith(distDir + path.sep) || resolvedPath === path.join(distDir, 'index.html')
        ? resolvedPath
        : path.join(distDir, 'index.html');

    // SPA fallback: serve index.html for client-side routes such as "/", "/start", and "/editor"
    try {
      if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        filePath = path.join(distDir, 'index.html');
      }
    } catch {
      filePath = path.join(distDir, 'index.html');
    }

    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME_TYPES[ext] || 'application/octet-stream';
    const relFromDist = path.relative(distDir, filePath).replace(/\\/g, '/');
    const headers = {
      ...SECURITY_HEADERS,
      'Content-Type': mime,
    };
    if (relFromDist.startsWith('assets/')) {
      headers['Cache-Control'] = 'public, max-age=31536000, immutable';
    } else if (ext === '.html') {
      headers['Cache-Control'] = 'no-cache';
    }

    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(404, {
          ...SECURITY_HEADERS,
          'Content-Type': 'text/plain; charset=utf-8',
        });
      }
      if (!res.writableEnded) {
        res.end('Not found');
      }
    });
    res.writeHead(200, headers);
    stream.pipe(res);
  }

  const server = http.createServer(serveStatic);
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: maxPayloadBytes,
  });

  wss.on('error', (err) => {
    console.warn('[collab] WebSocketServer error:', err.message);
  });

  server.on('upgrade', (request, socket, head) => {
    socket.on('error', () => {
      try {
        socket.destroy();
      } catch {
        // Ignore
      }
    });

    let url;
    try {
      const host = request.headers.host || 'localhost';
      url = new URL(request.url || '/', `http://${host}`);
    } catch {
      socket.destroy();
      return;
    }

    if (!url.pathname.startsWith('/ws')) {
      socket.destroy();
      return;
    }

    if (!isOriginAllowed(request.headers.origin, request.headers.host)) {
      try {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      } catch {
        // Ignore write errors
      }
      socket.destroy();
      return;
    }

    const parts = url.pathname.replace(/^\/ws\/?/, '').split('/').filter(Boolean);
    const roomId = sanitizeRoomId(parts[0] || url.searchParams.get('room') || 'default');
    const providedHostToken = url.searchParams.get('hostToken') || null;

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request, roomId, providedHostToken);
    });
  });

  function cleanupClient(roomId, room, clientId) {
    const existing = room.clients.get(clientId);
    if (existing?.resyncArmTimer) {
      clearTimeout(existing.resyncArmTimer);
      existing.resyncArmTimer = null;
    }
    if (existing?.trailingResyncTimer) {
      clearTimeout(existing.trailingResyncTimer);
      existing.trailingResyncTimer = null;
    }
    if (room.clients.has(clientId)) {
      room.clients.delete(clientId);
      broadcast(room, clientId, { type: 'peer-left', clientId });
    }
    if (room.hostClientId === clientId) {
      if (room.clients.size > 0) {
        const nextHostId = room.clients.keys().next().value;
        room.hostClientId = nextHostId;
        broadcast(room, null, { type: 'host-changed', hostClientId: nextHostId });
      } else {
        room.hostClientId = null;
      }
    }
    if (room.clients.size === 0) {
      if (room.dirty || room.saveTimer) {
        void persistRoom(roomId, room);
      } else {
        evictRoomIfIdle(roomId, room);
      }
    }
  }

  wss.on('connection', (ws, _request, roomId, providedHostToken) => {
    ws.on('error', () => {
      // Prevent unhandled WebSocket errors (ECONNRESET / EPIPE / invalid frame) from crashing Node
    });

    const room = getOrCreateRoom(roomId);
    if (!room) {
      sendJson(ws, {
        type: 'error',
        code: 'server-full',
        reason: 'Le serveur a atteint sa capacité maximale de salles simultanées.',
      });
      try {
        ws.close(4003, 'Server room capacity reached');
      } catch {
        // Ignore
      }
      return;
    }

    if (room.clients.size >= maxClientsPerRoom) {
      sendJson(ws, {
        type: 'error',
        code: 'room-full',
        reason: `Cette salle a atteint sa limite de ${maxClientsPerRoom} participants simultanés.`,
      });
      try {
        ws.close(4002, 'Room full');
      } catch {
        // Ignore
      }
      return;
    }

    const clientId = crypto.randomUUID().slice(0, 12);
    const clientEntry = {
      ws,
      awareness: null,
      isAlive: true,
      rateWindowStart: Date.now(),
      awarenessCount: 0,
      updateCount: 0,
      resyncNotifiedInWindow: false,
      allowResyncRecovery: false,
      recoveryConsumedInWindow: false,
      resyncArmTimer: null,
      trailingResyncTimer: null,
    };

    room.clients.set(clientId, clientEntry);

    ws.on('pong', () => {
      clientEntry.isAlive = true;
    });

    // Assign host: either the room has no host token yet, has no active host, or the returning host presents the matching hostToken
    let issuedHostToken = null;
    if (!room.hostToken) {
      room.hostToken = crypto.randomBytes(16).toString('hex');
      room.hostClientId = clientId;
      issuedHostToken = room.hostToken;
    } else if (providedHostToken && providedHostToken === room.hostToken) {
      room.hostClientId = clientId;
      issuedHostToken = room.hostToken;
      broadcast(room, clientId, { type: 'host-changed', hostClientId: clientId });
    } else if (!room.hostClientId) {
      room.hostClientId = clientId;
    }

    const isHost = room.hostClientId === clientId;

    const stateUpdate = Y.encodeStateAsUpdate(room.doc);
    const hasContent = room.doc.getMap('meta').size > 0;
    const peers = [];
    for (const [cid, entry] of room.clients.entries()) {
      if (cid !== clientId && entry.awareness) {
        peers.push({ clientId: cid, state: entry.awareness });
      }
    }

    sendJson(ws, {
      type: 'sync',
      clientId,
      roomId,
      isHost,
      hostClientId: room.hostClientId,
      hostToken: issuedHostToken,
      hasContent,
      update: Buffer.from(stateUpdate).toString('base64'),
      peers,
    });

    ws.on('message', (raw) => {
      clientEntry.isAlive = true;
      const rawText = typeof raw === 'string' ? raw : Buffer.from(raw).toString('utf8');

      let msg;
      try {
        msg = JSON.parse(rawText);
      } catch {
        return;
      }

      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'ping') {
        sendJson(ws, { type: 'pong' });
        return;
      }

      if (msg.type === 'claim-host' && typeof msg.hostToken === 'string') {
        if (room.hostToken && msg.hostToken === room.hostToken) {
          room.hostClientId = clientId;
          broadcast(room, null, { type: 'host-changed', hostClientId: clientId });
        }
        return;
      }

      if (msg.type === 'update' && typeof msg.update === 'string') {
        if (!checkRateLimit(clientEntry, 'update')) {
          if (clientEntry.allowResyncRecovery) {
            clientEntry.allowResyncRecovery = false;
            clientEntry.recoveryConsumedInWindow = true;
          } else {
            if (!clientEntry.resyncNotifiedInWindow) {
              clientEntry.resyncNotifiedInWindow = true;
              sendJson(ws, {
                type: 'resync-needed',
                update: Buffer.from(Y.encodeStateAsUpdate(room.doc)).toString('base64'),
              });
              clientEntry.resyncArmTimer = setTimeout(() => {
                clientEntry.resyncArmTimer = null;
                clientEntry.allowResyncRecovery = true;
              }, 15);
            } else if (clientEntry.recoveryConsumedInWindow && !clientEntry.trailingResyncTimer) {
              const remainingMs = Math.max(50, 1000 - (Date.now() - clientEntry.rateWindowStart));
              clientEntry.trailingResyncTimer = setTimeout(() => {
                clientEntry.trailingResyncTimer = null;
                if (!room.clients.has(clientId)) return;
                clientEntry.rateWindowStart = Date.now();
                clientEntry.awarenessCount = 0;
                clientEntry.updateCount = 0;
                clientEntry.resyncNotifiedInWindow = true;
                clientEntry.recoveryConsumedInWindow = false;
                clientEntry.allowResyncRecovery = true;
                sendJson(ws, {
                  type: 'resync-needed',
                  update: Buffer.from(Y.encodeStateAsUpdate(room.doc)).toString('base64'),
                });
              }, remainingMs);
            }
            return;
          }
        }
        try {
          const bytes = new Uint8Array(Buffer.from(msg.update, 'base64'));
          if (bytes.length > maxPayloadBytes || bytes.length > maxDocBytes) {
            return;
          }
          if (bytes.length > 0) {
            if (Y.encodeStateAsUpdate(room.doc).byteLength > maxDocBytes) {
              return;
            }
            Y.applyUpdate(room.doc, bytes);
            scheduleSaveRoom(roomId, room);
            broadcast(room, clientId, {
              type: 'update',
              from: clientId,
              update: msg.update,
            });
          }
        } catch (err) {
          console.warn(`[collab] Invalid Yjs update in room "${roomId}":`, err.message);
        }
        return;
      }

      if (msg.type === 'awareness' && msg.state && typeof msg.state === 'object') {
        if (rawText.length > maxAwarenessBytes) return;
        if (!checkRateLimit(clientEntry, 'awareness')) {
          return;
        }
        clientEntry.awareness = msg.state;
        broadcast(room, clientId, {
          type: 'awareness',
          clientId,
          state: msg.state,
        });
        return;
      }

      if (msg.type === 'kick' && typeof msg.targetClientId === 'string') {
        if (room.hostClientId !== clientId) return;
        const targetId = msg.targetClientId;
        if (targetId === clientId) return;
        const target = room.clients.get(targetId);
        if (target) {
          sendJson(target.ws, {
            type: 'kicked',
            reason: "Vous avez été expulsé de la session par l'hôte.",
          });
          room.clients.delete(targetId);
          broadcast(room, targetId, { type: 'peer-left', clientId: targetId });
          try {
            target.ws.close(4001, 'Kicked by host');
          } catch {
            // Ignore
          }
        }
      }
    });

    ws.on('close', () => {
      cleanupClient(roomId, room, clientId);
    });
  });

  // Periodically sweep dead / half-open sockets that stopped responding
  const heartbeatInterval = setInterval(() => {
    for (const [roomId, room] of Array.from(rooms.entries())) {
      for (const [clientId, entry] of Array.from(room.clients.entries())) {
        if (!entry.isAlive) {
          try {
            entry.ws.terminate();
          } catch {
            // Ignore
          }
          cleanupClient(roomId, room, clientId);
          continue;
        }
        entry.isAlive = false;
        try {
          if (entry.ws.readyState === 1) {
            entry.ws.ping();
          }
        } catch {
          // Ignore
        }
      }
    }
  }, heartbeatMs);
  heartbeatInterval.unref?.();

  async function flushAllRooms() {
    const tasks = [];
    for (const [roomId, room] of Array.from(rooms.entries())) {
      if (room.saveTimer) {
        clearTimeout(room.saveTimer);
        room.saveTimer = null;
      }
      if (room.dirty) {
        tasks.push(persistRoom(roomId, room));
      }
    }
    await Promise.allSettled(tasks);
  }

  function start(port = Number(process.env.PORT || 1234), host = process.env.HOST || '0.0.0.0') {
    return new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, host, () => {
        server.off('error', reject);
        resolve(server.address());
      });
    });
  }

  async function close() {
    clearInterval(heartbeatInterval);
    for (const room of rooms.values()) {
      for (const entry of room.clients.values()) {
        if (entry.resyncArmTimer) {
          clearTimeout(entry.resyncArmTimer);
          entry.resyncArmTimer = null;
        }
        if (entry.trailingResyncTimer) {
          clearTimeout(entry.trailingResyncTimer);
          entry.trailingResyncTimer = null;
        }
        try {
          entry.ws.terminate();
        } catch {
          // Ignore
        }
      }
      room.clients.clear();
    }
    await flushAllRooms();
    for (const [roomId, room] of Array.from(rooms.entries())) {
      if (room.saveTimer) {
        clearTimeout(room.saveTimer);
        room.saveTimer = null;
      }
      rooms.delete(roomId);
      try {
        room.doc.destroy();
      } catch {
        // Ignore
      }
    }
    await new Promise((resolve) => wss.close(() => resolve()));
    await new Promise((resolve) => server.close(() => resolve()));
  }

  return {
    server,
    wss,
    rooms,
    start,
    close,
    flushAllRooms,
  };
}

const isMainModule =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]).toLowerCase() === path.resolve(__filename).toLowerCase();

if (isMainModule) {
  const PORT = Number(process.env.PORT || 1234);
  const HOST = process.env.HOST || '0.0.0.0';
  const instance = createCollabServer();

  instance.start(PORT, HOST).then(() => {
    console.log(`[Cardo Collab] Listening on http://${HOST}:${PORT} (WebSocket: /ws/<roomId>)`);
  });

  const shutdown = () => {
    void instance.close().finally(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
