// A tiny pretend MongoDB server for test/mongo-store.test.js: it speaks MongoDB's real network protocol, so the real `mongodb` package connects to it,
// but knows only the commands server/db/mongo-store.js uses and keeps everything in memory. It runs in a worker thread, because the bot thread
// stands still while it waits for a cloud database. `startFakeMongo()` → { uri, stop() }.
import net from 'node:net';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { BSON } from 'mongodb';

const OP_REPLY = 1;
const OP_QUERY = 2004; // only used by drivers for the very first hello
const OP_MSG = 2013;

const FIRST_BATCH = 101; // like the real server: the rest of a longer answer has to be asked for

const cursors = new Map(); // cursor id → the documents still to be fetched
const collections = new Map(); // name → { docs: Map<_id, doc>, unique: string[][] }
const collection = (name) => { if (!collections.has(name)) collections.set(name, { docs: new Map(), unique: [] }); return collections.get(name); };
const matches = (doc, filter) => Object.entries(filter ?? {}).every(([k, v]) => doc[k] === v);

function run(cmd) {
  const name = Object.keys(cmd)[0];
  const c = typeof cmd[name] === 'string' ? collection(cmd[name]) : null;
  switch (name.toLowerCase()) {
    case 'hello': case 'ismaster':
      return { isWritablePrimary: true, ismaster: true, helloOk: true, maxBsonObjectSize: 16777216, maxMessageSizeBytes: 48000000, maxWriteBatchSize: 100000, localTime: new Date(), logicalSessionTimeoutMinutes: 30, minWireVersion: 0, maxWireVersion: 25, readOnly: false };
    case 'ping': case 'endsessions': return {};
    case 'createindexes':
      for (const i of cmd.indexes) if (i.unique) c.unique.push(Object.keys(i.key));
      return {};
    case 'find': {
      const found = [...c.docs.values()].filter((d) => matches(d, cmd.filter));
      const size = cmd.limit ? Math.abs(cmd.limit) : FIRST_BATCH;
      const rest = cmd.limit ? [] : found.slice(size);
      if (rest.length) cursors.set(cursors.size + 1, rest);
      return { cursor: { id: BSON.Long.fromNumber(rest.length ? cursors.size : 0), ns: `test.${cmd.find}`, firstBatch: found.slice(0, size) } };
    }
    case 'getmore': return { cursor: { id: BSON.Long.ZERO, ns: `test.${cmd.collection}`, nextBatch: cursors.get(Number(cmd.getMore)) } };
    case 'update': {
      const { q, u, upsert } = cmd.updates[0];
      const old = [...c.docs.values()].find((d) => matches(d, q));
      if (!old && !upsert) return { n: 0, nModified: 0 };
      const doc = { ...u, _id: old?._id ?? u._id ?? q._id };
      const clash = c.unique.find((keys) => [...c.docs.values()].some((d) => d._id !== doc._id && keys.every((k) => d[k] === doc[k])));
      if (clash) return { n: 0, nModified: 0, writeErrors: [{ index: 0, code: 11000, errmsg: `E11000 duplicate key error collection: test.${cmd.update} index: ${clash.join('_')}` }] };
      c.docs.set(doc._id, doc);
      return old ? { n: 1, nModified: 1 } : { n: 1, nModified: 0, upserted: [{ index: 0, _id: doc._id }] };
    }
    case 'delete': {
      const gone = [...c.docs.values()].find((d) => matches(d, cmd.deletes[0].q));
      if (gone) c.docs.delete(gone._id);
      return { n: gone ? 1 : 0 };
    }
    default: return { ok: 0, code: 59, codeName: 'CommandNotFound', errmsg: `no such command: '${name}'` };
  }
}

/** The command inside one network message: its body, plus any lists the driver sends as separate sections. */
function readCommand(msg, opCode) {
  if (opCode === OP_QUERY) { const at = msg.indexOf(0, 20) + 1 + 8; return BSON.deserialize(msg.subarray(at, at + msg.readInt32LE(at))); }
  let cmd = {};
  const lists = {};
  for (let at = 20; at < msg.length;) {
    const kind = msg[at]; at += 1;
    const size = msg.readInt32LE(at);
    if (kind === 0) cmd = BSON.deserialize(msg.subarray(at, at + size));
    else {
      const nameEnd = msg.indexOf(0, at + 4);
      const list = lists[msg.toString('utf8', at + 4, nameEnd)] = [];
      for (let p = nameEnd + 1; p < at + size; p += msg.readInt32LE(p)) list.push(BSON.deserialize(msg.subarray(p, p + msg.readInt32LE(p))));
    }
    at += size;
  }
  return { ...cmd, ...lists };
}

function answer(msg) {
  const opCode = msg.readInt32LE(12);
  const body = Buffer.from(BSON.serialize({ ok: 1, ...run(readCommand(msg, opCode)) }));
  const extra = Buffer.alloc(opCode === OP_QUERY ? 20 : 5); // OP_REPLY: flags, cursor id, start, count; OP_MSG: flags, then “one body follows”
  if (opCode === OP_QUERY) extra.writeInt32LE(1, 16);
  const head = Buffer.alloc(16);
  head.writeInt32LE(16 + extra.length + body.length, 0);
  head.writeInt32LE(msg.readInt32LE(4), 8);
  head.writeInt32LE(opCode === OP_QUERY ? OP_REPLY : OP_MSG, 12);
  return Buffer.concat([head, extra, body]);
}

if (!isMainThread && parentPort) {
  const server = net.createServer((socket) => {
    let pending = Buffer.alloc(0);
    socket.on('error', () => {});
    socket.on('data', (chunk) => {
      pending = Buffer.concat([pending, chunk]);
      while (pending.length >= 4 && pending.length >= pending.readInt32LE(0)) {
        const size = pending.readInt32LE(0);
        socket.write(answer(pending.subarray(0, size)));
        pending = pending.subarray(size);
      }
    });
  });
  server.listen(0, '127.0.0.1', () => parentPort.postMessage(server.address().port));
}

export async function startFakeMongo() {
  const worker = new Worker(new URL(import.meta.url));
  const port = await new Promise((resolve, reject) => { worker.once('message', resolve); worker.once('error', reject); });
  return { uri: `mongodb://127.0.0.1:${port}/`, stop: () => worker.terminate() };
}
