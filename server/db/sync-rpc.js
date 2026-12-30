// The rest of the bot calls the database synchronously. MongoDB, Firestore and D1 answer over the network,
// so those calls run in a worker thread and this side waits for the reply. One call at a time: the bot thread
// is blocked until it returns, which is also why a second call cannot overlap the first.
//
// A call that gets no answer in time does not stop the database for good: that worker is thrown away and the
// next call starts a fresh one (and opens the database again). Right after a failure, calls fail at once for a
// few seconds instead of each waiting the whole time out, so an outage of the cloud database slows the bot
// down for one call, not for every call.
import { Worker } from 'node:worker_threads';
import { ConfigError } from '../config.js';
import { FlowError } from '../engine/errors.js';
import { decode, encode } from './codec.js';
import { SlugTakenError } from './errors.js';

const HEADER = 16;
const MAX = 16 * 1024 * 1024;
/** How long one database call may take before its worker is replaced (DB_TIMEOUT_SECONDS). */
export const DEFAULT_TIMEOUT_MS = 10_000;
/** Opening the database (the `init` call) may take longer: a cloud database that was asleep can be slow to wake. */
export const INIT_TIMEOUT_MS = 30_000;
/** After a failure, calls fail at once for this long before a fresh worker is tried. */
export const RESTART_PAUSE_MS = 5_000;
/**
 * The only Node options the worker is started with: which warnings to show. A worker refuses to start when it is handed an option that belongs to
 * the whole process (--max-old-space-size, and the long list Node 26 puts in process.execArgv under `node --test`).
 */
const WARNING_FLAG = /^--(no-|disable-|trace-)?warnings?(=|$)/;

/**
 * @param {URL} workerUrl  a module that calls serve() from ./rpc-serve.js
 * @param {{timeoutMs?: number, initTimeoutMs?: number, restartPauseMs?: number, init?: any[]|null,
 *          now?: () => number, log?: {warn: Function}}} [options]
 *   `init`: the arguments of the `init` call every new worker gets before anything else (null: no init call).
 */
export function startSyncRpc(workerUrl, options = {}) {
  const {
    timeoutMs = DEFAULT_TIMEOUT_MS, initTimeoutMs = Math.max(INIT_TIMEOUT_MS, timeoutMs), restartPauseMs = RESTART_PAUSE_MS,
    init = null, now = Date.now, log = console,
  } = options;
  let current = null; // { worker, state, bytes, dead }
  let closed = false;
  let failedAt = 0;
  let starts = 0;

  function spawn() {
    const sab = new SharedArrayBuffer(HEADER + MAX); // a new buffer each time: a worker that was given up on may still write into its old one
    const w = { state: new Int32Array(sab, 0, 4), bytes: new Uint8Array(sab), dead: null };
    w.worker = new Worker(workerUrl, {
      workerData: { sab },
      execArgv: process.execArgv.filter((arg) => WARNING_FLAG.test(arg)),
    });
    w.worker.on('error', (err) => { if (!w.dead) w.dead = err; });
    w.worker.on('exit', (code) => { if (!w.dead && code !== 0) w.dead = new Error(`The database worker stopped (${code}).`); });
    return w;
  }

  function fail(w, err) {
    w.dead = err;
    failedAt = now();
    w.worker.terminate().catch(() => {});
    return err;
  }

  function send(w, method, args, wait) {
    const payload = Buffer.from(JSON.stringify({ method, args: encode(args) }));
    if (payload.length > MAX) throw new Error('The database request is too large.');
    const { state, bytes } = w;
    bytes.set(payload, HEADER);
    Atomics.store(state, 1, payload.length);
    Atomics.store(state, 0, 1);
    Atomics.notify(state, 0);
    const waited = Atomics.wait(state, 0, 1, wait);
    if (Atomics.load(state, 0) !== 2) {
      throw fail(w, new Error(waited === 'timed-out'
        ? `The database took too long on ${method} (over ${Math.round(wait / 1000)} seconds). The connection will be opened again.`
        : 'The database worker stopped. The connection will be opened again.'));
    }
    const length = Atomics.load(state, 1);
    const response = JSON.parse(Buffer.from(bytes.subarray(HEADER, HEADER + length)).toString());
    bytes.fill(0, HEADER, HEADER + length);
    Atomics.store(state, 0, 0);
    Atomics.notify(state, 0);
    if (response.error) throw revive(response.error);
    return decode(response.value);
  }

  /** The live worker, starting a fresh one (and opening the database in it) when there is none. */
  function ready() {
    if (closed) throw new Error('The database is closed.');
    if (current && !current.dead) return current;
    if (current && now() - failedAt < restartPauseMs) {
      throw new Error(`The database is not answering (${current.dead.message}) Trying again in a few seconds.`);
    }
    if (current) log.warn?.(`Database: opening a fresh connection after a failure (${current.dead.message})`);
    const w = spawn();
    current = w;
    starts += 1;
    if (init) {
      try { send(w, 'init', init, initTimeoutMs); } catch (err) {
        if (!w.dead) fail(w, err); // a refused init (a wrong password, say) leaves no usable worker either
        throw err;
      }
    }
    return w;
  }

  function call(method, args) {
    return send(ready(), method, args, timeoutMs);
  }

  return {
    call,
    /** Starts the first worker (and opens the database), so a wrong setting is reported when the bot starts. */
    start() { ready(); },
    /** How many workers have been started (for tests and logs). */
    get starts() { return starts; },
    close() {
      if (closed) return;
      if (current && !current.dead) { try { send(current, 'close', [], timeoutMs); } catch { /* already stopping */ } }
      current?.worker.terminate().catch(() => {});
      closed = true;
    },
  };
}

function revive(error) {
  if (error.name === 'FlowError') return new FlowError(error.message);
  if (error.name === 'SlugTakenError') return new SlugTakenError(error.message);
  if (error.name === 'ConfigError') return new ConfigError(error.message);
  const err = new Error(error.message);
  err.name = error.name || 'Error';
  return err;
}
