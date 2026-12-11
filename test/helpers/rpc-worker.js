// A stand-in database worker for test/sync-rpc.test.js: answers at once, never, or by stopping.
import { threadId } from 'node:worker_threads';
import { serve } from '../../server/db/rpc-serve.js';

let opened = null;

await serve(async (method, args) => {
  if (method === 'init') {
    if (args[0]?.refuse) throw new Error('wrong password');
    opened = args[0];
    return null;
  }
  if (method === 'close') return null;
  if (method === 'echo') return { value: args[0], opened, worker: threadId };
  if (method === 'hang') return new Promise(() => {}); // a cloud database that never answers
  if (method === 'crash') process.exit(3);
  throw new Error(`Unknown method ${method}.`);
});
