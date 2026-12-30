// The "New Feed Item" watcher, in the shape the Watchers service expects of every kind of watcher:
//   prepare(settings)            → { key, everyMs, label }   what to look at and how often (throws a FeedSettingError when the settings are unusable)
//   fetch(target, context)       → result | { unchanged: true }   one look at the outside world (throws an Error with a plain message)
//   evaluate(state, result, sub) → { state, fire: [{ data, label }], log: [{ level, message }] }   what is new since the last look
// `evaluate` is pure: it gets what was remembered and what was seen, and says what to remember next and which runs to start.
//
// A YouTube channel has a backup: when its feed cannot be read and the operator has set YOUTUBE_API_KEY, YouTube's API is asked instead
// (./youtube-uploads.js). Both name a video the same way, so one that was announced from one of them is not announced again from the other.
import { feedSettings } from '../../shared/feeds.js';
import { parseFeed } from './parse.js';
import { BACKUP_MINUTES, readYoutubeUploads, youtubeChannelOf } from './youtube-uploads.js';

export const MAX_PER_CHECK = 5; // more new posts than this at once: only the newest few are announced (the rest are still marked as seen)
export const MAX_SEEN = 300; // how many post ids are remembered per watched feed
const ACCEPT = 'application/atom+xml, application/rss+xml, application/feed+json, application/xml;q=0.9, text/xml;q=0.9, application/json;q=0.8, */*;q=0.5';

/** Oldest first, so a burst of posts is announced in the order they were written. */
function oldestFirst(items) {
  const times = items.map((i) => Date.parse(i.published));
  if (times.every(Number.isFinite)) return [...items].sort((a, b) => Date.parse(a.published) - Date.parse(b.published));
  return [...items].reverse(); // no dates to go by: feeds list the newest first
}

/**
 * YouTube's feed lists about 15 videos and its API 50, so a video can be unseen and still be an old one. The videos both the memory and the list
 * hold show where the old ones begin: right after a change between feed and API only what is newer than all of them is news; while the API is
 * read again and again, anything but what is older than all of them (an old video moves up when a newer one is deleted).
 */
function isNews(items, seen, sameSource) {
  const known = items.filter((i) => seen.has(i.id)).map((i) => Date.parse(i.published)).filter(Number.isFinite);
  if (!known.length) return () => true;
  const edge = sameSource ? Math.min(...known) : Math.max(...known);
  return (i) => !(Date.parse(i.published) < edge);
}

async function readFeed(target, { fetch }) {
  const headers = { accept: ACCEPT };
  if (target.meta.etag) headers['if-none-match'] = target.meta.etag;
  if (target.meta.lastModified) headers['if-modified-since'] = target.meta.lastModified;
  const res = await fetch(target.key, { headers });
  if (res.status === 304) return { unchanged: true };
  if (res.status === 404 || res.status === 410) {
    const youtube = /^https:\/\/www\.youtube\.com\//.test(target.key) ? ' If the channel ID is right, note that YouTube sometimes refuses feed requests from some hosts; the bot keeps trying.' : '';
    throw new Error(`The feed was not found at that address (${res.status}). Check the address.${youtube}`);
  }
  if (res.status === 429) throw new Error('The site says we are asking too often (429).');
  if (res.status >= 400) throw new Error(`The site answered with an error (${res.status}).`);
  const feed = parseFeed(res.text); // a FeedError says what was wrong with it
  target.meta.etag = res.headers.get('etag') ?? '';
  target.meta.lastModified = res.headers.get('last-modified') ?? '';
  return { feed };
}

export const feedAdapter = {
  type: 'trigger.feed.item',

  prepare(settings, { minMinutes }) {
    const { url, everyMs } = feedSettings(settings, { minMinutes });
    return { key: url, everyMs, label: url };
  },

  /** The feed is always tried first, so the bot goes back to it by itself when it works again. */
  async fetch(target, context) {
    try { return await readFeed(target, context); } catch (err) {
      const channelId = context.keys?.youtube ? youtubeChannelOf(target.key) : null;
      if (!channelId) throw err;
      return readYoutubeUploads(channelId, target.meta, context);
    }
  },

  evaluate(state, { feed, backup = false }, sub) {
    const name = feed.title || sub.label;
    const ids = feed.items.map((i) => i.id);
    const known = state?.baselined && state.url === sub.key ? state : null;
    const log = [];
    if (backup && !known?.backupNoted) {
      log.push({ level: 'info', message: `YouTube’s feed for “${name}” does not answer, so new videos are looked up through YouTube’s API instead (at most every ${BACKUP_MINUTES} minutes).` });
    }
    // only a watch that has used the backup remembers anything about it
    const source = { ...(backup && { backup }), ...((backup || known?.backupNoted) && { backupNoted: true }) };
    if (!known) {
      // the first look only remembers what is already there, so switching a flow on does not announce the whole back catalogue
      return {
        state: { url: sub.key, baselined: true, seen: ids.slice(0, MAX_SEEN), ...source }, fire: [],
        log: [...log, { level: 'info', message: `Now watching “${name}”. The ${feed.items.length} post(s) already there are not announced; new ones will be.` }],
      };
    }
    const seen = new Set(known.seen);
    const usedBackup = Boolean(known.backup);
    const unseen = feed.items.filter((i) => !seen.has(i.id));
    if (!unseen.length && backup === usedBackup) return { state, fire: [], log };
    const fresh = backup || usedBackup ? unseen.filter(isNews(feed.items, seen, backup === usedBackup)) : unseen;
    let announce = oldestFirst(fresh);
    if (announce.length > MAX_PER_CHECK) {
      log.push({ level: 'warn', message: `“${name}” got ${announce.length} new posts at once; only the newest ${MAX_PER_CHECK} are announced.` });
      announce = announce.slice(-MAX_PER_CHECK);
    }
    const remembered = [...ids, ...known.seen.filter((id) => !ids.includes(id))].slice(0, MAX_SEEN);
    return {
      state: { url: sub.key, baselined: true, seen: remembered, ...source },
      fire: announce.map((i) => ({
        label: `Feed “${name}”: ${i.title || i.link || i.id}`.slice(0, 200),
        data: { feed: { id: i.id, title: i.title, link: i.link, author: i.author, summary: i.summary, published: i.published, image: i.image, name } },
      })),
      log,
    };
  },
};
