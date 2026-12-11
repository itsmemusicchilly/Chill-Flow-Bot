import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Database } from '../server/db.js';
import { DocumentDatabase } from '../server/db/document.js';
import { MemoryStore } from '../server/db/memory-store.js';
import { Cooldowns } from '../server/engine/cooldowns.js';

describe('cooldowns', () => {
  it('without a database, keep each cooldown in memory', () => {
    let t = 1_000;
    const c = new Cooldowns({ now: () => t });
    assert.equal(c.take('g', 'k', 60_000), 0);
    assert.equal(c.take('g', 'k', 60_000), 60_000);
    t += 59_000;
    assert.equal(c.take('g', 'k', 60_000), 1_000);
    assert.equal(c.take('other', 'k', 60_000), 0, 'another server has its own');
    t += 1_000;
    assert.equal(c.take('g', 'k', 60_000), 0, 'ended');
  });

  it('with the local database, still hold after the bot restarts', () => {
    const db = new Database(':memory:');
    let t = 1_000;
    const before = new Cooldowns({ db, now: () => t });
    assert.equal(before.take('g', 'flow|node|user|1', 60_000), 0);
    t += 10_000;
    const after = new Cooldowns({ db, now: () => t }); // a restart: nothing in memory
    assert.equal(after.take('g', 'flow|node|user|1', 60_000), 50_000);
    assert.equal(after.take('g', 'flow|node|user|2', 60_000), 0, 'another person is not blocked');
    t += 50_000;
    assert.equal(new Cooldowns({ db, now: () => t }).take('g', 'flow|node|user|1', 60_000), 0, 'ended while the bot was off');
    db.close();
  });

  it('prune and clear remove ended and all cooldowns from the database', () => {
    const db = new Database(':memory:');
    let t = 1_000;
    const c = new Cooldowns({ db, now: () => t });
    c.take('g', 'short', 1_000);
    c.take('g', 'long', 60_000);
    t += 2_000;
    assert.equal(c.prune(), 1);
    assert.equal(db.getCooldown('g', 'long', t) > t, true);
    c.clear();
    assert.equal(db.getCooldown('g', 'long', t), undefined);
    assert.equal(c.take('g', 'long', 60_000), 0);
    db.close();
  });

  it('a database that fails does not stop the flow: the cooldown is still kept in memory', () => {
    const broken = { getCooldown() { throw new Error('offline'); }, setCooldown() { throw new Error('offline'); } };
    const lines = [];
    const c = new Cooldowns({ db: broken, now: () => 5, logger: { log: (...a) => lines.push(a) } });
    assert.equal(c.take('g', 'k', 1_000), 0);
    assert.equal(lines.length, 2);
    assert.equal(lines[0][1], 'warn');
  });
});

describe('cooldowns in the cloud database layout', () => {
  it('store, read, keep apart per server and prune like the local database', async () => {
    const db = new DocumentDatabase(new MemoryStore());
    await db.setCooldown('g1', 'a|b', 5_000);
    await db.setCooldown('g2', 'a|b', 9_000);
    assert.equal(await db.getCooldown('g1', 'a|b', 1_000), 5_000);
    assert.equal(await db.getCooldown('g1', 'a|b', 5_000), undefined, 'ended');
    assert.equal(await db.getCooldown('g1', 'missing', 1_000), undefined);
    assert.equal(await db.pruneCooldowns(6_000), 1);
    assert.equal(await db.getCooldown('g2', 'a|b', 1_000), 9_000);
    assert.equal(await db.getCooldown('g1', 'a|b', 0), undefined);
  });
});
