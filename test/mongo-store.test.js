// The MongoDB storage with the real `mongodb` package, over a real connection to a pretend server (test/helpers/fake-mongo.js). It is there to notice when
// an update of that package no longer works the way server/db/mongo-store.js uses it; `npm run check-storage` is the check against a real MongoDB.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { MongoStore } from '../server/db/mongo-store.js';
import { openRemoteDatabase } from '../server/db/remote.js';
import { startFakeMongo } from './helpers/fake-mongo.js';

const A = '111111111111111111';
const B = '222222222222222222';

describe('MongoDB storage', () => {
  let mongo;
  before(async () => { mongo = await startFakeMongo(); });
  after(() => mongo.stop());

  it('writes, reads, replaces, lists and deletes documents, each server on its own', async () => {
    const store = await MongoStore.connect({ uri: mongo.uri, dbName: 'store' });
    try {
      await store.put('flows', 'f1', { id: 'f1', guildId: A, name: 'One', graph: { nodes: [{ id: 'n', data: { on: true, n: 1.5, none: null } }] } });
      await store.put('flows', 'f1', { id: 'f1', guildId: B, name: 'Other server' });
      assert.deepEqual(await store.get('flows', 'f1', { guildId: A }), { id: 'f1', guildId: A, name: 'One', graph: { nodes: [{ id: 'n', data: { on: true, n: 1.5, none: null } }] } }, 'what went in comes out, without MongoDB’s own _id');
      await store.put('flows', 'f1', { id: 'f1', guildId: A, name: 'Renamed' });
      await store.put('flows', 'f2', { id: 'f2', guildId: A, name: 'Two' });
      assert.deepEqual((await store.find('flows', { eq: { guildId: A }, order: [{ field: 'name', dir: 'desc' }] })).map((d) => d.name), ['Two', 'Renamed']);
      assert.equal(await store.delete('flows', 'f1', { guildId: A }), true);
      assert.equal(await store.delete('flows', 'f1', { guildId: A }), false);
      assert.equal(await store.get('flows', 'f1', { guildId: A }), null);
      assert.equal((await store.get('flows', 'f1', { guildId: B })).name, 'Other server');
    } finally { await store.close(); }
  });

  it('reads back more documents than MongoDB sends in its first answer', async () => {
    const store = await MongoStore.connect({ uri: mongo.uri, dbName: 'store' });
    try {
      for (let i = 0; i < 150; i += 1) await store.put('vars', `v${i}`, { id: `v${i}`, guildId: A, value: i });
      assert.equal((await store.find('vars', { eq: { guildId: A } })).length, 150);
    } finally { await store.close(); }
  });

  it('refuses a second page at the same address with the error code the bot looks for', async () => {
    const store = await MongoStore.connect({ uri: mongo.uri, dbName: 'store' });
    try {
      await store.put('pages', 'p1', { id: 'p1', guildId: A, slug: 'rules' });
      await store.put('pages', 'p1', { id: 'p1', guildId: A, slug: 'rules', title: 'Saved again' });
      await assert.rejects(store.put('pages', 'p2', { id: 'p2', guildId: A, slug: 'rules' }), (err) => err.code === 11000);
      await store.put('pages', 'p2', { id: 'p2', guildId: B, slug: 'rules' });
    } finally { await store.close(); }
  });

  it('works for the whole bot, through the worker thread', () => {
    const db = openRemoteDatabase({ driver: 'mongodb', uri: mongo.uri, dbName: 'bot', timeoutMs: 10_000 });
    try {
      const flow = db.createFlow({ guildId: A, name: 'Hello', graph: { nodes: [], edges: [] } });
      assert.equal(db.getFlow(A, flow.id).name, 'Hello');
      db.setWatch(A, flow.id, 't', { baselined: true, seen: ['x'] });
      assert.deepEqual(db.getWatch(A, flow.id, 't'), { baselined: true, seen: ['x'] });
    } finally { db.close(); }
  });

  it('passes `npm run check-storage`', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flowbot-mongo-'));
    try {
      const script = fileURLToPath(new URL('../scripts/check-storage.js', import.meta.url));
      const r = spawnSync(process.execPath, ['--no-warnings=ExperimentalWarning', script], { cwd: dir, encoding: 'utf8', timeout: 30_000, env: { PATH: process.env.PATH, HOME: dir, MONGODB_URI: mongo.uri } });
      assert.equal(r.status, 0, r.stdout + r.stderr);
      assert.match(r.stdout, /All good/);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  });
});
