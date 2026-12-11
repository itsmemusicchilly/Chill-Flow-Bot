// The worker side of server/db/sync-rpc.js: wait for a request in the shared buffer, answer it, repeat.
// `handle(method, args)` does the work and may be async; its value or error goes back to the bot thread.
import { workerData } from 'node:worker_threads';
import { decode, encode } from './codec.js';

const HEADER = 16;

export async function serve(handle) {
  const state = new Int32Array(workerData.sab, 0, 4);
  const bytes = new Uint8Array(workerData.sab);

  function read() {
    const length = Atomics.load(state, 1);
    const value = JSON.parse(Buffer.from(bytes.subarray(HEADER, HEADER + length)).toString());
    bytes.fill(0, HEADER, HEADER + length);
    return value;
  }

  function write(value) {
    const payload = Buffer.from(JSON.stringify(value));
    const room = bytes.length - HEADER;
    if (payload.length > room) {
      const err = Buffer.from(JSON.stringify({ error: { name: 'Error', message: 'The database reply is too large.' } }));
      bytes.set(err, HEADER);
      Atomics.store(state, 1, err.length);
      return;
    }
    bytes.set(payload, HEADER);
    Atomics.store(state, 1, payload.length);
  }

  for (;;) {
    while (Atomics.load(state, 0) !== 1) {
      const seen = Atomics.load(state, 0);
      if (seen === 1) break;
      Atomics.wait(state, 0, seen);
    }
    const request = read();
    let response;
    try { response = { value: encode(await handle(request.method, decode(request.args))) }; } catch (err) {
      response = { error: { name: err.name || 'Error', message: err.message || String(err) } };
    }
    write(response);
    Atomics.store(state, 0, 2);
    Atomics.notify(state, 0);
    if (request.method === 'close') break;
  }
}
