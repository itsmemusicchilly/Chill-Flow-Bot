import { DocumentDatabase } from './document.js';
import { startSyncRpc } from './sync-rpc.js';

/**
 * A database that looks synchronous to the rest of the bot and does its work in a worker thread.
 * `database.timeoutMs` (DB_TIMEOUT_SECONDS) is how long one call may take; a worker that misses it is replaced on the next call.
 */
export function openRemoteDatabase(database, options = {}) {
  const rpc = startSyncRpc(new URL('./remote-worker.js', import.meta.url), { timeoutMs: database.timeoutMs, ...options, init: [database] });
  try { rpc.start(); } catch (err) {
    rpc.close();
    throw err;
  }
  return new RemoteDatabase(rpc);
}

class RemoteDatabase {
  constructor(rpc) { this.rpc = rpc; }
  close() { this.rpc.close(); }
}

for (const name of Object.getOwnPropertyNames(DocumentDatabase.prototype)) {
  if (name === 'constructor' || name === 'close') continue;
  RemoteDatabase.prototype[name] = function remoteMethod(...args) { return this.rpc.call(name, args); };
}
