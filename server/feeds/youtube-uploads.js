// The backup for a "New Feed Item" trigger that watches a YouTube channel: its newest uploads through YouTube's Data API, for when YouTube does not
// answer the channel's feed address (it refuses some hosts). Used only when the operator has set YOUTUBE_API_KEY, and only while the feed fails.
//
// What it costs of the key's daily allowance (10,000 units by default, shared with the subscriber triggers): 1 unit the first time a channel is looked
// up, to learn which playlist holds its uploads, then 1 unit per look. At one look per 15 minutes that is about 96 units a day for a channel.
import { MIN_YOUTUBE_MINUTES } from '../../shared/platforms.js';
import { finishItem, plainTitle } from './parse.js';
import { apiError, apiReason, YOUTUBE_API } from './youtube.js';

/** The API is asked at most this often per channel, however short the trigger's own interval is. */
export const BACKUP_MINUTES = MIN_YOUTUBE_MINUTES;
const MAX_VIDEOS = 50; // the most one request can return

/** The channel id in the address of a YouTube channel's feed, or null when the address is anything else. */
export function youtubeChannelOf(address) {
  let url;
  try { url = new URL(address); } catch { return null; }
  if (!/^(www\.)?youtube\.com$/.test(url.hostname) || url.pathname !== '/feeds/videos.xml') return null;
  const id = url.searchParams.get('channel_id') ?? '';
  return /^UC[\w-]{22}$/.test(id) ? id : null;
}

async function ask(what, params, { fetch, keys }) {
  const res = await fetch(`${YOUTUBE_API}/${what}?${new URLSearchParams({ ...params, key: keys.youtube })}`, { headers: { accept: 'application/json' } });
  if (res.status === 404 && apiReason(res) === 'playlistNotFound') return []; // a channel that has never uploaded anything
  if (res.status !== 200) throw new Error(apiError(res));
  try { return JSON.parse(res.text).items ?? []; } catch { throw new Error('YouTube’s answer could not be read.'); }
}

/** One video, with the id, link and texts the channel's feed gives it. Null for one that is not public (the list can name private and deleted videos). */
function video(item) {
  const id = item?.contentDetails?.videoId;
  const published = item?.contentDetails?.videoPublishedAt;
  if (!id || !published || (item.status?.privacyStatus ?? 'public') !== 'public') return null;
  const { title, description, thumbnails, videoOwnerChannelTitle, channelTitle } = item.snippet ?? {};
  return finishItem({
    id: `yt:video:${id}`, title, link: `https://www.youtube.com/watch?v=${id}`, author: videoOwnerChannelTitle ?? channelTitle, published,
    summary: description, image: (thumbnails?.high ?? thumbnails?.medium ?? thumbnails?.default)?.url,
  });
}

/**
 * @param {string} channelId
 * @param {object} meta what the watcher keeps about this feed between looks (in memory only)
 * @returns {Promise<{feed: {title: string, items: object[]}, backup: true} | {unchanged: true}>} the same shape as a feed that was read
 */
export async function readYoutubeUploads(channelId, meta, context) {
  if (meta.backupAt !== undefined && context.now - meta.backupAt < BACKUP_MINUTES * 60_000) return { unchanged: true };
  try {
    if (!meta.uploads) {
      const [channel] = await ask('channels', { part: 'snippet,contentDetails', id: channelId }, context);
      const playlist = channel?.contentDetails?.relatedPlaylists?.uploads;
      if (!playlist) throw new Error('That YouTube channel was not found. Check the channel ID.');
      meta.uploads = { playlist, title: plainTitle(channel.snippet?.title) };
    }
    const items = await ask('playlistItems', { part: 'snippet,contentDetails,status', playlistId: meta.uploads.playlist, maxResults: MAX_VIDEOS }, context);
    meta.backupAt = context.now;
    return { feed: { title: meta.uploads.title, items: items.map(video).filter(Boolean) }, backup: true };
  } catch (err) {
    throw new Error(`YouTube’s feed does not answer, and the backup did not work either: ${err.message}`, { cause: err });
  }
}
