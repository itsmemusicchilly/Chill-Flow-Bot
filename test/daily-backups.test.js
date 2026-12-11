import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { Database } from '../server/db.js';
import { DUE_AFTER_MS, newestBackupAt, startDailyBackups } from '../server/backups.js';
import { ConfigError, loadConfig } from '../server/config.js';
import { NothingToBackUp } from '../scripts/backup.js';

const HOUR = 3600_000;

describe('daily backups made by the bot', () => {
  let dir; let db; let lines; let jobs;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'flowbot-daily-'));
    db = new Database(path.join(dir, 'flowbot.sqlite'));
    db.createFlow({ guildId: '111', name: 'Welcome', graph: { nodes: [], edges: [] } });
    lines = [];
    jobs = [];
  });
  afterEach(() => { for (const j of jobs) j.stop(); db.close(); fs.rmSync(dir, { recursive: true, force: true }); });

  const logger = { log: (guildId, level, message) => lines.push({ level, message }) };
  const start = (o) => { const j = startDailyBackups({ dataDir: dir, outDir: path.join(dir, 'backups'), keep: 2, includeDatabase: true, logger, firstAfter: 1e9, every: 1e9, ...o }); jobs.push(j); return j; };

  it('makes a backup when there is none, then waits about a day for the next', () => {
    let t = Date.UTC(2026, 11, 1, 3, 0, 0);
    const job = start({ now: () => t });
    const first = job.check();
    assert.ok(first && fs.existsSync(path.join(first.folder, 'flowbot.sqlite')));
    assert.equal(newestBackupAt(path.join(dir, 'backups')), t);
    t += HOUR;
    assert.equal(job.check(), null, 'an hour later: not due');
    t += DUE_AFTER_MS - HOUR;
    assert.ok(job.check(), 'about a day later: due');
    assert.match(lines.at(-1).message, /Daily backup saved/);
  });

  it('after a restart, goes by the newest backup folder, and keeps only the newest N', () => {
    let t = Date.UTC(2026, 11, 1, 3, 0, 0);
    start({ now: () => t }).check();
    t += 2 * HOUR;
    assert.equal(start({ now: () => t }).check(), null, 'a restart soon after does not make another');
    for (let day = 1; day <= 3; day += 1) { t += 24 * HOUR; start({ now: () => t }).check(); }
    const kept = fs.readdirSync(path.join(dir, 'backups'));
    assert.equal(kept.length, 2);
  });

  it('logs a failure instead of stopping the bot, and says once when there is nothing to copy', () => {
    const job = start({ backup: () => { throw new Error('disk full'); } });
    assert.equal(job.check(), null);
    assert.equal(lines[0].level, 'error');
    assert.match(lines[0].message, /disk full/);
    const cloud = start({ backup: () => { throw new NothingToBackUp('none'); } });
    cloud.check();
    cloud.check();
    assert.equal(lines.filter((l) => /nothing on this machine/.test(l.message)).length, 1);
  });

  it('reads a missing backup folder as no backup yet', () => {
    assert.equal(newestBackupAt(path.join(dir, 'nope')), null);
  });
});

describe('the BACKUP_* settings', () => {
  const base = { DISCORD_TOKEN: 't', DISCORD_CLIENT_ID: '1', DISCORD_CLIENT_SECRET: 's' };
  it('are off with 7 kept unless set', () => {
    assert.deepEqual(loadConfig(base).backup, { daily: false, keep: 7, dir: '' });
    assert.deepEqual(loadConfig({ ...base, BACKUP_DAILY: 'true', BACKUP_KEEP: '14', BACKUP_DIR: '/mnt/disk' }).backup, { daily: true, keep: 14, dir: '/mnt/disk' });
  });
  it('refuses a BACKUP_KEEP that is not 1 to 365', () => {
    for (const bad of ['0', '366', 'many']) assert.throws(() => loadConfig({ ...base, BACKUP_KEEP: bad }), ConfigError);
  });
});
