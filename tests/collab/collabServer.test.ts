import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, afterEach } from 'vitest';
// @ts-expect-error ws package has no @types/ws installed in devDependencies
import WebSocket from 'ws';
import * as Y from 'yjs';
// @ts-expect-error ESM JS server module without .d.ts
import { createCollabServer } from '../../server/collab-server.mjs';
import { useProjectStore } from '../../src/store/useProjectStore';
import { createSampleProject } from '../../src/core/sampleProject';

const activeServers: Array<{ close: () => Promise<void> }> = [];
const tempDirs: string[] = [];

function makeTempDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cardo-collab-test-'));
  tempDirs.push(dir);
  return dir;
}

function connectWs(
  url: string,
  wsOptions?: Record<string, unknown>
): Promise<{ ws: any; firstMessage: any }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url, wsOptions);
    const timer = setTimeout(() => reject(new Error('WebSocket connect timeout')), 5000);
    ws.once('message', (raw: unknown) => {
      clearTimeout(timer);
      resolve({ ws, firstMessage: JSON.parse(String(raw)) });
    });
    ws.once('error', (err: Error) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function wait(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

afterEach(async () => {
  while (activeServers.length > 0) {
    const srv = activeServers.pop()!;
    await srv.close();
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('collab-server hardening & room eviction', () => {
  it('evicts empty rooms from memory after persistence even when clients leave before saveDebounceMs', async () => {
    const dataDir = makeTempDir();
    const srv = createCollabServer({ dataDir, saveDebounceMs: 1500, saveMaxWaitMs: 5000 });
    activeServers.push(srv);
    const addr = (await srv.start(0, '127.0.0.1')) as { port: number };
    const wsBase = `ws://127.0.0.1:${addr.port}/ws`;

    // Create 15 temporary rooms, write an update, and disconnect immediately (before 1500ms debounce)
    for (let i = 0; i < 15; i++) {
      const roomId = `temp-room-${i}`;
      const { ws, firstMessage } = await connectWs(`${wsBase}/${roomId}`);
      expect(firstMessage.type).toBe('sync');

      const doc = new Y.Doc();
      doc.getMap('meta').set('metadata', JSON.stringify({ id: roomId, name: `Room ${i}` }));
      const update = Buffer.from(Y.encodeStateAsUpdate(doc)).toString('base64');
      ws.send(JSON.stringify({ type: 'update', update }));
      await wait(25);
      ws.close();
      await wait(25);
    }

    // Give async persistence a brief moment to complete
    await wait(250);

    const health = await fetch(`http://127.0.0.1:${addr.port}/api/health`).then((r) => r.json());
    expect(health.ok).toBe(true);
    expect(health.clients).toBe(0);
    expect(health.rooms).toBe(0);
    expect(srv.rooms.size).toBe(0);

    // Verify all 15 snapshots were actually saved to disk
    const savedFiles = fs.readdirSync(dataDir).filter((f) => f.endsWith('.yjs'));
    expect(savedFiles.length).toBe(15);
  });

  it('enforces maxClientsPerRoom cleanly with code 4002 and keeps existing clients intact', async () => {
    const dataDir = makeTempDir();
    const srv = createCollabServer({ dataDir, maxClientsPerRoom: 2 });
    activeServers.push(srv);
    const addr = (await srv.start(0, '127.0.0.1')) as { port: number };
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws/full-room`;

    const c1 = await connectWs(wsUrl);
    const c2 = await connectWs(wsUrl);
    expect(c1.firstMessage.type).toBe('sync');
    expect(c2.firstMessage.type).toBe('sync');

    const c3Close = new Promise<number>((resolve) => {
      const ws = new WebSocket(wsUrl);
      const msgs: any[] = [];
      ws.on('message', (raw: unknown) => msgs.push(JSON.parse(String(raw))));
      ws.on('close', (code: number) => {
        expect(msgs[0]?.type).toBe('error');
        expect(msgs[0]?.code).toBe('room-full');
        resolve(code);
      });
    });

    expect(await c3Close).toBe(4002);

    const health = await fetch(`http://127.0.0.1:${addr.port}/api/health`).then((r) => r.json());
    expect(health.clients).toBe(2);
    expect(health.rooms).toBe(1);

    c1.ws.close();
    c2.ws.close();
  });

  it('survives malformed frames, invalid Yjs updates, awareness floods, and abrupt disconnects', async () => {
    const dataDir = makeTempDir();
    const srv = createCollabServer({ dataDir, maxAwarenessPerSec: 10 });
    activeServers.push(srv);
    const addr = (await srv.start(0, '127.0.0.1')) as { port: number };
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws/resilience-room`;

    const c1 = await connectWs(wsUrl);
    const c2 = await connectWs(wsUrl);

    let awarenessReceived = 0;
    c2.ws.on('message', (raw: unknown) => {
      const msg = JSON.parse(String(raw));
      if (msg.type === 'awareness') awarenessReceived++;
    });

    // Malformed payloads
    c1.ws.send('{{broken-json');
    c1.ws.send(JSON.stringify({ type: 'update', update: '!!!not-valid-yjs!!!' }));
    c1.ws.send(JSON.stringify({ type: 'awareness', state: { huge: 'x'.repeat(5000) } }));

    // Flood 30 awareness messages within 1 second (limit is 10/sec)
    for (let i = 0; i < 30; i++) {
      c1.ws.send(JSON.stringify({ type: 'awareness', state: { name: 'Flood', cursor: { x: i, y: i } } }));
    }

    await wait(150);
    expect(awarenessReceived).toBeLessThanOrEqual(10);
    expect(awarenessReceived).toBeGreaterThan(0);

    // Abrupt TCP termination
    c1.ws.terminate();
    await wait(100);

    const health = await fetch(`http://127.0.0.1:${addr.port}/api/health`).then((r) => r.json());
    expect(health.ok).toBe(true);
    expect(health.clients).toBe(1);

    c2.ws.close();
  });

  it('persists continuously edited rooms within saveMaxWaitMs without waiting for silence', async () => {
    const dataDir = makeTempDir();
    const srv = createCollabServer({ dataDir, saveDebounceMs: 1000, saveMaxWaitMs: 250 });
    activeServers.push(srv);
    const addr = (await srv.start(0, '127.0.0.1')) as { port: number };
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws/continuous-room`;

    const { ws } = await connectWs(wsUrl);
    const doc = new Y.Doc();
    for (let i = 0; i < 10; i++) {
      doc.getMap('meta').set('tick', String(i));
      ws.send(JSON.stringify({ type: 'update', update: Buffer.from(Y.encodeStateAsUpdate(doc)).toString('base64') }));
      await wait(45);
    }

    const filePath = path.join(dataDir, 'continuous-room.yjs');
    expect(fs.existsSync(filePath)).toBe(true);
    expect(fs.statSync(filePath).size).toBeGreaterThan(0);

    ws.close();
  });

  it('rejects cross-origin WebSocket upgrades with 403 while allowing loopback and matching origins, and sets HTTP security/cache headers', async () => {
    const dataDir = makeTempDir();
    const distDir = makeTempDir();
    fs.mkdirSync(path.join(distDir, 'assets'), { recursive: true });
    fs.writeFileSync(path.join(distDir, 'index.html'), '<!doctype html><html><body>App</body></html>');
    fs.writeFileSync(path.join(distDir, 'assets', 'app-abc123.js'), 'console.log("ok");');

    const srv = createCollabServer({ dataDir, distDir });
    activeServers.push(srv);
    const addr = (await srv.start(0, '127.0.0.1')) as { port: number };
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws/origin-room`;

    // Cross-origin upgrade from evil.example must be rejected with 403
    const evilAttempt = new Promise<number | Error>((resolve) => {
      const ws = new WebSocket(wsUrl, { origin: 'https://evil.example' });
      ws.once('unexpected-response', (_req: unknown, res: { statusCode?: number; resume?: () => void }) => {
        res.resume?.();
        ws.terminate();
        resolve(res.statusCode ?? 0);
      });
      ws.once('error', (err: Error) => {
        resolve(err);
      });
      ws.once('open', () => {
        ws.close();
        resolve(200);
      });
    });
    const evilResult = await evilAttempt;
    if (typeof evilResult === 'number') {
      expect(evilResult).toBe(403);
    } else {
      expect(evilResult).toBeInstanceOf(Error);
    }

    // Loopback cross-port origin (e.g. Vite dev server localhost:5173 -> 127.0.0.1:port) succeeds
    const loopbackClient = await connectWs(wsUrl, { origin: 'http://localhost:5173' });
    expect(loopbackClient.firstMessage.type).toBe('sync');
    loopbackClient.ws.close();

    // Matching host origin succeeds
    const sameHostClient = await connectWs(wsUrl, { origin: `http://127.0.0.1:${addr.port}` });
    expect(sameHostClient.firstMessage.type).toBe('sync');
    sameHostClient.ws.close();

    // Verify HTTP security headers and Cache-Control for index.html vs assets/
    const htmlRes = await fetch(`http://127.0.0.1:${addr.port}/`);
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(htmlRes.headers.get('x-frame-options')).toBe('DENY');
    expect(htmlRes.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
    expect(htmlRes.headers.get('cache-control')).toBe('no-cache');

    const assetRes = await fetch(`http://127.0.0.1:${addr.port}/assets/app-abc123.js`);
    expect(assetRes.status).toBe(200);
    expect(assetRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(assetRes.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
  });

  it('promotes the remaining peer via host succession on disconnect and restores original host via claim-host', async () => {
    const dataDir = makeTempDir();
    const srv = createCollabServer({ dataDir });
    activeServers.push(srv);
    const addr = (await srv.start(0, '127.0.0.1')) as { port: number };
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws/succession-room`;

    const host1 = await connectWs(wsUrl);
    expect(host1.firstMessage.type).toBe('sync');
    expect(host1.firstMessage.isHost).toBe(true);
    const originalHostToken = host1.firstMessage.hostToken;
    expect(typeof originalHostToken).toBe('string');
    expect(originalHostToken.length).toBeGreaterThan(10);

    const peer2 = await connectWs(wsUrl);
    expect(peer2.firstMessage.type).toBe('sync');
    expect(peer2.firstMessage.isHost).toBe(false);
    expect(peer2.firstMessage.hostClientId).toBe(host1.firstMessage.clientId);
    const peer2Id = peer2.firstMessage.clientId;

    const peer2Promoted = new Promise<any>((resolve) => {
      peer2.ws.on('message', (raw: unknown) => {
        const msg = JSON.parse(String(raw));
        if (msg.type === 'host-changed') resolve(msg);
      });
    });

    // Original host disconnects; peer2 should be promoted automatically
    host1.ws.close();
    const promotedMsg = await peer2Promoted;
    expect(promotedMsg.hostClientId).toBe(peer2Id);

    // Original host reconnects without ?hostToken in URL and claims host via message
    const hostRejoined = await connectWs(wsUrl);
    const rejoinedId = hostRejoined.firstMessage.clientId;
    expect(hostRejoined.firstMessage.isHost).toBe(false);
    expect(hostRejoined.firstMessage.hostClientId).toBe(peer2Id);

    const hostClaimedOnRejoined = new Promise<any>((resolve) => {
      hostRejoined.ws.on('message', (raw: unknown) => {
        const msg = JSON.parse(String(raw));
        if (msg.type === 'host-changed') resolve(msg);
      });
    });
    const hostClaimedOnPeer2 = new Promise<any>((resolve) => {
      peer2.ws.on('message', (raw: unknown) => {
        const msg = JSON.parse(String(raw));
        if (msg.type === 'host-changed' && msg.hostClientId === rejoinedId) resolve(msg);
      });
    });

    hostRejoined.ws.send(JSON.stringify({ type: 'claim-host', hostToken: originalHostToken }));

    const [claimedA, claimedB] = await Promise.all([hostClaimedOnRejoined, hostClaimedOnPeer2]);
    expect(claimedA.hostClientId).toBe(rejoinedId);
    expect(claimedB.hostClientId).toBe(rejoinedId);

    peer2.ws.close();
    hostRejoined.ws.close();
  });

  it('recovers from rate-limited update bursts via resync-needed without permanent CRDT divergence', async () => {
    const dataDir = makeTempDir();
    const srv = createCollabServer({ dataDir, maxUpdatesPerSec: 3 });
    activeServers.push(srv);
    const addr = (await srv.start(0, '127.0.0.1')) as { port: number };
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws/rate-resync-room`;

    const c1 = await connectWs(wsUrl);
    const c2 = await connectWs(wsUrl);

    const doc1 = new Y.Doc();
    const doc2 = new Y.Doc();

    let resyncCount = 0;

    c1.ws.on('message', (raw: unknown) => {
      const msg = JSON.parse(String(raw));
      if (msg.type === 'resync-needed' && typeof msg.update === 'string') {
        resyncCount += 1;
        Y.applyUpdate(doc1, new Uint8Array(Buffer.from(msg.update, 'base64')), 'remote');
        setTimeout(() => {
          if (c1.ws.readyState === WebSocket.OPEN) {
            c1.ws.send(
              JSON.stringify({
                type: 'update',
                update: Buffer.from(Y.encodeStateAsUpdate(doc1)).toString('base64'),
              })
            );
          }
        }, 100);
      }
    });

    c2.ws.on('message', (raw: unknown) => {
      const msg = JSON.parse(String(raw));
      if (msg.type === 'update' && typeof msg.update === 'string') {
        Y.applyUpdate(doc2, new Uint8Array(Buffer.from(msg.update, 'base64')), 'remote');
      }
    });

    // Send 10 incremental updates in a single burst (exceeding maxUpdatesPerSec: 3)
    for (let i = 0; i < 10; i++) {
      let delta: Uint8Array | null = null;
      const onUpdate = (u: Uint8Array) => {
        delta = u;
      };
      doc1.on('update', onUpdate);
      doc1.getMap('entries').set(`k${i}`, `val-${i}`);
      doc1.off('update', onUpdate);

      c1.ws.send(
        JSON.stringify({
          type: 'update',
          update: Buffer.from(delta!).toString('base64'),
        })
      );
    }

    // Wait for resync-needed + 100ms client reconciliation round-trip
    await wait(250);

    // Only 1 resync-needed notification should have been emitted in the rate window
    expect(resyncCount).toBe(1);

    // Verify zero CRDT divergence across c1, c2, and server room.doc
    const serverDoc = srv.rooms.get('rate-resync-room').doc as Y.Doc;
    for (let i = 0; i < 10; i++) {
      expect(serverDoc.getMap('entries').get(`k${i}`)).toBe(`val-${i}`);
      expect(doc2.getMap('entries').get(`k${i}`)).toBe(`val-${i}`);
    }

    c1.ws.close();
    c2.ws.close();
  });

  it('enforces maxDocBytes room document size limit and explicit allowedOrigins', async () => {
    const dataDir = makeTempDir();
    const srv = createCollabServer({
      dataDir,
      maxDocBytes: 600,
      allowedOrigins: 'https://studio.cardo.example',
    });
    activeServers.push(srv);
    const addr = (await srv.start(0, '127.0.0.1')) as { port: number };
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws/doc-limit-room`;

    // Non-matching origin rejected when allowedOrigins is configured
    const denied = await new Promise<number | Error>((resolve) => {
      const ws = new WebSocket(wsUrl, { origin: 'http://localhost:5173' });
      ws.once('unexpected-response', (_req: unknown, res: { statusCode?: number; resume?: () => void }) => {
        res.resume?.();
        ws.terminate();
        resolve(res.statusCode ?? 0);
      });
      ws.once('error', (err: Error) => resolve(err));
    });
    if (typeof denied === 'number') {
      expect(denied).toBe(403);
    } else {
      expect(denied).toBeInstanceOf(Error);
    }

    // Explicitly allowed origin succeeds
    const client = await connectWs(wsUrl, { origin: 'https://studio.cardo.example' });
    expect(client.firstMessage.type).toBe('sync');

    // Small update within maxDocBytes is accepted
    const smallDoc = new Y.Doc();
    smallDoc.getMap('meta').set('ok', 'yes');
    client.ws.send(
      JSON.stringify({
        type: 'update',
        update: Buffer.from(Y.encodeStateAsUpdate(smallDoc)).toString('base64'),
      })
    );
    await wait(40);
    const serverDoc = srv.rooms.get('doc-limit-room').doc as Y.Doc;
    expect(serverDoc.getMap('meta').get('ok')).toBe('yes');

    // Oversized update exceeding maxDocBytes (600 bytes) is rejected
    const hugeDoc = new Y.Doc();
    hugeDoc.getMap('meta').set('huge', 'X'.repeat(2000));
    client.ws.send(
      JSON.stringify({
        type: 'update',
        update: Buffer.from(Y.encodeStateAsUpdate(hugeDoc)).toString('base64'),
      })
    );
    await wait(40);
    expect(serverDoc.getMap('meta').get('huge')).toBeUndefined();

    client.ws.close();
  });
});

describe('useProjectStore.applyRemoteProject debounced persistence', () => {
  it('updates Zustand state immediately and avoids throwing when called rapidly', () => {
    const base = createSampleProject();
    for (let i = 0; i < 10; i++) {
      const next = {
        ...base,
        metadata: { ...base.metadata, name: `Synced v${i}` },
      };
      useProjectStore.getState().applyRemoteProject(next, { skipClone: true });
    }
    expect(useProjectStore.getState().project.metadata.name).toBe('Synced v9');
    expect(useProjectStore.getState().isPersisted).toBe(true);
    useProjectStore.getState().flushRemotePersistence();
  });
});
