import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { describe, it } from 'node:test';
import { startSyncRpc } from '../server/db/sync-rpc.js';
import { dbTimeoutOf, loadConfig, ConfigError } from '../server/config.js';

const WORKER = new URL('./helpers/rpc-worker.js', import.meta.url);
const quiet = { warn() {} };

function rpc(options = {}) {
  let time = 1_000;
  const clock = { now: () => time, advance: (ms) => { time += ms; } };
  const r = startSyncRpc(WORKER, { timeoutMs: 300, initTimeoutMs: 2_000, restartPauseMs: 5_000, init: [{ name: 'db' }], now: clock.now, log: quiet, ...options });
  return { r, clock };
}

describe('the cloud database bridge after a failure', () => {
  it('opens the database again in a fresh worker after a call takes too long', () => {
    const { r, clock } = rpc();
    try {
      r.start();
      const first = r.call('echo', ['a']);
      assert.equal(first.value, 'a');
      assert.deepEqual(first.opened, { name: 'db' });
      assert.throws(() => r.call('hang', []), /took too long on hang/);
      // right after the failure, calls fail at once rather than each waiting the whole time out
      const started = Date.now();
      assert.throws(() => r.call('echo', ['b']), /not answering/);
      assert.ok(Date.now() - started < 250, 'the call during the pause should not wait');
      clock.advance(5_000);
      const again = r.call('echo', ['c']);
      assert.equal(again.value, 'c');
      assert.deepEqual(again.opened, { name: 'db' }, 'the fresh worker is opened with the same settings');
      assert.notEqual(again.worker, first.worker);
      assert.equal(r.starts, 2);
    } finally { r.close(); }
  });

  it('recovers from a worker that stopped', () => {
    const { r, clock } = rpc();
    try {
      r.start();
      assert.throws(() => r.call('crash', []), /stopped|took too long/);
      clock.advance(5_000);
      assert.equal(r.call('echo', [1]).value, 1);
    } finally { r.close(); }
  });

  it('keeps errors the database raises as ordinary errors, without replacing the worker', () => {
    const { r } = rpc();
    try {
      r.start();
      assert.throws(() => r.call('nope', []), /Unknown method nope/);
      assert.equal(r.call('echo', [2]).value, 2);
      assert.equal(r.starts, 1);
    } finally { r.close(); }
  });

  it('reports a refused opening when starting, and tries again after the pause', () => {
    const { r, clock } = rpc({ init: [{ refuse: true }] });
    try {
      assert.throws(() => r.start(), /wrong password/);
      assert.throws(() => r.call('echo', [1]), /not answering/);
      clock.advance(5_000);
      assert.throws(() => r.call('echo', [1]), /wrong password/);
      assert.equal(r.starts, 2);
    } finally { r.close(); }
  });

  it('starts its worker whatever options Node itself was started with', () => {
    // options that belong to the whole process make a worker refuse to start (and Node 26 lists many of them in process.execArgv under `node --test`)
    const script = `
      import { startSyncRpc } from ${JSON.stringify(new URL('../server/db/sync-rpc.js', import.meta.url).href)};
      const r = startSyncRpc(new URL(${JSON.stringify(WORKER.href)}), { init: [{ name: 'db' }] });
      r.start();
      console.log(JSON.stringify([process.execArgv.length > 0, r.call('echo', ['a']).value]));
      r.close();`;
    const run = spawnSync(process.execPath, ['--max-old-space-size=512', '--no-warnings=ExperimentalWarning', '--input-type=module', '-e', script], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(JSON.parse(run.stdout), [true, 'a']);
  });

  it('refuses calls once closed', () => {
    const { r } = rpc();
    r.start();
    r.close();
    assert.throws(() => r.call('echo', [1]), /closed/);
  });
});

describe('the DB_TIMEOUT_SECONDS setting', () => {
  const base = { DISCORD_TOKEN: 't', DISCORD_CLIENT_ID: '1', DISCORD_CLIENT_SECRET: 's' };
  it('defaults to 10 seconds for a cloud database and is not added for the local one', () => {
    assert.equal(dbTimeoutOf({}), 10);
    assert.equal(loadConfig({ ...base, MONGODB_URI: 'mongodb://localhost/x' }).database.timeoutMs, 10_000);
    assert.equal(loadConfig({ ...base, MONGODB_URI: 'mongodb://localhost/x', DB_TIMEOUT_SECONDS: '25' }).database.timeoutMs, 25_000);
    assert.equal(loadConfig(base).database.timeoutMs, undefined);
  });
  it('refuses a value that is not 1 to 120 whole seconds', () => {
    for (const bad of ['0', '121', '2.5', 'soon']) assert.throws(() => dbTimeoutOf({ DB_TIMEOUT_SECONDS: bad }), ConfigError);
  });
});
