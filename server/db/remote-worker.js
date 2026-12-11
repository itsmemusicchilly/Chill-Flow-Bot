import { openCloudDatabase } from './open.js';
import { serve } from './rpc-serve.js';

let db = null;

await serve(async (method, args) => {
  if (method === 'init') {
    db = await openCloudDatabase(args[0]);
    return { driver: args[0].driver };
  }
  if (method === 'close') {
    await db?.close();
    db = null;
    return null;
  }
  const fn = db?.[method];
  if (typeof fn !== 'function') throw new Error(`Unknown database method ${method}.`);
  return fn.apply(db, args);
});
