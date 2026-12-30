// "New Feed Item" on a YouTube channel when YouTube's feed does not answer: the uploads come from YouTube's API instead (if the operator set a key), and a video
// is announced once whichever of the two it was seen in. Through the real Runtime, on a fake clock, with a pretend YouTube and a fake Discord.
import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import { resetLimits } from '../shared/limits.js';
import { Database } from '../server/db.js';
import { Runtime } from '../server/engine/runtime.js';
import { youtubeChannelOf } from '../server/feeds/youtube-uploads.js';
import { Logger } from '../server/logger.js';
import { fakeClock } from './helpers/clock.js';
import { edge, fakeGuild, node } from './helpers/fakes.js';

const MIN = 60_000;
const START = Date.UTC(2026, 8, 30, 10, 0, 20);
const UC = `UC${'a'.repeat(22)}`;
const UPLOADS = `UU${'a'.repeat(22)}`;
const FEED = `https://www.youtube.com/feeds/videos.xml?channel_id=${UC}`;
const KEY = 'SECRET-YT-KEY';
const settle = (ms = 25) => new Promise((r) => setTimeout(r, ms));
const iso = (t) => new Date(t).toISOString();
const json = (body, status = 200) => ({ status, text: JSON.stringify(body) });
const apiProblem = (status, reason) => json({ error: { code: status, errors: [{ reason }] } }, status);

describe('YouTube uploads when the feed does not answer', () => {
  let db; let logger; let runtime; let time; let guild; let channel; let calls;
  let videos; let feedWorks; let api; // the pretend YouTube: its videos (newest first), whether the feed answers, and (optionally) what the API answers instead
  const said = () => channel.sent.map((p) => p.content);
  const logs = () => logger.recent(guild.id).map((l) => `${l.level}: ${l.message}`);
  const asked = (what) => calls.filter((u) => u.includes(what)).length;

  const atom = () => `<?xml version="1.0"?><feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom"><title>Sam Plays</title>${
    videos.filter((v) => !v.privacy).slice(0, 15).map((v) => `<entry><id>yt:video:${v.id}</id><yt:videoId>${v.id}</yt:videoId><title>${v.title}</title><link rel="alternate" href="https://www.youtube.com/watch?v=${v.id}"/><author><name>Sam Plays</name></author><published>${iso(v.at)}</published><media:group><media:thumbnail url="https://i.ytimg.com/vi/${v.id}/hqdefault.jpg"/><media:description>About ${v.id}</media:description></media:group></entry>`).join('')}</feed>`;
  const playlist = () => json({
    items: videos.slice(0, 50).map((v) => ({
      snippet: { title: v.title, description: `About ${v.id}`, channelTitle: 'Sam Plays', thumbnails: { default: { url: `https://i.ytimg.com/vi/${v.id}/default.jpg` }, high: { url: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg` } } },
      contentDetails: { videoId: v.id, ...(v.privacy === 'private' ? {} : { videoPublishedAt: iso(v.at) }) }, status: { privacyStatus: v.privacy ?? 'public' },
    })),
  });
  const fetcher = async (url) => {
    calls.push(url);
    let answer = { status: 404, text: 'nope' };
    if (url === FEED) answer = feedWorks ? { status: 200, text: atom() } : answer;
    else if (url.startsWith('https://www.googleapis.com/youtube/v3/')) {
      answer = api?.(url) ?? (url.includes('/channels?') ? json({ items: [{ id: UC, snippet: { title: 'Sam Plays' }, contentDetails: { relatedPlaylists: { uploads: UPLOADS } } }] }) : playlist());
    }
    return { headers: new Headers(), body: Buffer.from(answer.text), ...answer };
  };

  const boot = (integrations = { youtube: KEY }, start = START) => {
    resetLimits();
    logger = new Logger({ console: false });
    time = fakeClock(start);
    runtime = new Runtime({ db, logger, intents: { members: true, messageContent: true }, clock: time.clock, fetcher, integrations });
    runtime.attachClient(guild.client);
    runtime.loadGuild(guild.id);
  };
  const watch = (data = {}, content = '{{feed.title}}') => {
    db.createFlow({
      guildId: guild.id, name: 'Uploads',
      graph: { nodes: [node('f', 'trigger.feed.item', { source: 'youtube', channel: UC, minutes: 15, ...data }), node('m', 'action.message.send', { target: 'channel', channelId: channel.id, content })], edges: [edge('f', 'm')] },
    });
    runtime.loadGuild(guild.id);
  };
  const upload = (id, extra = {}) => videos.unshift({ id, title: `Video ${id}`, at: time.now(), ...extra });
  const run = async (minutes) => { for (let i = 0; i < minutes; i += 1) { await time.advance(MIN); await runtime.watchers.idle(); } await settle(); };

  beforeEach(() => {
    db = new Database(':memory:');
    guild = fakeGuild({ id: '111111111111111111' });
    channel = guild.addChannel({ name: 'uploads' });
    calls = []; api = null; feedWorks = false;
    videos = Array.from({ length: 60 }, (_, i) => ({ id: `old${i}`, title: `Old ${i}`, at: START - (i + 1) * 86_400_000 }));
    boot();
  });

  it('reads the uploads through the API, announces nothing that was already there, then each new video once', async () => {
    watch();
    await run(1);
    assert.deepEqual(said(), []);
    assert.equal(logs().filter((l) => /^info: YouTube’s feed for “Sam Plays” does not answer, so new videos are looked up through YouTube’s API instead/.test(l)).length, 1);
    assert.ok(logs().some((l) => /^info: Now watching “Sam Plays”\. The 50 post\(s\) already there/.test(l)), logs().join('\n'));
    upload('new1');
    await run(15);
    assert.deepEqual(said(), ['Video new1']);
    await run(60);
    assert.deepEqual(said(), ['Video new1'], 'never again');
    assert.equal(logs().filter((l) => /does not answer/.test(l)).length, 1, 'the log says so once');
    assert.ok(!logs().some((l) => /could not be read/.test(l)));
  });

  it('gives a flow the same details as the feed does', async () => {
    const all = '{{feed.id}}|{{feed.title}}|{{feed.link}}|{{feed.author}}|{{feed.summary}}|{{feed.published}}|{{feed.image}}|{{feed.name}}';
    const seen = [];
    for (feedWorks of [true, false]) {
      db = new Database(':memory:'); channel.sent.length = 0; videos = videos.filter((v) => v.id !== 'new1'); boot();
      watch({}, all);
      await run(1);
      upload('new1', { at: START + 5 * MIN });
      await run(15);
      seen.push(said());
    }
    assert.deepEqual(seen[0], ['yt:video:new1|Video new1|https://www.youtube.com/watch?v=new1|Sam Plays|About new1|2026-09-30T10:05:20.000Z|https://i.ytimg.com/vi/new1/hqdefault.jpg|Sam Plays']);
    assert.deepEqual(seen[1], seen[0]);
  });

  it('announces a video once when the source changes from feed to API and back, and never the older videos only the API lists', async () => {
    feedWorks = true;
    watch();
    await run(1);
    assert.equal(asked('googleapis'), 0, 'the API is not touched while the feed works');
    feedWorks = false;
    await run(15);
    assert.deepEqual(said(), [], 'the API lists 35 older videos the feed did not: they are not news');
    upload('viaApi');
    await run(15);
    feedWorks = true;
    await run(15);
    assert.deepEqual(said(), ['Video viaApi'], 'and the feed listing it too changes nothing');
    upload('viaFeed');
    await run(15);
    feedWorks = false;
    await run(15);
    assert.deepEqual(said(), ['Video viaApi', 'Video viaFeed']);
    upload('duringChange'); // new in the very look in which the source changes
    feedWorks = true;
    await run(15);
    assert.deepEqual(said(), ['Video viaApi', 'Video viaFeed', 'Video duringChange']);
    for (feedWorks of [false, true, false, true]) await run(15);
    assert.equal(said().length, 3);
  });

  it('does not repeat or lose a video across a restart while the backup is in use', async () => {
    watch();
    await run(1);
    upload('before');
    await run(15);
    upload('whileOff');
    boot(undefined, time.now() + 60 * MIN);
    await run(1);
    assert.deepEqual(said(), ['Video before', 'Video whileOff']);
  });

  it('an old video that moves into the list because a newer one was deleted is not announced', async () => {
    watch();
    await run(1);
    videos.splice(3, 2);
    await run(15);
    assert.deepEqual(said(), []);
  });

  it('leaves out videos that are private or unlisted, until they are public', async () => {
    watch();
    await run(1);
    upload('hidden', { privacy: 'private' });
    upload('unlisted', { privacy: 'unlisted' });
    await run(15);
    assert.deepEqual(said(), []);
    videos = videos.filter((v) => v.id !== 'hidden');
    upload('hidden');
    await run(15);
    assert.deepEqual(said(), ['Video hidden']);
  });

  it('a channel without any video yet: its first one is announced', async () => {
    videos = [];
    api = (url) => (url.includes('/playlistItems?') && !videos.length ? apiProblem(404, 'playlistNotFound') : null);
    watch();
    await run(1);
    assert.ok(logs().some((l) => /The 0 post\(s\) already there/.test(l)), logs().join('\n'));
    upload('first');
    await run(15);
    assert.deepEqual(said(), ['Video first']);
  });

  it('spends little of the key’s allowance: one look per 15 minutes at most, and the uploads list is looked up once', async () => {
    watch({ minutes: 5 });
    await run(61);
    assert.equal(asked('/feeds/videos.xml'), 13, 'the feed itself is still tried every 5 minutes');
    assert.equal(asked('/youtube/v3/playlistItems?'), 5);
    assert.equal(asked('/youtube/v3/channels?'), 1);
    const url = new URL(calls.find((u) => u.includes('/playlistItems?')));
    assert.deepEqual(Object.fromEntries(url.searchParams), { part: 'snippet,contentDetails,status', playlistId: UPLOADS, maxResults: '50', key: KEY });
  });

  it('says what is wrong when the backup fails too, never shows the key, and goes on when either works again', async () => {
    api = () => apiProblem(403, 'quotaExceeded');
    watch();
    await run(1);
    assert.ok(logs().some((l) => /^warn: .*could not be read: YouTube’s feed does not answer, and the backup did not work either: YouTube’s daily limit for this bot is used up; it will try again later\. Trying again in 15 minute\(s\)\./.test(l)), logs().join('\n'));
    api = (url) => (url.includes('/channels?') ? json({ items: [] }) : null);
    await run(15);
    assert.ok(logs().some((l) => /That YouTube channel was not found\. Check the channel ID\./.test(l)), logs().join('\n'));
    assert.ok(!logs().join('\n').includes(KEY));
    api = null;
    await run(60);
    assert.ok(logs().some((l) => /can be read again/.test(l)));
    upload('after');
    await run(15);
    assert.deepEqual(said(), ['Video after']);
  });

  it('without a key nothing changes: the feed is all there is, and the log explains the 404', async () => {
    boot({});
    watch();
    await run(20);
    assert.equal(asked('googleapis'), 0);
    assert.ok(logs().some((l) => /not found at that address \(404\)\. Check the address\. If the channel ID is right, note that YouTube sometimes refuses feed requests/.test(l)), logs().join('\n'));
  });

  it('is for YouTube channels only', async () => {
    watch({ source: 'url', url: 'https://blog.example/feed.xml' });
    watch({ source: 'url', url: 'https://www.youtube.com/feeds/videos.xml?playlist_id=PL123' });
    await run(1);
    assert.equal(asked('googleapis'), 0);
    assert.equal(youtubeChannelOf(FEED), UC);
    assert.equal(youtubeChannelOf(`https://youtube.com/feeds/videos.xml?channel_id=${UC}`), UC);
    for (const no of [`https://www.youtube.com/channel/${UC}`, `https://evil.example/feeds/videos.xml?channel_id=${UC}`, 'https://www.youtube.com/feeds/videos.xml?channel_id=nope', 'nonsense']) assert.equal(youtubeChannelOf(no), null, no);
  });
});
