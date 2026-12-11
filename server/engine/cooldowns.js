// When each Cooldown block lets a flow run again. With a database the end times are saved, so restarting the bot does not
// let everyone skip a cooldown; without one (unit tests, the demo server) they are kept in memory only.
// The database is only read the first time a cooldown is looked at; after that this process's own copy is used, since one
// bot process owns the database (see server/db/document.js).

const MAX_IN_MEMORY = 5000;

export class Cooldowns {
  /** @param {{db?: object|null, now?: () => number, logger?: {log: Function}|null}} [options] */
  constructor({ db = null, now = () => Date.now(), logger = null } = {}) {
    this.db = db;
    this.now = now;
    this.logger = logger;
    this.map = new Map(); // "guildId|key" -> end time (0 = known to have none)
  }

  /**
   * Starts the cooldown unless it is already running.
   * @returns {number} 0 when the run may go on (and the cooldown has started), otherwise the milliseconds left
   */
  take(guildId, key, ms) {
    const now = this.now();
    const until = this.#until(guildId, key, now);
    if (until > now) return until - now;
    const next = now + ms;
    this.#remember(guildId, key, next, now);
    if (this.db) {
      try { this.db.setCooldown(guildId, key, next); } catch (err) {
        // a database hiccup must not stop the flow; the cooldown still holds until the bot restarts
        this.logger?.log(guildId, 'warn', `Could not save a cooldown: ${err?.message || err}`);
      }
    }
    return 0;
  }

  /** Forgets every cooldown (tests use it to pretend time has passed). */
  clear() {
    this.map.clear();
    this.db?.pruneCooldowns(Number.MAX_SAFE_INTEGER);
  }

  /** Removes ended cooldowns from the database (hourly housekeeping) and from memory. */
  prune() {
    const now = this.now();
    for (const [k, v] of this.map) if (v <= now) this.map.delete(k);
    return this.db ? this.db.pruneCooldowns(now) : 0;
  }

  #until(guildId, key, now) {
    const id = `${guildId}|${key}`;
    if (this.map.has(id)) return this.map.get(id);
    let until = 0;
    if (this.db) {
      try { until = this.db.getCooldown(guildId, key, now) ?? 0; } catch (err) {
        this.logger?.log(guildId, 'warn', `Could not read a cooldown: ${err?.message || err}`);
        return 0; // not remembered, so the next run asks the database again
      }
    }
    this.#remember(guildId, key, until, now);
    return until;
  }

  #remember(guildId, key, until, now) {
    if (this.map.size >= MAX_IN_MEMORY) for (const [k, v] of this.map) if (v <= now) this.map.delete(k);
    this.map.set(`${guildId}|${key}`, until);
  }
}
