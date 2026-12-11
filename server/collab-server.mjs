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
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const DATA_DIR = process.env.COLLAB_DATA_DIR
  ? path.resolve(process.env.COLLAB_DATA_DIR)
  : path.join(ROOT_DIR, '.collab-data');

const PORT = Number(process.env.PORT || 1234);
const HOST = process.env.HOST || '0.0.0.0';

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

/** @type {Map<string, { doc: Y.Doc, hostClientId: string | null, hostToken: string | null, clients: Map<string, { ws: import('ws').WebSocket, awareness: any }>, saveTimer: NodeJS.Timeout | null }>} */
const rooms = new Map();

function sanitizeRoomId(raw) {
  const clean = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64);
  return clean || 'default';
}

function getRoomFilePath(roomId) {
  return path.join(DATA_DIR, `${roomId}.yjs`);
}

function getOrCreateRoom(roomId) {
  let room = rooms.get(roomId);
  if (room) return room;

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

  room = { doc, hostClientId: null, hostToken: null, clients: new Map(), saveTimer: null };
  rooms.set(roomId, room);
  return room;
}

function scheduleSaveRoom(roomId, room) {
  if (room.saveTimer) clearTimeout(room.saveTimer);
  room.saveTimer = setTimeout(() => {
    room.saveTimer = null;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const update = Y.encodeStateAsUpdate(room.doc);
      fs.writeFileSync(getRoomFilePath(roomId), Buffer.from(update));
    } catch (err) {
      console.warn(`[collab] Could not persist room "${roomId}":`, err.message);
    }
  }, 1500);
}

function sendJson(ws, payload) {
  if (ws.readyState === 1) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcast(room, excludeClientId, payload) {
  const text = JSON.stringify(payload);
  for (const [cid, entry] of room.clients.entries()) {
    if (cid !== excludeClientId && entry.ws.readyState === 1) {
      entry.ws.send(text);
    }
  }
}

function serveStatic(req, res) {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/api/health') {
    let totalClients = 0;
    for (const r of rooms.values()) totalClients += r.clients.size;
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size, clients: totalClients }));
    return;
  }

  if (!fs.existsSync(DIST_DIR)) {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Cardo Collab Server is running. Run "npm run build" to serve the web app from here, or use "npm run dev".\n');
    return;
  }

  let decodedPath = '/';
  try {
    decodedPath = decodeURIComponent(urlPath);
  } catch {
    decodedPath = '/';
  }

  const relativePath = decodedPath.replace(/^\/+/, '');
  const resolvedPath = path.resolve(DIST_DIR, relativePath || 'index.html');
  let filePath =
    resolvedPath.startsWith(DIST_DIR + path.sep) || resolvedPath === path.join(DIST_DIR, 'index.html')
      ? resolvedPath
      : path.join(DIST_DIR, 'index.html');

  // SPA fallback: serve index.html for client-side routes such as "/", "/start", and "/editor"
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': mime });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(serveStatic);
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (request, socket, head) => {
  const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
  if (!url.pathname.startsWith('/ws')) {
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

wss.on('connection', (ws, _request, roomId, providedHostToken) => {
  const room = getOrCreateRoom(roomId);
  const clientId = crypto.randomUUID().slice(0, 12);

  room.clients.set(clientId, { ws, awareness: null });

  // Assign host: either the room has no host yet, or the returning host presents the matching hostToken
  let issuedHostToken = null;
  if (!room.hostToken) {
    room.hostToken = crypto.randomBytes(16).toString('hex');
    room.hostClientId = clientId;
    issuedHostToken = room.hostToken;
  } else if (providedHostToken && providedHostToken === room.hostToken) {
    room.hostClientId = clientId;
    issuedHostToken = room.hostToken;
    broadcast(room, clientId, { type: 'host-changed', hostClientId: clientId });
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
    let msg;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }

    if (msg.type === 'ping') {
      sendJson(ws, { type: 'pong' });
      return;
    }

    if (msg.type === 'update' && typeof msg.update === 'string') {
      try {
        const bytes = new Uint8Array(Buffer.from(msg.update, 'base64'));
        if (bytes.length > 0) {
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
      const entry = room.clients.get(clientId);
      if (entry) {
        entry.awareness = msg.state;
        broadcast(room, clientId, {
          type: 'awareness',
          clientId,
          state: msg.state,
        });
      }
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
    if (room.clients.has(clientId)) {
      room.clients.delete(clientId);
      broadcast(room, clientId, { type: 'peer-left', clientId });
    }
    if (room.hostClientId === clientId) {
      room.hostClientId = null;
    }
    if (room.clients.size === 0 && !room.saveTimer) {
      // Keep snapshot on disk; free memory after last peer leaves
      rooms.delete(roomId);
    }
  });
});

server.listen(PORT, HOST, () => {
  console.log(`[Cardo Collab] Listening on http://${HOST}:${PORT} (WebSocket: /ws/<roomId>)`);
});
