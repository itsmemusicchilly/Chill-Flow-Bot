# Chill Flow Bot — build a Discord bot with flowcharts

One shared Discord bot whose behaviour **server admins design in a web flowchart editor**. Pick a trigger
(a slash command, someone joining, a reaction…), connect actions (send a message with buttons, give a role, create a
channel, remember a variable…), press **Save** — it is live. No code.

```
 Slash Command /ticket ─▶ Create Channel ─▶ Send Message ──┬─ Next
                                             [🔒 Close]     ├─ 🔒 Close ─▶ Send Message ─▶ Wait 5s ─▶ Delete Channel
                                                            └─ On error
```

* **Website builder.** Publish small pages — a landing page, rules, an application form — from blocks (hero, text, images,
  buttons, lists, **forms**). Visitors log in with Discord to fill a form; a **Form Submitted** flow can react, and responses are
  saved for you to review and export (see [Pages & forms](#pages--forms)).
* **Upload pictures** instead of hunting for an image host: pick them for page images and Discord embeds (see [Pictures](#pictures)).
* **Multi-server, Discord login.** Admins sign in with Discord and can only edit servers where they are an
  administrator (configurable). Every flow, variable, slash command and log is scoped to one server.
* **Every button is its own path.** A *Send Message* node can carry several buttons and a select menu; each one becomes an
  output you connect to whatever should happen next.
* **Reusable panels.** Give a button a *Button ID* and handle it with a **Button Clicked** trigger instead: it works on any
  copy of the message, from any flow, survives restarts, and **Toggle Role** turns a button into a one-press role switch.
  Ready-made *Ticket panel* and *Button role panel* templates show how.
* **Change a message later.** *Change Buttons* adds, removes, disables or enables the buttons of a message the bot already sent — for example switch a
  vote off when it ends — or deletes the message, and a variable remembered **per channel** can hold that message's ID until you need it.
* **Alerts from other platforms.** Run a flow when a YouTube channel uploads, a subreddit / Bluesky / Mastodon account / blog posts, a Twitch
  channel goes live, a channel passes a subscriber milestone — or when *any* tool (Zapier, IFTTT, StreamElements…) calls a secret address, which is
  how X, Instagram and Facebook posts reach the bot (see [Alerts from other platforms](#alerts-from-other-platforms)).
* **Subscriber / follower counters.** Run a flow each time a YouTube channel gains subscribers or a Twitch or TikTok account gains followers — or keep a
  channel named “💜 Followers: 4,321” up to date with a ready-made counter flow. Twitch and TikTok are connected from the dashboard (*Accounts*): the
  creator approves it on the platform itself (see [Counting subscribers and followers](#counting-subscribers-and-followers)).
* **77 nodes**: 39 triggers (slash commands with sub-commands and suggestions, right-click commands, buttons, messages sent, edited and deleted, joins/leaves/kicks/bans/timeouts, server boosts, role, channel and thread events,
  reactions, voice, schedule, new feed item, webhook, YouTube subscribers (milestones and gains), Twitch live and followers, TikTok followers, manual, form submitted, called by another flow, flow failed) and 38 actions/logic nodes (messages with buttons/menus/forms, changing the buttons of a sent message, pinning and bulk-deleting messages, member moderation and voice,
  channels, threads, forum posts and ticket transcripts, roles, variables, maths and leaderboards, conditions, loops, cooldowns, waits, running another flow, and — if the operator allows it — HTTP requests). Full lists: [docs/NODES.md](docs/NODES.md) · [docs/BLOCKS.md](docs/BLOCKS.md).
* **Remembers things**: run, per-server, per-channel and per-user variables, usable everywhere as `{{templates}}` — with maths, text and date filters built in,
  and a **Leaderboard** block for points and levels (see [Remembered variables](#remembered-variables), [Leaderboards](#leaderboards) and [Doing maths](#doing-maths)).
* **Shared steps.** Put steps several flows need behind a **Called by Another Flow** trigger and run them from anywhere with **Run Flow** (see [Running one flow from another](#running-one-flow-from-another)).
* **Talk to other services** with the **HTTP Request** block — switched **off** until the bot operator turns it on (see [HTTP requests](#http-requests)).
* **No limits by default** — any number of flows, nodes, variables, loop iterations and runs (see [Limits](#limits)).
* Live per-server **logs** with the executing node flashing on the canvas, **failed runs kept across restarts** and a *Flow Failed* trigger to alert your staff
  (see [When a flow fails](#when-a-flow-fails)), a **preview** of every message next to its settings, undo/redo and **earlier versions** of each flow to go back to
  (see [Earlier versions](#earlier-versions)), import/export as JSON, 20 starter templates.

> **New here? [docs/START.md](docs/START.md) is one page, from nothing to a bot that answers in your server.**

> **Status:** the engine, API, security rules and editor are covered by automated tests (about 1,300 unit/integration tests plus a
> 245-check browser run against a fake Discord). On 21 November 2026 it also ran on a **real Discord server**, where these worked: the bot and a person logging in, a message and an embed being posted,
> a button press with a private reply, a slash command, and a flow of logic blocks (variable, maths, condition, loop, log). Everything else, such as tickets, roles, moderation, pages and the alert triggers
> (feeds, YouTube, Twitch, webhooks), has only been tested against fake accounts and a pretend network — see the [smoke-test checklist](#smoke-test-against-real-discord) before you rely on it.

## Quick start

Requires **Node 22.13+** (the local database uses the built-in `node:sqlite`; the automated tests run on Node 22 and 26). Leave the database variables unset and that local file is what the bot uses. MongoDB, Firebase and Cloudflare D1 are optional.

> **Step-by-step guides for Windows, Linux, macOS, Raspberry Pi, a home-lab NAS (Docker), a VPS, Render, Cloudflare, Heroku and Pterodactyl / game panels: [docs/SETUP.md](docs/SETUP.md).** Vercel cannot run this bot; the guide says why. The short version is below.

1. **Create the application** at <https://discord.com/developers/applications> → *New Application*.
   * *General Information* → copy **Application ID** → `DISCORD_CLIENT_ID`.
   * *Bot* → **Reset Token** → `DISCORD_TOKEN`.
   * *OAuth2* → copy **Client Secret** → `DISCORD_CLIENT_SECRET`; under *Redirects* add `BASE_URL/auth/callback`
     (for local use: `http://localhost:3000/auth/callback`).
   * *Bot* → *Privileged Gateway Intents*: switch on **Server Members** and/or **Message Content** only if you want the
     triggers that need them (see below), and set the matching `ENABLE_*_INTENT` variable.
2. **Configure and run**
   ```bash
   cp .env.example .env      # fill in the three secrets
   npm install
   npm run build
   npm start                 # → http://localhost:3000
   ```
3. Open the dashboard, **Log in with Discord**, and use **Add bot** next to your server (the link requests a sensible
   permission set: manage channels/roles/messages/nicknames/threads, kick/ban/timeout, move and mute in voice, view audit log, embeds, reactions).
   A bot that was added before threads and the voice block existed needs those permissions given to its role by hand.
4. Open the server → **+ New flow** → try the *Support tickets* template, fill the highlighted fields, switch it **On**.

Try the editor without any Discord credentials: `npm run demo` (then open <http://localhost:4100/demo-login>). It runs the
real dashboard and API against a fake in-memory Discord — useful for development only.

### Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `DISCORD_TOKEN` | — | Bot token (required) |
| `DISCORD_CLIENT_ID` / `DISCORD_CLIENT_SECRET` | — | OAuth application (required) |
| `BASE_URL` | `http://localhost:PORT` | Public URL of the dashboard. Also used for the redirect URI and the CSRF `Origin` check, and as the address in ticket-transcript links (those need a public address) |
| `PORT` / `HOST` | `3000` / `127.0.0.1` | Listen address. Use `HOST=0.0.0.0` only behind HTTPS |
| `TRUST_PROXY` | off | Number of reverse proxies in front (or `true`) so client IPs and `https` are detected correctly |
| `DATA_DIR` | `data` | Where `flowbot.sqlite`, the `uploads/` folder (uploaded pictures) and the `transcripts/` folder (saved ticket transcripts) live. Back them up. With a cloud database configured (MongoDB, Firebase, Cloudflare D1), the rows **and the pictures and saved transcripts** live there instead, so `DATA_DIR` holds nothing the bot needs |
| `DB_DRIVER` | local SQLite | `sqlite` (the default when nothing else is set), `mongodb`, `firebase` or `cloudflare`. One cloud database is used automatically when its variables are the only ones set |
| `DB_FILE_PIECE_KB` | `192` | Only with MongoDB, Firebase or Cloudflare D1: how big (in KB, 16 to 512) the pieces are that pictures and saved transcripts are cut into. Leave it unless `npm run check-storage` says your database refuses the default and names a smaller number |
| `MONGODB_URI` / `MONGODB_DB` | — | Optional. A `mongodb://` or `mongodb+srv://` address (MongoDB 4.4 or newer; Atlas is). The database name defaults to `chillflow` |
| `FIREBASE_SERVICE_ACCOUNT` | — | Optional. Firestore service-account JSON on one line. Or set `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL` and `FIREBASE_PRIVATE_KEY` instead. `FIREBASE_DATABASE_ID` defaults to `(default)` |
| `CLOUDFLARE_ACCOUNT_ID` / `CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_D1_DATABASE_ID` | — | Optional. Cloudflare D1, reached over the HTTP API. All three, or none |
| `TRANSCRIPT_RETENTION_DAYS` | `0` | How many days a transcript saved for a web link is kept (whole days, 0–3650). `0` keeps them forever; otherwise older ones are deleted (checked every hour) and their links stop working. Counted from when it was saved, so changing it applies to transcripts already stored |
| `DASHBOARD_MIN_PERMISSION` | `Administrator` | Or `ManageGuild`. Flows run with the **bot's** permissions, so the default is the safe one |
| `ENABLE_MEMBERS_INTENT` | `false` | Needed by *Member Joined / Left / Kicked / Timed Out*, *Member Boosted Server / Stopped Boosting* and *Role Given/Removed* triggers |
| `ENABLE_MESSAGE_CONTENT_INTENT` | `false` | Needed by the *Message Received* trigger. Optional for *Save Transcript*: without it Discord hides what other people wrote, so a transcript lists who wrote when, but not what |

| `FEED_MIN_INTERVAL_MINUTES` | `5` | The shortest time a *New Feed Item* trigger may wait between looks at a feed (whole minutes, at least 1) |
| `YOUTUBE_API_KEY` | — | Optional. A YouTube Data API v3 key, for the *YouTube Subscribers* triggers, and the backup for new-video alerts when YouTube's feed does not answer |
| `TWITCH_CLIENT_ID` / `TWITCH_CLIENT_SECRET` | — | Optional. A free Twitch developer application, for the *Twitch Channel Live* trigger and for connecting a Twitch account (*Twitch Followers*) |
| `TIKTOK_CLIENT_KEY` / `TIKTOK_CLIENT_SECRET` | — | Optional. A TikTok developer app (Login Kit + Display API), for connecting a TikTok account (*TikTok Followers*). `BASE_URL` must be `https://` |
| `ENABLE_HTTP_REQUEST` | `false` | Switches on the *HTTP Request* block, which lets flows call public https addresses. Off by default: see [HTTP requests](#http-requests) before you turn it on for other people |
| `HTTP_REQUEST_ALLOWED_HOSTS` | any public site | Optional. The only websites the *HTTP Request* block may reach, separated by commas: `api.example.com`, or `*.example.com` for a site and everything under it |
| `TOKEN_ENCRYPTION_KEY` | derived from `DISCORD_CLIENT_SECRET` | Optional. A long random string (16+ characters) that seals the connected accounts' tokens in the database. If it ever changes, connected accounts show “Connect again” — nothing else is lost |
| `LIMIT_*` | unlimited | Optional caps, see [Limits](#limits) |

Triggers whose intent is off — or whose platform key is missing — are greyed out in the palette and never activated (their node shows why). A *Twitch Followers* or *TikTok Followers* node also says “Connect a … account first” until that account is connected under **Accounts**. Keys are only ever read by the server; the editor is told yes or no, never the key.

### Limits

**There are no limits by default**: as many flows, nodes and connections, stored variables, runs per second, actions,
loop iterations, steps per run and as long a wait as you like. On a private bot that is what you want. If you host this for
*other people*, cap only what you need with environment variables — each takes a number or `unlimited`:

| Variable | Caps |
| --- | --- |
| `LIMIT_FLOWS_PER_GUILD` · `LIMIT_NODES_PER_FLOW` · `LIMIT_EDGES_PER_FLOW` | flows per server, nodes and connections per flow |
| `LIMIT_NODE_DATA_BYTES` · `LIMIT_GRAPH_BYTES` | size of one node's settings / of a whole flow |
| `LIMIT_VARS_PER_GUILD` · `LIMIT_VAR_VALUE_BYTES` | remembered variables per server / size of one value |
| `LIMIT_RUNS_PER_10S` · `LIMIT_CONCURRENT_RUNS` · `LIMIT_ACTIONS_PER_10S` | flow starts, simultaneous runs and Discord actions per server |
| `LIMIT_STEPS_PER_RUN` · `LIMIT_LOOP_ITERATIONS` · `LIMIT_WAIT_SECONDS` | nodes executed per run, loop length, longest single wait |
| `LIMIT_TRANSCRIPT_MESSAGES` | most messages one ticket transcript records (default: all, up to the file-size ceiling below) |
| `LIMIT_COMPONENT_STATE_DAYS` | how long a message's remembered button data is kept (default: until the message or its channel is deleted; ephemeral replies always expire after a day) |
| `LIMIT_PAGES_PER_GUILD` · `LIMIT_BLOCKS_PER_PAGE` · `LIMIT_RESPONSES_PER_GUILD` | pages per server, blocks per page, stored form responses per server |
| `LIMIT_UPLOAD_BYTES` · `LIMIT_UPLOADS_PER_GUILD` · `LIMIT_STORAGE_BYTES_PER_GUILD` | size of one uploaded picture, pictures per server, total picture storage per server |
| `LIMIT_FEEDS_PER_GUILD` | feeds and Twitch/YouTube channels one server may watch |
| `LIMIT_WEBHOOK_BYTES` · `LIMIT_WEBHOOKS_PER_MINUTE` | one webhook call's size (default 64 KB) / calls per minute to one address |
| `LIMIT_HTTP_REQUESTS_PER_MINUTE` | requests the *HTTP Request* block may send per server (always at most 60 a minute) |
| `LIMIT_REQUEST_BYTES` | HTTP request body (default 50 MB; always has a ceiling, max 1 GB) |

`.env.example` contains a commented **public-host preset** with sensible caps.

**What cannot be unlimited** — these are physical or Discord's own rules, not ours: 25 buttons / menu options / embed fields,
10 embeds and 6000 embed characters per message, 25 options, 25 choices and 25 sub-commands per slash command, 5 right-click commands on members and 5 on messages, 5 form inputs, 2000 characters per message, 8 MB per ticket transcript (its `.html` and `.txt` together; Discord's upload limit), 100 slash commands per server,
memory and CPU, `setTimeout`'s maximum (~24.8 days), the form wait (10 min: Discord's interaction tokens expire), and the
login/API/public-site rate limits that protect the site itself (10 form submissions per minute per visitor, 60 per IP, 600 page views
per IP; a form answer is at most 10 000 characters and a public request 256 KB; an uploaded picture is at most 32 MB and 64 megapixels
and 30 uploads per minute per person; a webhook call is at most 256 KB and one address takes at most 600 calls a minute; a feed answer is
read for at most 10 seconds and 1 MB; at most 5 new posts are announced per look; the HTTP Request block sends at most 60 requests a minute per server, waits at most 10 seconds
and reads at most 512 KB; a run goes at most 20 flows deep through *Run Flow*; the newest 30 earlier versions are kept per flow and the newest 100 failed runs per server).

**How it stays safe without a step cap:** a run that loops forever uses constant memory and yields to the event loop, so the
bot keeps answering everyone else (measured: 650k steps in 4 s, worst stall 7 ms). **To stop a runaway flow, switch it Off
(or delete it)** — its running instances stop within milliseconds, even in the middle of a long wait. A graph that fans out
*and* loops back is cut off at one million waiting branches.

> Trade-off: with no caps, one server can slow the shared bot for the others. Fine for your own servers; if you open
> the dashboard to strangers, set caps.

Development with hot reload: `npm run dev` (server + Vite). Set `BASE_URL=http://localhost:5173` and add
`http://localhost:5173/auth/callback` as a redirect so login and the `Origin` check line up.

## How flows behave

* **Triggers** start a flow; everything connected after them runs in order. When one output goes to several nodes they
  run **top to bottom**, then left to right.
* **Connecting** is a toggle: drag from an output to a node to connect them, drag the **same** connection again to disconnect
  them (or select a connection and press Delete). Two different outputs of one node may still lead to the same node.
* **Errors**: every action has an **On error** output. Connect it to react (`{{error.message}}`); unconnected, the error
  is logged and that branch ends. Interactions never end with Discord's red “interaction failed”.
* **Slow flows** are fine: after ~2 s the bot defers the reply for you, and the next *Send Message → reply* fills it in.
* **Buttons & menus** are routed by their custom id, so they keep working after restarts. What the run that posted a message
  knew — its run variables (`{{var.x}}`) and `{{original.user.name}}` etc. (whoever/whatever created the message) — is stored
  in the database, so it survives restarts too. **Every press gets its own private copy**: one person's press can never
  change what the next person sees. If you want something to carry over between presses, use a server, channel or user variable.
* **Forms (modals)** must be the first thing a command/button does; answers are `{{input.<id>}}`. A form has up to **5 questions** (Discord's limit), each of one type:

  | Type | What it asks | `{{input.<id>}}` is |
  | --- | --- | --- |
  | **Text** | a one-line or paragraph box, with placeholder, help line, minimum / maximum length and pre-filled text (`{{variables}}` work) | what was typed |
  | **Dropdown** | pick from a list of up to 25 choices you write (a label, a value, an optional small description, optionally pre-selected); *how many (at most)* lets people pick several | the chosen **values**, several joined with `, ` |
  | **Member / role / channel picker** | Discord's own picker; *how many (at most)*, up to 25 | the picked **IDs**, several joined with `, ` (ready for *Give Role*, a channel field…) |
  | **File upload** | attach up to 10 files | the file **links**, several joined with `, ` — they are Discord's own links and **stop working after a while**, so copy a file somewhere if you need it later |

  Every question has a label, an optional help line and a *Required* switch; an optional question left empty gives an empty answer. Forms built before the types existed are text questions and
  keep working unchanged.
* **No feedback loops**: changes the bot makes itself (a role it gave, a channel it created) do not trigger flows unless you
  tick *Also run for changes made by this bot*.
* **Kick vs leave, who banned whom**: read from the audit log — give the bot *View Audit Log* or kicks look like leaves.
* **Slash commands** are registered per server when you save (instant, no global propagation delay).

### Slash commands: sub-commands, lists and suggestions

* **Sub-commands.** Fill in **Sub-command** on a *Slash Command* trigger to make `/ticket open`. Give several triggers — in one flow or in different flows — the same command name and a different
  sub-command each (`open`, `close`, `add`): Discord shows them as one command, and each runs its own flow with its own options. A command that has sub-commands **cannot also be used on its own**
  (Discord's rule): whichever came first decides, and the log names the trigger that is ignored. Up to 25 sub-commands per command.
  Discord has **one** “who can use it” setting per command, so if sub-commands ask for different permissions a member needs **all** of them — a sub-command meant for moderators never opens up
  because another one was for everyone.
* **Pick from a list.** For a text or number option choose **Picked from a list** and write up to 25 choices, one per line. `Green = g` shows “Green” and gives the flow `g` as `{{option.<name>}}`.
  People can only pick what is on the list.
* **Suggestions while typing (autocomplete).** Choose **Typed, with suggestions** for a list longer than 25, or one that changes. The suggestions come from the list you write and, if you name one,
  from a **server variable that holds a list** (*Set Variable → Append to list*, scope *Server*) — so `/buy` can suggest whatever is in the shop right now. What starts with the typed text comes first,
  then what contains it; at most 25 are shown. People can still type something that is not suggested, so check the value in the flow if it matters. No flow runs for a suggestion.

### Right-click commands

The **Right-Click Command** trigger adds an entry under **Apps** in the menu that opens when someone right-clicks (on a phone: long-presses) a **member** or a **message**. No typing, no options —
handy for *Report message*, *Warn*, *Pin this*, *Give a cookie*.

* `{{user.*}}` is whoever used it and `{{target.*}}` (`.id .name .displayName .mention .avatar .isBot`) the member it was used on — for a message, its author.
* On a message, `{{message.*}}` is that message and it counts as “the triggering message”: *Pin Message*, *Delete Message*, *Add Reaction* and *Create Thread → On a message* with a blank ID act on it.
* The name is 1–32 characters and may have capitals and spaces. Discord allows **5 on members and 5 on messages** per server; a member command and a message command may share a name.
* Like a slash command it can open a form (*Show Form*) as its first step, reply privately, and has a “who can use it” setting.

### Reusable panels (tickets, role menus)

A normal button is wired to an output of the *Send Message* node that posted it. To make a button reusable, open the button
in the node and fill **Button ID** (for example `open_ticket`), then add a **Button Clicked** trigger with the same ID:

* The button keeps working on **every copy** of the message, after restarts, and even if you duplicate or rebuild the flow —
  its Discord id is `fcb:open_ticket`, which does not mention any flow or node.
* **One handler per ID.** A press can only be answered once, so if two flows use the same ID the oldest wins and the log
  says so. Buttons with an ID only work inside servers (not in DMs), and adding an ID to a button that is already posted
  makes that old message stop working until you post it again.
* Inside the flow `{{button.id}}`, `{{button.label}}`, `{{user.*}}` (whoever pressed) and `{{original.*}}` (whoever posted the
  message) are available. **Toggle Role** gives the role, or takes it away if the member already has it (`{{toggle.action}}`
  says which).
* Panels are posted by a **Manual** trigger (press ▶ Run once). Start from the **Ticket panel** or **Button role panel**
  template. In the ticket template a cooldown stops double-clicks from opening two tickets.

### Earlier versions

Every time you **save a changed flow**, what it looked like before is kept. Press **History** (next to Undo / Redo) to see the earlier versions — when each was saved, by whom, and how many steps it had —
and **Restore** one.

* Restoring only puts that version **on the canvas, as an unsaved change**. Look at it, then press **Save changes** to make it live — or **Undo** to go straight back to what you had. Nothing changes for
  your server until you save.
* Saving a restored version keeps the one it replaces, so going back is never a one-way street.
* The newest **30** versions of each flow are kept. Switching a flow on or off, or saving without changing anything, does not add one. Deleting a flow deletes its versions; a duplicate starts without any.
* Undo / Redo (Ctrl+Z / Ctrl+Shift+Z) is for the changes since you opened the flow; History is for what was saved, and survives closing the browser.

### Message preview

*Send Message* and *Edit Message* show a **preview** under the parts that make up the message: the text, every embed (author, title, description, fields, pictures, footer, colour), the buttons and the
select menu, drawn the way Discord lays them out. Bold, italic, underline, strike-through, `code` and `[links](https://…)` are shown; `{{variables}}` stay as written, because only the run knows their
values. Pictures you uploaded and https links are shown; a picture given as a variable is a labelled box. In *Edit Message* the preview shows only what you replace.

### When a flow fails

A run **fails** when a step runs into an error and nothing is connected to its **On error** output (an error your flow deals with itself is not a failure, and neither is a run you stop by switching the flow off).

* **Saved errors.** The Logs panel has two tabs. *Live* is what is happening now and is gone when the bot restarts. **Saved errors** are the failed runs: the time, the flow (click it to open the flow),
  the step and the reason. They are kept in the database — the newest 100 per server — so you can still see on Monday what broke on Saturday night. **Delete saved** clears them.
* **Tell your staff.** The **Flow Failed** trigger runs a flow whenever a run of this server fails (or only for one flow you pick). It gets `{{failure.flow}}`, `{{failure.node}}`, `{{failure.message}}`,
  `{{failure.time}}`, and `{{user.*}}` / `{{channel.*}}` for who started the failed run and where, when there was someone. The **Error alerts** template posts all of that in a channel you pick.
* A failure inside a flow that *Flow Failed* started does not start it again, and it starts at most 6 times a minute per server, so one broken flow cannot flood a channel.
* When *Run Flow* fails because a step in the called flow did, the saved error names that step and that flow.

### Embeds, and editing a message that was already sent

**Send Message** and **Edit Message** share one embed editor. A message can carry up to **10 embeds** (6000 characters in all — the flow says so if you go over), and each embed has:
a **title** and a **title link**, a **description**, a **colour**, an **author** (name, icon, link), a **thumbnail** and an **image**, a **footer** (text, icon), a **timestamp**, and up to 25 **fields**.
Pictures are an https link, a `{{variable}}`, or a picture you uploaded. An author icon or link needs an author name, a footer icon needs footer text, and a title link needs a title.
Flows saved with the older single embed are converted to the new list when you open or save them; they keep working either way.

**Edit Message** is a full edit mode for a message the bot already sent. For the **text** and for the **embeds** you choose what happens — **Keep as it is**, **Replace**, or **Remove** —
so a flow can change one thing and leave the rest exactly as it was. Choose the message with **Which message**: **This message** (the one that started the flow, for example the message a pressed button is on)
or **A previous message** by its ID (see the recipe below). The buttons are never touched — use **Change Buttons** for those.

| Embeds | What it does |
| --- | --- |
| **Keep as they are** | Nothing changes. |
| **Change some parts of one embed** | Pick **which embed** (1 = the first). **Remove these parts** are taken off first, then **Set these parts** are changed; every part you do not name stays exactly as it was, and so do the message's other embeds. Naming an embed one past the last adds a new one. |
| **Replace all embeds** | The embeds you build here replace the ones on the message. |
| **Remove all embeds** | Takes them all off. |

* **Removing** “Author name” removes the whole author; “Footer text” the whole footer; “Title” its link too. An embed with nothing left in it disappears.
* **Setting** a part to an empty value (for example a variable that was never filled in) is an error, never a silent removal. “Fields” replaces all the fields the embed has.
* Link previews Discord adds under a link in the text are not embeds you can edit; they are left out of the numbering and come back by themselves if the text still has the link.
* Only the bot's **own** messages can be edited, and not “only visible to you” replies. An edit that would leave the message with no text, no embed and no buttons is refused.

### Changing the buttons of a message that was already sent

The **Change Buttons** node (*Messages*) edits **only the buttons** of a message the bot posted earlier — its text and embeds are never touched.
Pick what to do:

| Mode | What it does |
| --- | --- |
| **Add or update buttons** | Adds the buttons you list (same settings as in *Send Message*). A button that is already on the message — same Button ID, or same link address — is **updated where it stands**, so running the flow twice never doubles it. |
| **Remove specific buttons** | Removes the buttons you name. A name matches a button's **Button ID**, or else its **label** (capital letters do not matter). |
| **Remove all buttons** | Takes every button off. |
| **Disable / Enable buttons** | Greys the named buttons out (or switches them back on). An empty list means **every** button — handy for “the vote is over”. |
| **Delete the message** | Deletes the message — this one, or a previous one by its ID — like the **Delete Message** node. Unlike the button modes it also works on a message somebody else posted, as long as the bot has *Manage Messages* there. |

* **Which message?** Every mode starts with this choice:
  * **This message** — the one that started the flow: the message a pressed button is on, or the message someone just posted. It needs a flow that
    started from a message or a button; otherwise the node follows its **On error** output and says so.
  * **A previous message (by its ID)** — fill in the **Message ID** (and its **Channel**, if it is not the current one). To reach an earlier message, save its ID when you
    send it (*Send Message* → **Save message ID as variable**), keep it with **Set Variable** (scope *Channel*), and use `{{channel.vars.panel}}` as the Message ID in
    another flow.
  * An **empty ID is an error** — it never quietly turns into “this message”, so a delete can not hit the wrong message when a variable was not saved yet.
* **Clicks on added buttons** work both ways, like in *Send Message*: fill **Button ID** and answer it with a **Button Clicked** trigger, or leave the ID empty and
  connect the button's own output on this node. A button wired to an output stops working if that output goes away (you edit or delete the node); a Button ID does not.
* **Limits.** The button modes work only on the bot's **own** messages, and nothing here works on “only visible to you” replies. Discord allows **5 rows of 5 buttons**, and a select menu takes a whole row;
  if there is no room the node follows its **On error** output. It will not remove the last button of a message that has no text or embed (Discord refuses an empty message).
  Naming a button that is not there is not an error — the log says nothing matched.

**Recipe: a panel that comes back if it is deleted** (the *Panel that comes back if it is deleted* template). Pick a channel in the **Manual** trigger and press ▶ Run once:
the bot posts the panel and stores its message ID in the channel variable `panel`. A second branch starts with **Message Deleted** and checks
`{{message.id}}` equals `{{channel.vars.panel}}`; when it does, it posts the panel again and stores the new ID. Any other deleted message is ignored, and it keeps working after a restart.
Change the text in both *Send Message* nodes (keep them the same), and add buttons there if you like.

### Threads and forum posts

* **Create Thread** (*Channels*) starts a thread **on its own** in a channel, **on a message** (the one that started the flow, or one by its ID), or makes a **post in a forum** — pick a forum as the
  channel and write the **First message** (Discord does not allow an empty post). It can be **private** (text channels only), can **add a member**, and hides itself from the channel list after an
  hour, a day, 3 days or a week without messages.
* **A thread is a channel.** Save its ID (*Save thread ID as variable*, or `{{thread.id}}`) and use it as the **Channel** of *Send Message*, *Save Transcript*, *Delete Messages* or *Delete Channel*.
  Variables remembered for a thread (scope *Channel*) are forgotten when it is deleted, like a channel's.
* **Update Thread** renames, **locks**, **closes** (archives) or reopens a thread, and adds or removes a member; blank = the thread the flow is running in. Reopening happens first and closing last,
  so one node can do both to a closed thread. A thread's name has the same Discord limit as a channel's (twice every 10 minutes): a third rename is held and the newest name is set when Discord allows.
* **Thread Created** runs when someone starts a thread or a forum post: `{{channel.*}}` is the thread, `{{channel.parentId}}` the channel or forum, `{{user.*}}` whoever started it. Threads the
  bot made itself are ignored unless you tick *Also run for changes made by this bot*.

### Moderation extras

| Block | What it does |
| --- | --- |
| **Message Edited** (trigger) | Runs when someone edits a message. `{{message.content}}` is the new text, `{{message.before}}` the old one when the bot had seen the message (it remembers recent messages while such a flow is on). A link preview appearing is not an edit, and the bot's own edits never run it. The *Edited message log* template posts both texts in a log channel. |
| **Pin Message** | Pins or unpins a message (blank = the message that started the flow). Discord allows 50 pins per channel. |
| **Delete Messages (bulk)** | Looks at the last 1–100 messages of a channel and deletes them — everyone's, or only one member's — keeping pinned ones unless you untick that. Discord cannot bulk-delete messages older than 14 days, so those are left alone. `{{purge.count}}` is how many were deleted. Needs *Manage Messages*. |
| **Voice: Move or Disconnect** | Moves a member who is in voice to another voice channel, disconnects them, or sets / removes a server mute. Follows **On error** when they are not in voice. Needs *Move Members* (or *Mute Members*). |

### Ticket transcripts

The **Save Transcript** node records everything said in a channel — the person, the time, the text, embeds, attachments (as
links), stickers, replies — and sends it as **a link to a web page** the bot's server keeps, as **files** (an `.html` page **and a plain
`.txt` copy** of the same messages), or **both**: pick one under *How to send the transcript*. It posts to a **log channel** you choose
and can also **DM a copy** to someone (in a ticket: `{{original.user.id}}`, the person who opened it). The *Support tickets* and
*Ticket panel* templates run it when **Close** is pressed and send both; pick the log channel in that node. Flows saved before the choice
existed keep sending files, exactly as before.

* **The ticket only closes if the transcript was saved.** If the log channel is missing or Discord refuses the post, the flow
  follows **On error** (the templates say why and leave the ticket open). A DM that cannot be delivered — closed DMs, or the
  person can no longer see the channel — never blocks anything; it is skipped with a warning in the logs
  (`{{transcript.dm}}` is `sent`, `failed` or `skipped`).
* **The link.** The transcript is saved on your server and opened at `BASE_URL/t/<random id>`. It goes out as an **Open transcript**
  button under the message (so Discord shows no link preview), in the log channel and in the DM. **Anyone who has the link can read it** — there is
  no login; the id is 32 random characters, so it cannot be guessed, and the page is `noindex` and never cached — so treat the link like the
  conversation itself. A wrong, deleted or expired link all show the same “This transcript isn't available” page. It needs a **public**
  `BASE_URL` (not `localhost`): with *a link* alone the node fails (follows **On error**), with *both* it sends just the files and says why in
  the logs. Later nodes get `{{transcript.url}}` and `{{transcript.expires}}`.
* **How long it is kept.** `TRANSCRIPT_RETENTION_DAYS` (default `0` = forever). It counts from when the transcript was saved; an hourly
  clean-up deletes older ones (file and record), and a link past its time stops working at once, even before the clean-up runs. Changing the
  setting applies to transcripts that are already stored. Deleting the Discord message does not delete the page. With the default the
  `transcripts/` folder only grows, so for ticket logs set a number you are comfortable with (30–90 is common).
* **Message Content intent.** Without `ENABLE_MESSAGE_CONTENT_INTENT` Discord returns *empty text* for other people's messages.
  The node still works, but the file says so in a banner and the editor shows a warning on the node.
* **What the page and the files are:** the `.html` is one self-contained page — no scripts, no pictures, everything escaped — so it is safe to
  open; the link shows exactly this page. As a file Discord does not preview it, so download it and open it in a browser. The `.txt` (only with
  *files* or *both*; tick **Leave out the plain-text (.txt) copy** to skip it) is plain text (UTF-8): a heading, then one
  entry per message — `[2026-09-30 14:03:22 UTC] mia (222…)` followed by the message, indented — easy to search, copy, diff or read on
  a phone. Every line of a message is indented, so nobody can type a line that passes for a different person's message. Attachment links are Discord's own and **expire** (and vanish with
  the channel), so the transcript records that a file was shared, not its content.
* **Size:** transcripts stop at 8 MB (Discord's upload limit; the saved page uses the same ceiling) **for the two files together** — both stop at the same message, so a
  `.txt` costs a little room in very long conversations — or at `LIMIT_TRANSCRIPT_MESSAGES`. They keep the *start* of the
  conversation, and say where they stop (`{{transcript.truncated}}`). Long channels are read 100 messages at a time.

### Checking roles

The **Condition (If)** node can ask whether someone has a role. Add a check, set **Check** to *has the role* (or *does not have the role*) and pick
the role from the list. The **True** output means yes, **False** means no.

* **Whose role?** Whoever started the flow — or fill in **Member** to look at someone else, for example `{{option.member}}`. A flow that no person
  started (a *Schedule* or *Manual* trigger) has nobody to look at, so it needs a Member; without one the run stops and the log says why.
* **Combine them** with the node's *ALL* / *ANY* switch: “has Staff **or** Mod” is two role checks with ANY. Role checks and text checks mix freely.
* **The role can be a variable** (`{{option.role}}`); everyone has `@everyone`.
* **It stays shut when in doubt.** Someone who is not in the server does not have the role, and a role that was deleted counts as “no” (the log warns
  about it), so a gate built on it never opens by accident.
* **It is always current.** The roles are read when the check runs. The person who used the command or button arrives with their current roles; anyone
  else is asked for from Discord each time, so a stale copy is never trusted.

### Titles

Every node has an optional **Title** (the first box in its settings). It is shown on the node in the editor — with what kind of node it is underneath —
and in the list of problems, so people who edit the flow can tell nodes apart (“Is staff?”, “Welcome message”). It is only for the editor: it is never sent
to Discord and does not change what the flow does.

### Server boosts

**Member Boosted Server** and **Member Stopped Boosting** start a flow when someone starts, or completely stops, boosting the
server (both need `ENABLE_MEMBERS_INTENT`). Handy for a thank-you message: *"Thanks {{user.mention}}! We now have
{{guild.boostCount}} boosts (level {{guild.boostTier}})."*

* Extra boosts from someone who already boosts do not count — Discord keeps the date of the first one — and *stopped* means all of
  that person's boosts ended (`{{boost.days}}` is how long they boosted).
* Discord only reports the change together with another change on the member (in practice the “Server Booster” role), so if an admin
  deleted that role some boosts may go unnoticed. Members the bot has not loaded yet are ignored rather than guessed at.

### Schedules

The **Schedule** trigger has three modes. The editor shows the **next five runs** under the settings, so you can see what you asked for
before you switch the flow on.

| Mode | Use it for |
| --- | --- |
| **Every … minutes, hours or days** | “every 30 minutes”. Counted from when the schedule was switched on; it keeps counting when you save *other* flows, and starts again if you change the schedule itself or the bot restarts. Any length up to 10 years. |
| **At a set time of day** | “every day at 09:00”, “Mondays and Fridays at 18:30”. A time on a 24-hour clock and the weekdays you want (none ticked = every day). |
| **On a cron schedule** | anything else — see below. |

**Time zones.** A set time or cron schedule is read on the clock of the **Time zone** you pick (a new one starts on your browser's zone; `UTC`
is always available). Old and new names of a zone both work (`Asia/Kolkata` and `Asia/Calcutta`).

**Cron** is five fields — `minute hour day-of-month month day-of-week`:

| Write | It runs |
| --- | --- |
| `*/15 * * * *` | every 15 minutes, on the quarter hours |
| `0 9 * * 1-5` | 09:00 on weekdays (`MON-FRI` works too) |
| `30 18 * * FRI` | 18:30 on Fridays |
| `0 0 1 * *` | midnight on the 1st of every month |
| `0 12 1,15 * *` | noon on the 1st and the 15th |
| `@hourly` `@daily` `@weekly` `@monthly` `@yearly` | shortcuts |

Fields take `*`, lists (`1,15`), ranges (`1-5`), steps (`*/10`, `10-40/5`), and month/day names (`JAN`, `MON`); `7` also means Sunday.
As in classic cron, when you restrict **both** the day of the month and the day of the week, a day counts if **either** matches
(`0 12 13 * FRI` = every 13th *and* every Friday). No seconds, and no `L`, `W` or `#`.

* The bot looks once at the start of every minute, so a run starts within a moment of it. Minutes are the smallest step.
* **Runs missed while the bot was off are not made up**, and a restart never fires a burst. Set-time and cron schedules simply carry on
  with the clock; “every …” counts again from the restart.
* **Clocks changing.** A time that does not exist that day (02:30 when the clocks jump forward) is skipped that day; a time that happens
  twice (clocks going back) runs once.
* A schedule that cannot work — a cron expression that does not parse, an unknown time zone, a date that never exists like 31 February —
  is shown as a problem on the node and does not run (the server's log says why).

### Alerts from other platforms

Three ways in, from “nothing to set up” to “needs a key from the bot operator”. Pick the trigger, say what to watch, save, switch the flow on.

| Platform | You can react to | Use | Needs |
| --- | --- | --- | --- |
| **YouTube** | a new video | *New Feed Item* → YouTube (paste the channel ID, `UC…`) | nothing; the operator's `YOUTUBE_API_KEY` adds a [backup](#when-youtubes-feed-does-not-answer) |
| **YouTube** | subscriber milestones | *YouTube Subscribers* | operator's `YOUTUBE_API_KEY` |
| **YouTube** | subscribers gained, a live counter | *YouTube Subscribers Gained* | operator's `YOUTUBE_API_KEY` |
| **Twitch** | a channel goes live | *Twitch Channel Live* | operator's Twitch application |
| **Twitch** | followers gained, a live counter | *Twitch Followers* | operator's Twitch application **and** the streamer connecting the channel (*Accounts*) |
| **TikTok** | followers gained, a live counter | *TikTok Followers* | operator's TikTok developer app **and** the creator connecting the account (*Accounts*) |
| **Reddit** | a new post in a subreddit | *New Feed Item* → Reddit | nothing |
| **Bluesky** | a new post by an account | *New Feed Item* → Bluesky | nothing |
| **Mastodon** | a new post by an account | *New Feed Item* → Any feed address, `https://server/@name.rss` | nothing |
| **Blogs, podcasts, GitHub releases…** | a new entry | *New Feed Item* → Any feed address (`…/releases.atom` on GitHub) | nothing |
| **X, TikTok, Instagram, Facebook** | a new post | *Webhook Received*, called by a tool that can watch them | the tool (Zapier, IFTTT, Make…) — **not the bot** |
| **Twitch subscriptions** and any other “someone subscribed / donated” | the event | *Webhook Received*, called by StreamElements, Streamlabs or Zapier | the tool |

**Seen against the real internet** (a check from the machine this was built on, not a promise): Bluesky, Mastodon, GitHub releases, blog and Hacker News feeds were read and parsed correctly,
but YouTube's feed address answered *404* for channels that certainly exist, and Reddit's was blocked by that machine's network policy. YouTube is known to refuse feed requests from some hosting
providers now and then; if your log says a YouTube feed “was not found” for a channel ID you are sure of, that is the likely reason: the bot keeps trying with a growing pause, and
[a YouTube key gives it a second way](#when-youtubes-feed-does-not-answer). Mastodon and Bluesky posts have **no title** — use `{{feed.summary}}` (the starter flow does).

What is **not** possible, and why, so you are not surprised: X, TikTok, Instagram and Facebook publish no free public feed (a Facebook Page's posts are only handed to an app with the Page owner's own permission), so the bot cannot watch
their *posts* by itself — only a tool that can (through the Webhook trigger). Twitch and TikTok **follower counts** are different: they are only handed to an app with the account owner's own permission, which is exactly what *Accounts* collects
(next section). What such a tool can offer changes over time; the bot only promises the address it gives you. YouTube **rounds** public subscriber counts to three significant figures once a channel has more than 1,000
and a channel may hide its count, so choose a step much bigger than the rounding (every 100 for a small channel, every 10,000 for a big one).

**New Feed Item** reads RSS, Atom and JSON Feed from any **public https address** and gives the flow `{{feed.title}}`, `{{feed.link}}`, `{{feed.author}}`,
`{{feed.summary}}` (plain text), `{{feed.published}}`, `{{feed.image}}`, `{{feed.id}}` and `{{feed.name}}`. The editor shows the exact address it will read.

* **The first look only remembers what is there.** Posts that already exist when you switch the flow on are not announced. After that each new post is announced
  **once**, oldest first, even across restarts, and a post that appeared while the bot was off is announced when it is back (if the feed still lists it).
  **Switching a flow off forgets what it had seen** — when you switch it on again it starts fresh, so posts made while it was off are not announced.
* **Looks every N minutes** (at least 5; the operator can raise that). One request per address however many servers watch it. **At most 5** new posts are
  announced per look; if a burst is bigger the newest five are announced and the log says how many were left out.
* **A feed that cannot be read** (moved, down, not a feed, too big) is written to the server's log **once**, then the bot waits longer each time (5 minutes, up to 6 hours)
  and logs again when it works. Changing the address starts fresh.
* Text from a feed is only ever *text*: `{{…}}` in a title is shown as written, and `@everyone` in it pings nobody.

#### When YouTube's feed does not answer

With `YOUTUBE_API_KEY` set, a *New Feed Item* trigger on a YouTube channel has a backup: whenever the feed cannot be read, the bot asks YouTube's Data API for the channel's newest uploads instead.
There is nothing to change in the flow, and `{{feed.…}}` holds the same details.

* **Each video is still announced once**, also when the bot changes from the feed to the API or back, and across restarts. The log says once that the backup is in use.
* The feed is tried first every time, so the bot returns to it by itself.
* **What it uses of the key's daily allowance:** 1 unit per look, at most one look per channel every 15 minutes, so up to 96 units a day for a channel (Google gives a key 10,000 a day, shared with the subscriber triggers).
* **Getting a key** is free: in the [Google Cloud console](https://console.cloud.google.com) make a project, switch on *YouTube Data API v3* under *APIs & Services*, create an API key under *Credentials*, put it in `.env` and restart the bot.

Without a key nothing changes: the bot keeps trying the feed, and the Webhook trigger (fed by Zapier or similar) is the other way in.

**Webhook Received** gives the trigger a **secret address** (`https://your-bot/hooks/<43 characters>`), shown in the inspector after the first save, with **Copy** and
**Generate a new address** (the old one stops working at once). Anything that can send an HTTP `POST` can start the flow:

```
curl -X POST https://your-bot.example/hooks/<the address> -H 'Content-Type: application/json' -d '{"title":"New post","message":"Hello","url":"https://example.com/1"}'
```

The flow gets `{{webhook.body.title}}` (any field of the JSON or form, `{{webhook.body.user.name}}` for nested ones), `{{webhook.text}}` (everything as text),
`{{webhook.query.name}}` (a `?name=value` on the address), `{{webhook.method}}` and `{{webhook.contentType}}`. The bot answers `202` at once and runs the flow afterwards;
`404` is an unknown address, `405` any method but POST, `413` too big, `415` an unsupported content type (JSON, form or text are accepted), `429` too many calls, `409` the flow is off.
**Treat the address like a password**: whoever has it can start that flow (they cannot do anything else). A copied or imported flow gets its own new address, never the original's.

Eight starter flows are in **New flow → from template**: *YouTube upload announcer*, *Post announcer*, *Twitch live alert*, *YouTube subscriber milestone*, *Webhook alert* and the three counters (*YouTube subscriber counter*, *Twitch follower counter*, *TikTok follower counter*).

### Counting subscribers and followers

Three triggers run a flow when a count changes, with `{{…gained}}` (how many arrived), `{{…change}}`, `{{…previous}}` and the count itself:

| Trigger | Count | Where it comes from | Variables |
| --- | --- | --- | --- |
| *YouTube Subscribers Gained* | a channel's subscribers | YouTube's public count, through the operator's `YOUTUBE_API_KEY` (you give the channel ID) | `youtube.subscribers .gained .change .previous .channelTitle .channelId .url` |
| *Twitch Followers* | a connected channel's followers | the streamer's own permission (*Accounts → Connect Twitch*) | `twitch.followers .gained .change .previous .name .login .url .latest` |
| *TikTok Followers* | a connected account's followers | the creator's own permission (*Accounts → Connect TikTok*) | `tiktok.followers .gained .change .previous .name` |

Each has a **Run** setting: *Each time it goes up* (a thank-you message) or *Every time it changes* (a counter: it also runs when the count drops, and once when you switch the flow on so the number is right straight away).
The ready-made **YouTube / Twitch / TikTok counter** flows keep a channel named `💜 Followers: 4,321` up to date (pick the channel in the last node; Discord allows a channel to be renamed twice every 10 minutes, so the bot
shows the newest number as soon as it may). The existing *YouTube Subscribers* trigger (every N subscribers) is unchanged.

* **Counts, not people.** The platforms only tell us the total, so a look that finds 7 new followers runs the flow **once** with `{{twitch.gained}}` = 7, not seven times. The first look only remembers the count (except for *Every time it changes*).
* **Connecting an account.** Open **Accounts** in the top bar and press **Connect Twitch** or **Connect TikTok**. You are sent to the platform to approve one permission — reading the follower count — and come back. The bot never sees a password.
  A server can connect **several accounts of each platform** (a community with a few streamers); a Followers trigger has an **Account** setting — leave it blank for the first account that works, or pick one. Each account shows its latest count and when it
  was looked at, with a **Check now** button to look right away (at most six times a minute) — handy to see that a new connection works. If the first account is disconnected and another takes its place in a blank-account flow, the flow starts again
  from the new account's count instead of announcing a jump. Anyone who can manage the server can connect or disconnect. **Disconnect** tells the platform to drop the permission, and a server the bot leaves loses its connections.
* **`{{twitch.latest}}`** is the newest follower's name, so a thank-you can greet them. When several people follow between two looks, only the newest is named (the total still says how many).
* **How the tokens are kept.** The access and refresh tokens are encrypted in the database (AES-256-GCM, bound to the server and platform) and are never sent to the browser or written to the log. They are renewed by themselves; if the platform stops
  accepting one (the creator removed the permission, changed their password…), the account shows **Connect again**, the flows using it pause, and the log says so.
* **The bot operator sets up the apps once.** *Twitch*: the same free application as *Twitch Channel Live* (<https://dev.twitch.tv/console>) — add `BASE_URL/auth/twitch/callback` under *OAuth Redirect URLs*. *TikTok*: an app at
  <https://developers.tiktok.com> with **Login Kit** and the **Display API**, scopes `user.info.basic` and `user.info.stats`, redirect URI `BASE_URL/auth/tiktok/callback` (TikTok requires `https`). **Until TikTok has approved the app,
  only the test accounts listed on it can connect** — that is TikTok's rule, not the bot's. Then put the keys in `.env` (see the table above) and restart.
* **Looks.** Twitch at least every 1 minute (default 5), TikTok at least every 5 (default 15), YouTube at least every 15 (default 30). One request per server however many flows use it.
* **YouTube is different on purpose.** It needs no connecting, but YouTube **rounds** public counts to three significant figures once a channel has more than 1,000 (so a big channel moves in jumps, never one by one) and a channel may hide its count.

### Running one flow from another

Steps that several flows need — “give points”, “write to the mod log”, “check the person is verified” — can live in one place:

1. In any flow, add the trigger **Called by Another Flow** and give it a **name** (`give-points`). Connect the shared steps to it. That flow must be switched **on**.
2. Wherever you need those steps, add **Run Flow** (*Connect*) and pick the name. Under **Values to pass** give it what it needs (`amount` = `{{option.amount}}`).

```
/daily ─▶ Run Flow “give-points” (amount = 50) ─▶ Send Message: "You now have {{var.total}} points"
                    │
Called by Another Flow “give-points” ─▶ Math: {{user.vars.points}} + {{arg.amount}} → total (remember per user)
```

* **It is the same run.** The called steps know who started the flow, the channel and every `{{var.…}}` the caller had, and what they store in `{{var.…}}` is there when the caller carries on —
  that is how they hand something back. The passed values are `{{arg.<name>}}` there, and are gone again afterwards. They can answer the command or button too.
* **Run Flow waits** until the called steps are done. If one of them fails with nothing on its own **On error** output, *Run Flow* follows **its** On error output.
* The trigger can be in the same flow or in another one of the **same server** — never another server's. If two triggers have the same name, the older flow answers and the log says so.
* Buttons the called steps send belong to the flow they are in, so they keep working. Switching off the calling flow **or** the called flow stops a run that is in the middle.
* A flow may run itself, up to **20 deep** — past that the block follows On error, so a mistake cannot go on forever.

### HTTP requests

The **HTTP Request** block (*Connect*) asks a website or an API for something, or sends something to it: `GET`, `POST`, `PUT`, `PATCH` or `DELETE`, with your own headers and JSON, form fields or text.
Later nodes get `{{http.status}}`, `{{http.ok}}`, `{{http.text}}` and — when the answer is JSON — `{{http.body.<field>}}` (`{{http.body.user.name}}` for nested ones).

**It is off by default.** The bot operator switches it on with `ENABLE_HTTP_REQUEST=true`; until then the block shows a 🔒 in the palette and a flow that uses it follows **On error**.
An operator who hosts the bot for other people can also limit it to certain websites with `HTTP_REQUEST_ALLOWED_HOSTS`; a redirect is then only followed to a website that is on the list too.

* **In JSON, write values as `{{user.name | json}}`** — without quotes around them: `{"name": {{user.name | json}}}`. The filter adds the quotes and escapes what is inside, so a name with a `"` in it
  cannot break the JSON or sneak in fields of its own. JSON that is broken once the variables are filled in is not sent.
* **An error status** (400 and up) follows **On error** unless you untick that; the answer is still readable there (`{{http.status}}`, `{{http.body.message}}`).
* **What a site answers is only ever text**: a `{{…}}` in it is shown as written, and it is cut to size (512 KB read, 4,000 characters of text, long JSON trimmed).
* **Headers are stored with the flow**, so an API key you put there can be read by everyone who can edit this server's flows, and is part of an exported flow. `Host`, `Content-Length` and other
  connection headers cannot be set; at most 20 headers.
* **Only public https addresses**, through the same guarded fetcher as the feeds (see [Security model](#security-model)): no `http://`, no private or internal addresses, no way to reach the machine the bot runs on.
  At most 60 requests a minute per server and 10 seconds per request.

### Templates

`{{path}}` works in any text field. Add filters with `|`: `{{user.name | upper}}`, `{{option.reason | default:none}}`.

| | |
| --- | --- |
| `user.id .name .displayName .mention .tag .avatar .isBot` | who triggered the flow (or who the event is about) |
| `member.nickname .joinedAt .roleIds .permissions .boostingSince` | their server membership |
| `guild.id .name .icon .memberCount .boostCount .boostTier` | the server (`.icon` is the picture's address, blank if it has none, so it works in an embed's author icon, footer icon, thumbnail or image) |
| `channel.id .name .mention .type`, `message.id .content .url .after`, `role.*`, `emoji.*` | event details |
| `option.<name>` | slash-command options |
| `input.<id>`, `select.value`, `original.*` | forms, menus, the message that a button belongs to |
| `button.id`, `button.label`, `toggle.action` | the button that was pressed (*Button Clicked*), and whether *Toggle Role* added or removed the role |
| `boost.since`, `boost.days` | *Member Boosted / Stopped Boosting*: when they started, and for how many days they boosted |
| `transcript.messages .name .textName .bytes .truncated .dm .url .expires` | after *Save Transcript* (`name` is the `.html` file, `textName` the `.txt`, blank if left out; `url` is the web page's address and `expires` when it stops working, both blank if no link was made or it is kept forever) |
| `var.<name>` | run variable (or something saved by *Save … as variable*) |
| `user.vars.<name>`, `channel.vars.<name>`, `guild.vars.<name>` | remembered per-user / per-channel / per-server variables (`channel` is where the run happened) |
| `loop.index .item`, `error.message`, `cooldown.remaining`, `now.iso .date .time .timestamp` | misc |
| `leaderboard.text .rank .value .count .total .top.*` | after *Leaderboard* (see [Leaderboards](#leaderboards)) |
| `target.id .name .displayName .mention .avatar .isBot` | *Right-Click Command*: the member it was used on (for a message: its author) |
| `arg.<name>` | in the steps behind *Called by Another Flow*: the values the *Run Flow* block passed |
| `http.status .ok .text .body.<field> .type` | after *HTTP Request* |
| `failure.flow .node .message .time .flowId` | *Flow Failed*: the run that failed |
| `thread.id .mention .name`, `purge.count`, `message.before` | after *Create Thread*, after *Delete Messages (bulk)*, and in a *Message Edited* flow |
| `executor.*`, `reason`, `timeout.*` | moderator details for kick/ban/timeout triggers |
| `feed.title .link .author .summary .published .image .id .name` | *New Feed Item*: the new post (`title` is blank for Mastodon and Bluesky posts) |
| `webhook.text .body.<field> .query.<name> .method .contentType` | *Webhook Received*: what was sent |
| `youtube.subscribers .milestone .previous .channelTitle .channelId .url` | *YouTube Subscribers* |
| `twitch.user .login .title .game .viewers .url .thumbnail .started .id` | *Twitch Channel Live* |
| `youtube.gained .change`, `twitch.followers .gained .change .previous .name .login .url .latest`, `tiktok.followers .gained .change .previous .name` | the count triggers (see [Counting subscribers and followers](#counting-subscribers-and-followers)) |

Filters: `default:x`, `upper`, `lower`, `trim`, `length`, `json`, the text, list and date filters in the next table, and the maths filters below.
Filters chain left to right. Substituted text is never evaluated again, so member-supplied text cannot inject templates.

| Filter | What it does | Example |
| --- | --- | --- |
| `replace:this,that` | swaps every `this` for `that` (exactly as written; leave `that` out to remove it) | `{{channel.name \| replace:-," "}}` |
| `truncate:N` | cuts text to `N` characters and ends it with `…` (100 if you give no number) — handy for Discord's length limits | `{{option.reason \| truncate:200}}` |
| `capitalize` | makes the first letter a capital | `{{user.name \| capitalize}}` |
| `split` / `split:;` | turns text into a list, at commas (or at what you name) | `{{option.choices \| split \| length}}` |
| `join` / `join:" · "` | turns a list into text | `{{member.roleIds \| join:" "}}` |
| `first`, `last`, `at:N` | one item of a list (`at:1` is the first, `at:-1` the last) | `{{option.choices \| at:2}}` |
| `random` | one item of a list, picked at random | `{{option.choices \| random}}` |
| `date` / `date:R` | a date as a Discord timestamp, which every reader sees in their own time zone | `{{member.joinedAt \| date:R}}` → “3 months ago” |

* A **list** is a list you stored (*Set Variable → Append to list*), a JSON list, or plain text with one item per line or comma — the same reading as the *Loop* block.
* **Quotes** keep commas and spaces: `replace:", "," · "`. A `|` cannot be part of what you write after the colon.
* **`date`** reads an ISO date (`{{member.joinedAt}}`, `{{now.iso}}`, `{{feed.published}}`…) or a number of seconds or milliseconds, so maths works first:
  `Ends {{now.timestamp | add:3600 | date:R}}` shows “Ends in an hour” and counts down by itself. Styles are Discord's: `t` `T` (time), `d` `D` (date), `f` `F` (date and time — `f` is the
  default) and `R` (relative); `date:unix` gives the plain number of seconds and `date:iso` the ISO date. Anything that is not a date is left as it was.
* The number after `truncate:` and `at:` can be a variable (`at:loop.index`), like the maths filters.

### Remembered variables

**Set Variable**, **Get Variable** and the **Math** block's *Also remember it* can keep a value between runs in three places:

| Scope | One value for… | Read it as | Typical use |
| --- | --- | --- | --- |
| **Server** | the whole server | `{{guild.vars.<name>}}` | a global counter, a setting |
| **Channel** | each channel | `{{channel.vars.<name>}}` | a counter per ticket channel, the ID of the panel message that lives in that channel |
| **Per user** | each member | `{{user.vars.<name>}}` | coins, points, a streak |

* The **Channel** field of the node is optional: blank means **the channel where the run happened**. A run that has no channel (a schedule, webhook or feed alert
  without a channel picked, a member joining…) needs the field filled in, otherwise the node follows its **On error** output.
* **Get Variable** can read another channel's or member's value by filling the same field.
* A channel's variables are **forgotten when the channel is deleted**. The **Remembered variables** dialog in the editor lists, edits and deletes all of them; the
  variable limits (`LIMIT_VARS_PER_GUILD`, `LIMIT_VAR_VALUE_BYTES`) count every scope together.

### Leaderboards

The **Leaderboard** block (*Variables*) ranks members by a **per-user variable** — points, coins, XP — and hands the result to the next nodes:

| Variable | Is |
| --- | --- |
| `{{leaderboard.text}}` | the top places, one per line, ready for a message or an embed description |
| `{{leaderboard.rank}}`, `{{leaderboard.value}}` | where one member stands and their value — whoever started the flow, or the member you fill in. Both are blank when they have no value |
| `{{leaderboard.count}}`, `{{leaderboard.total}}` | how many places are listed / how many members are ranked in all |
| `{{leaderboard.top.mention}}`, `.top.id`, `.top.name`, `.top.value` | the member in first place |

* **Each line** is written once and filled in for every place with `{{entry.rank}}`, `{{entry.mention}}`, `{{entry.name}}`, `{{entry.id}}` and `{{entry.value}}`; filters work
  (`{{entry.value | commas}}`). The default is `**1.** @mia — 1,500`.
* Up to **25 places**, highest or lowest first. **Only numbers are ranked** (a number stored as text counts); equal values always come out in the same order.
* `{{entry.mention}}` shows the right name even for someone who left; `{{entry.name}}` says *Unknown member* for them. Put the board in an **embed** if you do not want the people on it pinged.
* The **Levels and leaderboard** template is a complete example: 15 XP for chatting (at most once a minute, needs the Message Content intent), a message when someone reaches a new level,
  and `/rank` and `/leaderboard`.

### Doing maths

Three tools, from smallest to biggest — pick the one that fits:

| You want to… | Use |
| --- | --- |
| change a number you already **store** (add one to a counter, subtract points) | **Set Variable** → *Add* / *Subtract* / *Multiply* / *Divide* / *Calculate expression* |
| **calculate a new value** from any values and use it in the next nodes (optionally remember it) | the **Math** block (*Variables* category) |
| show a calculated number **inside text** without adding a node | maths filters in `{{ … }}` |

**Maths filters** (any text field): `add:N`, `sub:N`, `mul:N`, `div:N`, `mod:N`, `min:N`, `max:N`, `abs`, `floor`, `ceil`,
`round` / `round:2`, `fixed:2` (keeps trailing zeros: `3.50`) and `commas` (`1234567` → `1,234,567`). The number after the colon
can be a number **or a variable** (`add:var.bonus`, `mul:guild.vars.rate`).

```
Joined so far: {{guild.vars.joins | default:0 | add:1 | commas}}
Price with tax: {{var.price | mul:1.2 | fixed:2}}
```

* An **empty or missing** value counts as `0`, so the first time works without any set-up. Text that is not a number, dividing by
  zero, or a result that is not a finite number leaves the value **as it was** (a text field has nowhere to show an error). Use the
  **Math** block when you want to be told.
* Results are tidied to 12 significant digits, so `0.1 + 0.2` shows `0.3`.

**The Math block** has two modes. *Two values*: a first value, an operation (`+ − × ÷`, remainder, power, smaller, larger) and a
second value. *Formula*: one line such as `({{var.score}} + 10) * 2` (`+ - * / % ^`, brackets, `round floor ceil abs sqrt min max`).
Either way the answer is available to the next nodes as `{{var.<name>}}` (the name you give under **Save result as**), can be
rounded, and — with **Also remember it** — is saved as a server, channel or per-user variable under the same name. A blank value counts as
`0`; a real problem (text, ÷ 0, a broken formula) follows the block's **On error** output.

**Recipes** (both are in the *New flow* templates — pick the channel, switch on):

* **Member counter** — *Member Joined* and *Member Left* → *Update Channel* named `👥 Members: {{guild.memberCount | commas}}`
  (needs the Server Members intent).
* **Join counter** — *Member Joined* → **Math** (`{{guild.vars.joins}}` + 1, remembered as the server variable `joins`) →
  *Update Channel* named `Joined so far: {{var.joins | commas}}`.

**Renaming a channel has a Discord limit.** Discord only allows about **two name/topic changes per channel every 10 minutes**.
The bot counts its own changes: the first two are made at once, and while the limit is used up the *newest* name is held and made
**once** when Discord allows it (the log says *"…is held back; the newest one is applied in about N minutes"* and later
*"The held change … was made"*). Runs never hang, the counter never runs behind, and the channel always ends with the latest
number. Held changes are forgotten if the bot restarts or is removed from the server. Other channel settings (slowmode, parent,
NSFW, permissions) are never held back.

## Using it on a phone

The dashboard, the flow editor and the page builder work on a phone (and the public pages you publish always did).

* **Menu.** ☰ opens the list of flows, pages and nodes as a drawer; picking something closes it. Variables, Pictures, logs and Log out are under ⋯.
* **Flows.** The canvas gets the whole screen and starts at the first trigger, at a readable size — drag to pan, pinch to zoom. Tap a node to edit it in a
  sheet from the bottom (✕ closes it), tap a **Nodes** entry to add one, and drag from one dot to another to connect (the dots are bigger on touch screens).
  Dragging a node off the palette is a desktop nicety; tapping works everywhere.
* **Pages.** Three tabs at the bottom — **Blocks**, **Preview**, **Settings**. Tapping a block opens its settings.
* Fields are 16 px, so iOS does not zoom the page in when you type. Logs start hidden on a phone.
* Building a big flow is still easier on a larger screen; the phone layout is for checking, tweaking and switching things on and off.

## Pages & forms

Open the **Pages** tab → **+ New page** (start from *Landing page*, *Staff application form*, *Contact form*, *Rules & verification*
or blank). Add blocks from the left, arrange them with ↑ ↓, edit them on the right, and watch the **live preview** — it is rendered by
exactly the same code as the public page. Press **Publish** and share the link:
`https://your-site/s/<serverId>/<address>`. Pages start as drafts. Block reference: [docs/BLOCKS.md](docs/BLOCKS.md).

**Draft and live.** **Save** only saves your *draft* — visitors keep seeing the last **published** version until you press **Publish
changes** (which saves first if you have unsaved edits). The status chip says where you are: *Draft*, *Published*, or *Changes not live*
(also shown as an amber dot in the page list). **Discard changes** (under **More**) goes back to the published version, **Unpublish**
takes the page offline and keeps your draft. Publishing is refused while the page has real problems (for example a form with no questions).
The address and *who can open the page* are not versioned: they apply as soon as you save. Responses and the CSV use the questions
visitors actually answered (the published form). Pages made before drafts existed keep serving exactly what they served, because the
database upgrade turns their current content into the published version.

**Link previews.** When a page link is pasted into Discord it shows a card: title, description, picture and an edge in your accent colour.
It works with no setup (the description comes from your hero subtitle or first text, the picture from your hero or the server icon); under
**Page settings → Link preview** you can write a description and choose a preview picture, with a small mock of the card. Pictures need a public
`BASE_URL`, and Discord may keep showing an old preview for a while.

**Who can open a page.** Under **Page settings → Who can open this page**: *anyone with the link* (default), *members of this server*, or
*members with one of these roles* (any one is enough). Visitors log in with Discord as for forms; membership and roles are checked live through the
bot (cached up to a minute, so a new role can take that long to count). The rule also covers the page's forms and thank-you page. It **fails closed**:
an empty role list, a deleted role or a failed lookup all refuse. Refusals show no page title, content or link-preview tags, so pasting the link
reveals nothing. Note that **pictures on a gated page can still be opened by their direct link** (they are shared with Discord messages).

**Forms.** A *Form* block has questions (short/long answer, number, dropdown, radio buttons, checkboxes, a single “I agree” box,
date), each optionally required with min/max. Options per form: only members of the server may submit (checked live through the
bot), one response per person, a wait between responses, save responses (or not), and what happens afterwards — a thank-you message
or a redirect to another address. Visitors **must log in with Discord** (we only ask for their identity, not their server list).

**Reacting to a submission.** In a flow use the **Form Submitted** trigger and pick the form. The answers are `{{form.<question id>}}`,
`{{form.summary}}` is every answer as text, and `{{user.*}}`/`{{member.*}}` describe the person who submitted:

```
Form Submitted ─▶ Send Message (to #staff-applications): "New application from {{user.mention}}\n{{form.summary}}" ─▶ Give Role
```

**Responses.** The editor's **Responses** button lists what people sent (delete any entry) and downloads a **CSV**. If “Save
responses” is off, no answers are stored — only, when “one response per person” or a wait is on, a receipt (who and when) so those
rules still work. Deleting a page erases its responses.

### Pictures

Any image field — a page's hero background and image blocks, and the **Image** / **Thumbnail** of a *Send Message* embed — has a
**Choose…** button that opens the server's picture library (also reachable from **Pictures** in the top bar). Upload one or several
pictures with the button or by dropping files (PNG, JPEG, WebP or GIF). Every upload is **re-encoded on the server**: the real format is
checked (SVG and HTML are refused whatever they are called), photo metadata such as GPS location is removed, rotation is applied,
big pictures are shrunk to at most 2400 px and everything is stored as WebP (animated GIFs stay animated). The library shows each
picture's size and **where it is used**, and asks before deleting one that is in use (a page then shows nothing in that spot and the
editor flags it; a message node fails with a clear error).

Pictures are public by address — anyone who has the link can open it — because pages and Discord must be able to load them:
`https://your-site/i/<serverId>/<id>.webp`. The id is 16 random characters and only that server's pictures resolve under its id.
In **messages**, Discord downloads the picture from your site, so `BASE_URL` must be a public address (not `localhost`); pages work anywhere.
Pictures belong to one server: a flow exported to another server keeps its `upload:` reference but the picture must be uploaded there
again (the node then reports it clearly). Optional caps: `LIMIT_UPLOAD_BYTES`, `LIMIT_UPLOADS_PER_GUILD`, `LIMIT_STORAGE_BYTES_PER_GUILD`. Uploads need the `sharp` image
library (installed with `npm install`; if it cannot load on your platform, only uploads are disabled).

**Safe by construction.** Pages are data, never HTML: everything is escaped, links must be `https` and images are uploaded pictures or `https`, there is **no
JavaScript on public pages** (and the CSP forbids it), every page carries a footer saying it was made by the server’s admins and
not Discord, forms show what data is shared, and there is deliberately no password field. Submissions need a Discord login, a
per-form CSRF token, a same-origin request, and are rate limited (10 per minute per visitor, 60 per IP). Visitor logins are a separate
kind of session that can never reach the dashboard API.

## Security model

This is a multi-tenant service: many servers share one bot process, so isolation is enforced in code and covered by tests.

* **Login**: Discord OAuth2 (`identify guilds`) with a one-time `state` cookie. The access token is used once, **revoked and
  never stored**; sessions are random ids (only a hash is kept) in `HttpOnly; SameSite=Lax` cookies.
* **Authorisation**: every server-scoped request re-checks, live through the bot, that you are the owner/Administrator
  (cached ≤ 60 s). Stale sessions cannot keep access after a demotion. Flow lookups are always filtered by server id.
* **CSRF**: state-changing requests must come from `BASE_URL`'s origin; security headers + a strict CSP are sent (scripts only from
  this site; the dashboard allows `https:` images so the page preview can show the pictures you add — public pages themselves allow no script at all
  and load images only from this site or over `https`).
* **Execution isolation**: executors only resolve channels, roles and members through the flow's own server and re-check
  ownership, so pasting a foreign id does nothing. DMs go only to members of that server. Variables are per server
  (server, channel or user *within* a server; there is deliberately no global scope). The live log is per server and memory only; of a failed run only the flow, the step and the reason are kept (the newest 100 per server), and only that server's admins can read or delete them.
* **Public pages** (the only unauthenticated surface): rendered from structured data with everything escaped and URLs validated
  (`javascript:`/`data:`/credential-carrying links refused), served with a no-script CSP, `X-Frame-Options: DENY` and
  `Referrer-Policy: same-origin`; unpublished, unknown and other-server pages are indistinguishable 404s; “check, then insert” for
  one-per-person rules is atomic so simultaneous submissions cannot both pass; CSV exports defuse spreadsheet formulas.
* **Gated pages** (members / roles): one check guards the page, its form submission and the thank-you page; anything unexpected refuses; refusals
  and login prompts carry no title, content or preview tags and are `noindex`/`no-store`. Not gated: pictures, which stay reachable by link.
* **Uploaded pictures**: never served as sent — decoded, stripped of metadata and re-encoded as WebP by the server (only pixels we
  encoded reach a visitor; no SVG, no polyglot files), refused from their header when they declare an absurd size, at most two decoded
  at once. Files are named by random id, never by the uploaded name; paths are built only from validated ids; each picture is looked up
  by `(id, server)`, so another server's id is a 404. Served with `nosniff`, a sandboxing CSP and no cookies. Caps are race-free.
  As with any host that lets people upload images: you are the operator, so cap uploads (`LIMIT_*`) if you host for strangers.
* **Saved transcripts** (`/t/<id>`): public to whoever holds the link — a random 32-character id is the only secret. Wrong, deleted and expired ids are
  the same page; served with a no-script sandbox CSP, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `noindex` and `no-store`, rate-limited
  per IP, with no cookies. The page is the transcript builder's own escaped output, and it is deleted after `TRANSCRIPT_RETENTION_DAYS` (default: never — that is the operator's call).
* **Safe defaults**: `@everyone`/role pings are off unless a node opts in; audit-log reasons say `[Flow name]`;
  user-supplied regexes run under a hard timeout (a catastrophic pattern cannot freeze the bot).
* **Limits**: none by default — see [Limits](#limits) for the caps you can turn on (recommended when hosting for others).
  The login and dashboard-API rate limits are always on.
* **Outbound requests** (feeds, YouTube, Twitch — and the *HTTP Request* block, when the operator has switched it on) go through **one guarded fetcher**; nothing else in a flow can reach the network.
  Only `https` on the standard port, no user names or passwords in the address, no raw IP addresses or local names. The name is resolved by the fetcher itself and
  the connection is refused if *any* answer is a private, loopback, link-local (`169.254.169.254`), shared, multicast or reserved address — IPv4 and IPv6, including mapped and
  NAT64/6to4/Teredo forms — checked on **every** connection, so a name that changes its answer later (DNS rebinding) is caught. Redirects are followed by hand (3 at most), each
  hop judged again; 10 s per request; the answer is cut off at 1 MB counted after decompression. Feeds are read by a small parser that never expands entities or DTDs, so
  “billion laughs” and XXE files are inert. Feed text is plain text, feed links must be http(s) and pictures https.
* **The HTTP Request block** is the one place where a flow author chooses the address, so it is **off unless `ENABLE_HTTP_REQUEST` is set** and stays inside the same fetcher: it cannot reach private, loopback or
  metadata addresses, cannot set connection headers or put a line break in a header, is counted per server (60 a minute at most), and a request that carries a header or a body is never redirected to
  another website. Its answer is reshaped into bounded plain data and is never read as a template. What it cannot protect is what the flow author sends on purpose: with it on, people who can edit a
  server's flows can make the bot call any public API with their own keys — set `HTTP_REQUEST_ALLOWED_HOSTS` if you host for strangers.
* **Run Flow** only finds triggers of the same server, shares one run (so every limit counts once), and stops at 20 flows deep.
* **Webhooks** (the only other unauthenticated way in): a 256-bit random address per trigger (its own table, never in the flow, never exported or copied), compared only by lookup;
  its own small body limit, JSON/form/text only, rate limits per address and per IP (with a stricter one for wrong guesses), the payload is reshaped to plain data (depth, key count
  and string length capped, `__proto__` dropped) and treated as text, never as a template.
* **Connected Twitch / TikTok accounts**: connecting is a dashboard request (signed in, same origin, you can manage that server) that makes a random one-time `state`, keeps only its **hash** in the database
  for 10 minutes and sets a `HttpOnly; SameSite=Lax` cookie with it; the return trip is accepted only if the cookie matches, the state is unused, unexpired and made for that platform, **the same person is still
  signed in**, and they can still manage that server — otherwise it connects nothing. Access and refresh tokens are sealed in the database with AES-256-GCM (bound to server, platform and account, so a copied value
  does not open for another row), opened only for the request that needs them, never sent to the browser and never written to the log; refreshing is single-flight because refresh tokens rotate. A failed connection
  sends back only a **fixed code** in the address (the dashboard owns the words, so a made-up link cannot put its own message on screen), and the guarded fetcher refuses to pass a request that carries a token, a cookie or a
  posted secret on to **another website** when a platform redirects it. Disconnecting asks the platform to revoke the permission; a server the bot leaves loses its accounts. Anyone who can manage a server can connect or disconnect its accounts.

## Hosting notes

The one-page start: [docs/START.md](docs/START.md). Full walkthroughs per platform (systemd, Docker, Caddy, panels…): [docs/SETUP.md](docs/SETUP.md). A `Dockerfile`, `docker-compose.yml` and `Procfile` are included.

* Put HTTPS in front (Caddy/nginx), set `BASE_URL=https://…` and `TRUST_PROXY=1`. Cookies become `Secure` automatically.
* One process, no sharding — fine up to a couple of thousand servers. The bot caches everything discord.js caches by default.
* Back up `DATA_DIR/flowbot.sqlite`, `DATA_DIR/uploads/` **and** `DATA_DIR/transcripts/` together (a database row without its file shows a missing picture, or a transcript page that “isn't available”). With MongoDB, Firebase or Cloudflare D1 configured, **everything is in that database** — flows, variables, pages, connected accounts, and also the pictures and saved transcripts (kept in small pieces, with recent ones remembered in memory) — so back up that database with its own tools and `DATA_DIR` needs no backup. That also makes a host whose disk is wiped on every restart (Heroku, a Cloudflare container, a free Render service) workable; the pictures and transcripts take space in the database, so on a small free plan set `LIMIT_STORAGE_BYTES_PER_GUILD` / `LIMIT_UPLOADS_PER_GUILD` and `TRANSCRIPT_RETENTION_DAYS`.
  **`npm run backup`** does exactly that while the bot is running: it makes a dated folder under `DATA_DIR/backups/` with a consistent copy of the database plus the pictures and transcripts, and keeps the newest 7
  (`npm run backup -- --keep 14 --out /mnt/other-disk/flowbot`). Run it from cron / Task Scheduler, or set `BACKUP_DAILY=true` and the bot makes the same backup itself once a day (`BACKUP_KEEP`, default 7, and `BACKUP_DIR`, default `DATA_DIR/backups`). Either way, copy the folder to another disk now and then. To restore, stop the bot and put the three things back in `DATA_DIR`.
  **`npm run check-storage`** tries a cloud database for real before you rely on it (handy with a temporary or free one): using the keys in `.env` it stores test files from 1 KB to 2 MB, reads each back, compares it byte for byte, deletes it, and prints what worked, how fast, and the biggest item it stored. It needs no Discord settings and leaves nothing behind. If the database refuses the default piece size it tries smaller ones and tells you which `DB_FILE_PIECE_KB` to set.
  Connected Twitch/TikTok accounts are sealed with `TOKEN_ENCRYPTION_KEY` (or `DISCORD_CLIENT_SECRET`): restore with the same key, or those accounts show “Connect again” (nothing else is affected).
  Deleting a server's flows/variables is up to you (data is kept if the bot is removed).

## Development

```bash
npm test          # ~1,300 unit + API + event + OAuth + backup + ... tests (fake Discord objects, in-memory SQLite, a fake clock, a pretend network and pretend Twitch / TikTok / YouTube)
npm run lint      # real mistakes only (unused or undefined names, duplicate keys…), not style
npm run build     # production web bundle → dist/
npm run e2e       # browser check against the demo server (CHROMIUM_PATH=/path/to/chrome if needed)
npm run docs      # regenerate docs/NODES.md from the catalog
npm run backup    # copy the database, pictures and transcripts into a dated folder (see Hosting notes)
npm run check-storage   # try the MongoDB / Firebase / Cloudflare D1 database from .env with real test files (see Hosting notes)
```

```
shared/   catalog.js (the registry of every node; the definitions live in nodes/: triggers, messages, members, channels, roles, variables, logic, connect) · commands.js (sub-commands, choice lists) · blocks.js (page blocks) · forms.js · render-page.js · page-meta.js (link previews) · validate.js · templates — used by the editor AND server
server/   app/api/auth/public (the /s pages) · hooks (the /hooks webhook addresses) · uploads + images (the /i pictures) · db (node:sqlite, or MongoDB / Firebase / Cloudflare D1) · engine/ (runner, templates, executors, responder, watchers) · net/ (the guarded fetcher) · feeds/ (feed parser, YouTube, Twitch, TikTok, the shared count logic) · accounts (connected Twitch / TikTok accounts, sealed tokens) + connect (the approval round trip) · bot/ (events, commands)
web/      React + @xyflow/react editor
test/     node:test suites · e2e/ (Playwright) · helpers/fakes.js
```

GitHub Actions (`.github/workflows/ci.yml`) runs lint, build, the unit tests and a check that `docs/` is up to date (on Node 22 and 26), and the browser checks on every push to `master` and every pull request.

Adding a node type = one entry in the matching file of `shared/nodes/` (`catalog.js` collects them all) + one executor in `server/engine/executors/` (a test fails if a
node has no executor).

## Smoke test against real Discord

Not yet automated — please run through this once on a test server. (Done on a real server on 21 November 2026, with throw-away flows: logging in, posting a message and an embed, one button press, one slash command, and a flow of
logic blocks. No line below is fully covered by that.)

- [ ] Login works, the server appears, *Add bot* link opens the right server.
- [ ] `/ticket` template: channel is created privately, the reply is ephemeral, **Close** saves a transcript and deletes the channel.
- [ ] A slash command that takes > 3 s still answers (auto-defer).
- [ ] Button role panel: ▶ Run posts the panel; each button toggles its own role (press three times: added, removed, added).
- [ ] Ticket panel: ▶ Run posts the panel; pressing **Open a ticket** twice quickly gives one private channel, one private
      reply and one “please wait” message; **Close ticket** mentions the person who opened it and deletes the channel.
- [ ] Transcript link: on your real domain, with a log channel picked and *a link* or *both* chosen, **Close** posts an **Open transcript** button there and DMs the opener the same; the button opens the page in a
      browser **without logging in** (try a private window), and shows the conversation. Check how Discord shows the button on a phone too.
- [ ] Transcript retention: with `TRANSCRIPT_RETENTION_DAYS` set, a transcript older than that shows “This transcript isn't available” (it goes within the hour even if the clean-up has not run), its file is gone from
      `DATA_DIR/transcripts/` after the next hourly clean-up, and newer ones still open. With it unset (`0`), nothing is deleted.
- [ ] Transcript files: with *files* or *both*, **Close** posts an `.html` and a `.txt` file there and DMs the opener both; open the `.html` in a browser and the `.txt` in a text editor
      (with `ENABLE_MESSAGE_CONTENT_INTENT` on they show the text; off, they say the text is hidden). Check the `.txt` on a phone too, and
      that Discord accepts both files in the DM. With the opener's DMs closed the ticket still
      closes; with no log channel the ticket stays open and says why.
- [ ] Form questions: build a *Show Form* with one question of each type (text, dropdown with several choices, member picker, role picker, channel picker, file upload; one of them optional) and run it from a slash command.
      The pop-up opens and looks right on desktop **and** a phone, required questions cannot be skipped, and the answers come back as described in the Forms table (IDs for pickers, a link for the file).
      An older form with only text questions still opens.
- [ ] Boosts: boost the server with a test account → *Member Boosted Server* fires once (not again for a second boost); remove the boost
      → *Member Stopped Boosting* fires. Check it still fires for a member who was not cached (restart the bot first).
- [ ] Schedules: set *At a set time of day* two minutes ahead in your own time zone — the log shows one “▶ … Schedule” run in that minute
      and none after it; restart the bot and it does not run again. A cron schedule of `*/5 * * * *` runs on the clock (10:05, 10:10 …), and saving
      other flows does not delay an “Every 1 hour” schedule.
- [ ] On a real phone (iOS Safari and Android Chrome): log in, open a flow from ☰, pan and zoom, tap a node and edit a field (the page must not zoom), connect two
      nodes by dragging, add one from **Nodes**, save; open the page builder, switch the three tabs, publish; open a published page and its link preview.
- [ ] Role check: a *Condition* with “has the role” follows True for a member with the role and False without it; give and take the role and run again
      (it must notice at once); with Member set to someone else it looks at them; delete the role and it says “no” and the log warns.
- [ ] Feeds (needs the real internet): a *New Feed Item* on a YouTube channel ID, a subreddit and a Bluesky handle each log “Now watching …” within a minute and announce nothing;
      upload / post something and, within the interval, the flow posts it exactly once; restart the bot and it is not posted again. Point one at a wrong address and the log says why,
      once. An `http://` or `https://localhost/` address is refused in the editor.
- [ ] YouTube backup with a real `YOUTUBE_API_KEY`: on a host where YouTube's feed answers 404, a *New Feed Item* on a YouTube channel logs that YouTube's API is used instead and “Now watching …”, and announces nothing;
      upload a video → it is posted exactly once, within about 15 minutes; restart the bot → it is not posted again.
- [ ] Webhook: save a *Webhook Received* flow, copy its address, `curl -X POST` it with JSON → `202` and the message appears; *Generate a new address* → the old one answers `404`.
      Call it from Zapier/IFTTT/StreamElements once with a real X / TikTok / Instagram / Facebook / follower event and check which fields you can use.
- [ ] YouTube Subscribers with a real key: the log says the current count; a wrong key says the operator's key was refused (and never prints it). Twitch Channel Live with a real
      application: go live on a test channel → one announcement; stay live → none; end and start again → one more. With no key set the nodes show “not set up”.
- [ ] Connected accounts with a real Twitch application and a real TikTok app (needs the real internet and your own developer apps): *Accounts → Connect Twitch* sends you to Twitch, asks for one permission and returns with
      “Connected” and the channel's name; *Twitch Followers* (Run: every change) renames a channel to the follower count within a few minutes; follow from another account → it moves. *Disconnect* → the flow pauses, and the permission is
      gone from Twitch → Settings → Connections. The same for TikTok with an approved app (or a listed test account while it is in review): the count in the channel name matches the profile. Remove the permission on the platform's side → the account
      shows “Connect again” and the log says why. Restart the bot → the counters keep working without connecting again.
- [ ] Two accounts press the same panel button at the same time: each only sees their own variables.
- [ ] Change Buttons on a real message: post a panel with *Send Message* (save its ID), then run a flow with *Change Buttons* — *Add* a button with a Button ID and press it (a
      *Button Clicked* flow answers), *Add* one without an ID wired to an output and press it, *Disable* one (it greys out and cannot be pressed), *Enable* it again, *Remove* it by label,
      *Remove all buttons* (text stays), *Delete the message* (also on a message someone else posted, with *Manage Messages*). Check a message with a select menu keeps its menu, and that with **This message** a pressed button can change or delete its own message, while **A previous message** with a stored ID reaches an earlier one (and an empty ID is refused).
- [ ] *Panel that comes back if it is deleted* template: pick a channel in the Manual trigger, switch on, ▶ Run → the panel appears; delete it → it reappears within a second or two;
      restart the bot, delete it again → it still reappears; delete some other message → nothing happens.
- [ ] Embeds: *Send Message* with two embeds — one with an author (name, icon, link), a title link and a footer icon — and check Discord shows both, with the icons and links working.
      Then *Edit Message* on that message (“A previous message”): change **only** the description of embed 1 (everything else, embed 2 and the text stay), remove the footer, add a third embed,
      replace the text only, remove all embeds; and “This message” from a button press. Try an edit that would leave the message empty — it must be refused, not sent.
- [ ] Channel variables: with *Set Variable* (scope *Channel*) count something in two channels — each counts on its own; delete one channel and its variables disappear from the
      *Remembered variables* dialog.
- [ ] Counters: switch on the *Member counter* template, pick a channel, then have several people join/leave within a few minutes —
      the first two renames appear at once, the log says the next is held back, and about ten minutes later the name settles on the
      correct member count. Repeat with the *Join counter* (server variable `joins`); check `{{guild.memberCount}}` is right at the
      moment of a real join, and that a held rename never triggers a *Channel Updated* flow.
- [ ] Threads: *Create Thread* on its own, on a message, private with a member added, and as a forum post (with a first message); then *Send Message* into `{{var.thread}}`, *Update Thread* to rename,
      lock, close and reopen it, and *Delete Channel* on it. *Thread Created* runs for a thread a person starts and for a forum post, not for one the bot made. The bot needs *Create Public Threads* /
      *Create Private Threads* / *Send Messages in Threads* / *Manage Threads*.
- [ ] Moderation extras: edit a message → *Message Edited* gives the old and the new text (with the Message Content intent), and pasting a link (the preview appears) does not run it. *Pin Message* pins and unpins.
      *Delete Messages (bulk)* removes the last N, only one member's, keeps pinned ones, and leaves 15-day-old messages. *Voice: Move or Disconnect* moves, disconnects and server-mutes a member in voice.
- [ ] Sub-commands: two triggers `/ticket open` and `/ticket close` show up as one command in Discord and each runs its own flow; an option with **Picked from a list** only offers the list; one with
      **Typed, with suggestions** suggests while you type, including entries of the server variable it names (add one with a flow and type again).
- [ ] Right-click commands: one on a member and one on a message appear under Apps (desktop right-click, phone long-press), run with the right `{{target.*}}` / `{{message.*}}`, and a *Pin Message* with a blank ID
      pins the right-clicked message.
- [ ] History: change and save a flow twice → **History** lists two earlier versions; **Restore** shows the older one on the canvas as unsaved, **Undo** brings the current one back, and saving the restored
      one makes it live. Restart the bot → the versions are still there.
- [ ] Failed runs: break a flow on purpose (a *Give Role* with a deleted role) and run it → it appears under **Logs → Saved errors** and is still there after a restart; the *Error alerts* template posts
      it in the channel you picked, once, even though the alert flow itself could fail.
- [ ] Message preview: the preview under *Send Message* matches what Discord shows for the same message (two embeds, an author icon, fields, buttons).
- [ ] Run Flow: a command flow runs a *Called by Another Flow* trigger in another flow with a value passed; the reply uses a `{{var.…}}` the called steps stored. Switch the called flow off → the block follows On error.
- [ ] HTTP Request (set `ENABLE_HTTP_REQUEST=true` first, needs the real internet): `GET https://api.github.com/zen` answers with text; a JSON API fills `{{http.body.…}}`; `https://localhost/` and an `http://` address
      are refused; with the variable unset the block shows 🔒 and a flow using it follows On error.
- [ ] Use one Button ID in two flows: the log warns that the newer flow is ignored for it.
- [ ] Member Joined (with the Members intent) greets and gives a role; Kicked vs Left is told apart (with *View Audit Log*).
- [ ] Reaction Added with message + emoji filter gives a role.
- [ ] A second admin account in *another* server cannot see or edit the first server's flows.
- [ ] Link preview: paste a published page's link into a Discord channel — the card shows the title, description and picture (needs a public `BASE_URL`).
- [ ] Draft vs live: edit a published page and save — the public page must not change until you press Publish changes.
- [ ] Gated pages: set a page to a role; a member with the role opens it, a member without it is refused, a non-member and a logged-out visitor are asked to log in / refused.
- [ ] Pages: publish a page with a form; open it in a private window — **Log in with Discord** works on your real domain and returns
      you to the page; a member can submit; a non-member of a members-only form is told why; the Form Submitted flow reacts.
- [ ] A form with “redirect to another address” lands on that address; the response and its CSV appear in the dashboard.
- [ ] Pictures: upload a photo taken with a phone (it comes out upright, without location data); pick it for a page and open the
      public page in a private window; on your real domain, use an uploaded picture in a *Send Message* embed and check Discord shows it.
- [ ] `npm run backup` makes a dated folder under `DATA_DIR/backups/` with `flowbot.sqlite`, `uploads/` and `transcripts/` (try it while the bot runs); a database restored from it opens, and old backups beyond `--keep` disappear.
- [ ] `npm run check-storage` against your own MongoDB / Firebase / Cloudflare D1: every line is ticked, it ends with “All good”, and the database holds none of its test files afterwards (with a wrong key it says what to check instead).
- [ ] With MongoDB / Firebase / Cloudflare D1 (needs your own account): upload a picture in *Pictures*, show it on a page and in a message, save a ticket transcript with a link; then restart the bot **with an empty `DATA_DIR`** — the picture still shows and the transcript link still opens, and nothing appears in `DATA_DIR/uploads` or `DATA_DIR/transcripts`. Delete the picture and the link's transcript: both are gone from the database.
- [ ] `DATA_DIR/uploads/` and `DATA_DIR/transcripts/` are part of your backup (with the local database); restoring the database and the folders together brings the pictures and the transcript links back.
- [ ] Bot restarts: an old button still works and still knows who opened its ticket (`{{original.user.mention}}`); slash commands are not re-registered needlessly.
- [ ] Build a flow that loops forever (two Log nodes pointing at each other), run it, confirm other commands still answer,
      then switch the flow Off and confirm it stops.

## Ideas not done yet

Page columns/nesting, picture cropping and alt-text suggestions, custom domains, page analytics, email/webhook notifications for forms, watching X/Instagram/Facebook posts directly (needs each account's own consent), instant Twitch follower alerts (Twitch can push them, but that needs a public address and a subscription to keep alive; the bot checks every few minutes instead), exact YouTube subscriber counts (needs the channel owner's Google login), sub-command groups, a side-by-side comparison of two versions of a flow,
sharding.

---

made by itsmemusicchilly
