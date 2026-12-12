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

function connectWs(url: string): Promise<{ ws: any; firstMessage: any }> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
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
