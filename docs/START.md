# Start here

One page, from nothing to a bot that answers in your server, on your own computer. It takes five steps. When you want it to stay online day and night, move on to the [setup guide](SETUP.md).

**You need** [Node.js](https://nodejs.org) 22.13 or newer (check with `node -v`), [Git](https://git-scm.com), and a Discord server where you are an administrator.

## 1. Make the bot in Discord

Open <https://discord.com/developers/applications>, press **New Application**, and collect three values:

| Where | What to copy | Its name in step 3 |
| --- | --- | --- |
| **General Information** | Application ID | `DISCORD_CLIENT_ID` |
| **Bot** → **Reset Token** | the token | `DISCORD_TOKEN` |
| **OAuth2** | Client Secret | `DISCORD_CLIENT_SECRET` |

Still under **OAuth2**, add this under **Redirects** and save: `http://localhost:3000/auth/callback`

The token and the secret are passwords: never share them or show them in a screenshot.

## 2. Download it

```bash
git clone https://github.com/itsmemusicchilly/Chill-Flow-Bot.git
cd Chill-Flow-Bot
npm ci
npm run build
```

## 3. Fill in the settings

Copy the file `.env.example` to a new file called `.env` (`cp .env.example .env`, or `Copy-Item .env.example .env` in PowerShell). Open it in any text editor, put your three values after the `=` signs, and save. Everything else can stay as it is.

## 4. Start it

```bash
npm start
```

Leave that window open: closing it stops the bot.

## 5. Build your first flow

1. Open <http://localhost:3000> and press **Log in with Discord**.
2. Press **Add bot** next to your server, accept in Discord, come back and press **refresh**.
3. Open the server, press **+ New flow**, and pick the *Support tickets* template.
4. Fill in the highlighted fields and switch the flow **On**. Then type `/ticket` in your server.

## If something does not work

| What you see | What to do |
| --- | --- |
| **invalid redirect_uri** when you log in | The redirect from step 1 must be exactly `http://localhost:3000/auth/callback`. |
| `Missing required environment variable(s)` | `.env` is missing, is not next to `package.json`, or one of the three values is empty. |
| `An invalid token was provided` | Press **Reset Token** again and paste the new one into `.env`. |
| *The web UI has not been built yet* | Run `npm run build`, then `npm start`. |

More of these are under [common problems](SETUP.md#common-problems).

## Where to go next

* **Keep it online:** [setup guide](SETUP.md) for Windows, Linux, macOS, a Raspberry Pi, a NAS, a rented server and hosting sites.
* **Update it:** stop the bot, run `git pull`, `npm ci` and `npm run build`, and start it again. Your flows stay.
* **Back it up:** `npm run backup` while the bot runs, or `BACKUP_DAILY=true` in `.env`.
* **Alerts for YouTube, Twitch, Reddit and more:** [alerts from other platforms](../README.md#alerts-from-other-platforms).
* **Everything a flow can do:** [how flows behave](../README.md#how-flows-behave) and [all the blocks](NODES.md).

---

*made by itsmemusicchilly*
