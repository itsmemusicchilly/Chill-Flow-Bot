// Daily backups made by the bot itself (BACKUP_DAILY=true), for hosts where cron or Task Scheduler is not handy (Docker, a panel).
// It is the same copy `npm run backup` makes: the database, the uploaded pictures and the saved transcripts, newest N kept.
// Once an hour the bot looks at the newest backup folder and makes a new one when that is about a day old, so a restart neither
// skips a day nor makes an extra one. A backup on the same disk does not survive the disk: copy the folder elsewhere now and then.
import fs from 'node:fs';
import { NothingToBackUp, runBackup } from '../scripts/backup.js';

const HOUR_MS = 3600_000;
const DAY_MS = 24 * HOUR_MS;
/** A backup is due when the newest is this old: a little under a day, so hourly checks do not drift later every day. */
export const DUE_AFTER_MS = DAY_MS - HOUR_MS / 2;
const STAMP = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})$/;

/** When the newest backup in `outDir` was made (from its folder name, which is in UTC), or null when there is none. */
export function newestBackupAt(outDir) {
  let newest = null;
  let entries;
  try { entries = fs.readdirSync(outDir, { withFileTypes: true }); } catch { return null; }
  for (const e of entries) {
    const m = e.isDirectory() && STAMP.exec(e.name);
    if (!m) continue;
    const at = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
    if (newest === null || at > newest) newest = at;
  }
  return newest;
}

/**
 * @param {{dataDir: string, outDir: string, keep: number, includeDatabase: boolean, logger: {log: Function},
 *          now?: () => number, every?: number, firstAfter?: number, backup?: Function}} o
 *   `backup` is runBackup (a stand-in in tests). The first check is `firstAfter` ms after start, then one every `every` ms.
 * @returns {{check: () => object|null, stop: () => void}}
 */
export function startDailyBackups({ dataDir, outDir, keep, includeDatabase, logger, now = () => Date.now(), every = HOUR_MS, firstAfter = 5 * 60_000, backup = runBackup }) {
  let nothingSaid = false;
  function check() {
    const t = now();
    const newest = newestBackupAt(outDir);
    if (newest !== null && t - newest < DUE_AFTER_MS) return null;
    try {
      const result = backup({ dataDir, outDir, keep, includeDatabase, now: new Date(t) });
      const removed = result.removed.length ? `; removed ${result.removed.length} older` : '';
      logger.log(null, 'info', `Daily backup saved: ${result.folder} (${result.copied.join(', ')}${removed})`);
      return result;
    } catch (err) {
      if (err instanceof NothingToBackUp) {
        if (!nothingSaid) logger.log(null, 'info', 'Daily backup: nothing on this machine to copy yet (the bot\'s data is in the cloud database).');
        nothingSaid = true;
        return null;
      }
      logger.log(null, 'error', `Daily backup failed: ${err?.message || err}`);
      return null;
    }
  }
  const first = setTimeout(() => { check(); }, firstAfter);
  const timer = setInterval(() => { check(); }, every);
  first.unref?.();
  timer.unref?.();
  return { check, stop() { clearTimeout(first); clearInterval(timer); } };
}
