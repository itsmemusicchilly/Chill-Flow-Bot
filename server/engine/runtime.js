// The runtime turns Discord events into flow runs. It owns the per-server trigger index and every limit that
// keeps one server from hurting the others (run rate, concurrency, action rate, step count).
import { ApplicationCommandOptionType, MessageFlags } from 'discord.js';
import { commandKey, menuKey, parseChoices, subOf, suggestChoices } from '../../shared/commands.js';
import { getOutputs, isTriggerType, NODE_TYPES } from '../../shared/catalog.js';
import { cronMatches, scheduleOf, zonedParts } from '../../shared/cron.js';
import { KEEP, LIMITS } from '../../shared/limits.js';
import { normalizeGraph, validateFlow } from '../../shared/validate.js';
import { integrationFlags } from '../../shared/platforms.js';
import { feedAdapter } from '../feeds/adapter.js';
import { tiktokFollowersAdapter } from '../feeds/tiktok-followers.js';
import { createTwitchAdapter } from '../feeds/twitch.js';
import { twitchFollowersAdapter } from '../feeds/twitch-followers.js';
import { youtubeAdapter } from '../feeds/youtube.js';
import { youtubeGainedAdapter } from '../feeds/youtube-gained.js';
import { safeFetch } from '../net/safe-fetch.js';
import { uid } from '../../shared/util.js';
import { ChannelEdits } from './channel-edits.js';
import { Cooldowns } from './cooldowns.js';
import { ComponentState } from './component-state.js';
import { parseButtonId, parseCustomId } from './custom-id.js';
import { runFlow } from './engine.js';
import { FlowAbort, friendlyError } from './errors.js';
import { RateLimiter, SelfActions } from './rate-limit.js';
import { Watchers } from './watchers.js';
import { autoDefer, finalize, newAck } from './responder.js';
import { MessageMemory } from './message-memory.js';
import { channelData, guildData, memberData, messageData, roleData, userData } from './serialize.js';
import { matches } from './triggers.js';
import { toList } from './template.js';

export const DEFER_AFTER_MS = 2200;
const MINUTE = 60_000;
const TICK_SLACK_MS = 250; // schedules are checked just AFTER a minute begins, never just before it
const MAX_CATCH_UP = 3; // minutes a stalled event loop may make up; a longer gap (the bot was off) is never replayed
const minuteOf = (ms) => Math.floor(ms / MINUTE) * MINUTE;
const EPHEMERAL = MessageFlags.Ephemeral;
/** Failed runs written to the database per server per minute: a flow that fails on every message must not turn into a write on every message. */
export const SAVED_ERRORS_PER_MINUTE = 30;
/** “Flow Failed” runs started per server per minute. */
export const FAILURE_RUNS_PER_MINUTE = 6;
/** Requests the HTTP Request block may send per server per minute, whatever the operator allows (it reaches other people's websites). */
export const HTTP_REQUESTS_PER_MINUTE_CEILING = 60;

export class Runtime {
  /**
   * @param {{db: import('../db.js').Database, logger: import('../logger.js').Logger, intents?: {members: boolean, messageContent: boolean}, uploads?: {publicUrl: (guildId: string, ref: string) => string},
   *          transcripts?: {save: Function, remove: Function, publicBase: boolean},
   *          clock?: {now?: () => number, setTimer?: (fn: () => void, ms: number) => any, clearTimer?: (timer: any) => void},
   *          fetcher?: Function, feedMinMinutes?: number, integrations?: {youtube?: string, twitch?: {clientId: string, clientSecret: string}, tiktok?: {clientKey: string, clientSecret: string}},
   *          accounts?: object}} deps
   *   `clock` is for tests: schedules read the time and set their timer through it. `fetcher` is the guarded fetcher the feed watchers use (a pretend one in tests).
   */
  constructor({ db, logger, intents = { members: false, messageContent: false }, uploads = null, transcripts = null, clock = {}, fetcher = safeFetch, feedMinMinutes = 5, integrations = {}, accounts = null }) {
    this.db = db;
    this.logger = logger;
    this.intents = intents;
    this.client = null;
    this.services = {
      db, logger, uploads, transcripts, intents,
      selfActions: new SelfActions(),
      channelEdits: new ChannelEdits(),
      cooldowns: new Cooldowns({ db, logger }),
      components: new ComponentState({ db }),
      messageMemory: new MessageMemory(),
      guard: { runs: new RateLimiter(() => LIMITS.runsPer10s, 10000), actions: new RateLimiter(() => LIMITS.actionsPer10s, 10000) },
      // the HTTP Request block: off unless the operator switched it on; the same guarded fetcher the feed watchers use
      http: {
        enabled: Boolean(integrations?.http?.enabled), allowedHosts: integrations?.http?.allowedHosts ?? [], fetch: fetcher,
        limiter: new RateLimiter(() => Math.min(HTTP_REQUESTS_PER_MINUTE_CEILING, LIMITS.httpRequestsPerMinute), MINUTE),
      },
      // a “Called by Another Flow” trigger of this server that is switched on, by its name (the Run Flow block)
      findCallable: (guildId, name) => this.index.get(guildId)?.callables.get(name),
    };
    // guildId -> { flows, triggers: Map<type, {flow,node}[]>, commands: Map<"name" | "name sub", {flow,node}>, menus: Map<"kind|name", {flow,node}>,
    //              buttons: Map<buttonId, {flow,node}>, callables: Map<name, {flow,node}> }
    this.index = new Map();
    this.flowsById = new Map();
    this.active = new Map();
    this.live = new Set();
    this.clock = { now: () => Date.now(), setTimer: (fn, ms) => setTimeout(fn, ms), clearTimer: (t) => clearTimeout(t), ...clock };
    this.schedules = new Map(); // "guild|flow|node" -> what one Schedule trigger needs to know between ticks
    this.ticker = null; // the one timer that wakes up at the start of each minute while any schedule exists
    this.lastMinute = null; // the last minute whose schedules were looked at
    this.integrationFlags = integrationFlags(integrations);
    this.accounts = accounts; // the creator accounts (Twitch, TikTok) each server has connected; null where there is no such thing (some tests)
    this.watchers = new Watchers({
      runtime: this, db, logger, fetch: fetcher, minMinutes: feedMinMinutes, keys: integrations, accounts,
      adapters: [feedAdapter, youtubeAdapter, youtubeGainedAdapter, createTwitchAdapter(), twitchFollowersAdapter, tiktokFollowersAdapter],
    });
    this.deferAfterMs = DEFER_AFTER_MS;
    this.failureWrites = new RateLimiter(SAVED_ERRORS_PER_MINUTE, MINUTE);
    this.failureRuns = new RateLimiter(FAILURE_RUNS_PER_MINUTE, MINUTE);
  }

  attachClient(client) { this.client = client; }

  // ---- index ------------------------------------------------------------------------------------
  loadGuild(guildId) {
    for (const id of this.index.get(guildId)?.flows.keys() ?? []) this.flowsById.delete(id);
    const entry = { flows: new Map(), triggers: new Map(), commands: new Map(), menus: new Map(), buttons: new Map(), callables: new Map() };
    const commandKinds = new Map(); // command name -> whether it is used on its own or has sub-commands (Discord allows one or the other)
    for (const flow of this.db.listEnabledFlows(guildId)) {
      const graph = normalizeGraph(flow.graph);
      const active = { ...flow, graph };
      const issues = validateFlow(graph, { intents: this.intents, integrations: this.integrationFlags, accounts: this.accounts?.flags(guildId) });
      entry.flows.set(flow.id, active);
      this.flowsById.set(flow.id, active);
      for (const node of graph.nodes) {
        if (!isTriggerType(node.type)) continue;
        const def = NODE_TYPES[node.type];
        const blocking = issues.find((i) => i.nodeId === node.id && i.level === 'error');
        if (blocking) {
          this.logger.log(guildId, 'warn', `“${def.label}” in “${flow.name}” is not active: ${blocking.message}`, { flowId: flow.id, flowName: flow.name, nodeId: node.id });
          continue;
        }
        if (node.type === 'trigger.command') {
          const sub = subOf(node.data);
          const key = commandKey(node.data.name, sub);
          const meta = { flowId: flow.id, flowName: flow.name, nodeId: node.id };
          const kind = commandKinds.get(node.data.name);
          if (kind && kind !== (sub ? 'sub' : 'plain')) {
            this.logger.log(guildId, 'warn', sub
              ? `Command /${key} is ignored: /${node.data.name} is already a command on its own, and a command cannot be both (“${flow.name}”).`
              : `Command /${key} is ignored: /${node.data.name} already has sub-commands, so it cannot also be used on its own (“${flow.name}”).`, meta);
            continue;
          }
          if (entry.commands.has(key)) {
            this.logger.log(guildId, 'warn', `Command /${key} is defined twice; “${flow.name}” is ignored for it.`, meta);
            continue;
          }
          commandKinds.set(node.data.name, sub ? 'sub' : 'plain');
          entry.commands.set(key, { flow: active, node });
        }
        if (node.type === 'trigger.contextMenu') {
          const key = menuKey(node.data.kind, node.data.name);
          if (entry.menus.has(key)) {
            this.logger.log(guildId, 'warn', `The right-click command “${String(node.data.name).trim()}” is defined twice; “${flow.name}” is ignored for it.`, { flowId: flow.id, flowName: flow.name, nodeId: node.id });
            continue;
          }
          entry.menus.set(key, { flow: active, node });
        }
        if (node.type === 'trigger.button.clicked') {
          // A press can only be answered once, so a Button ID has exactly one handler: the first flow (oldest) wins.
          const buttonId = String(node.data.customId ?? '').trim();
          const first = entry.buttons.get(buttonId);
          if (first) {
            this.logger.log(guildId, 'warn', `Button ID “${buttonId}” is handled twice; “${flow.name}” is ignored for it (“${first.flow.name}” handles it).`, { flowId: flow.id, flowName: flow.name, nodeId: node.id });
            continue;
          }
          entry.buttons.set(buttonId, { flow: active, node });
        }
        if (node.type === 'trigger.called') {
          // "Run Flow" finds it by name, so a name means one set of steps: the first flow (oldest) wins.
          const name = String(node.data.name ?? '').trim();
          const first = entry.callables.get(name);
          if (first) {
            this.logger.log(guildId, 'warn', `“Called by Another Flow” is named “${name}” twice; the one in “${flow.name}” is ignored (“${first.flow.name}” answers to it).`, { flowId: flow.id, flowName: flow.name, nodeId: node.id });
            continue;
          }
          entry.callables.set(name, { flow: active, node });
        }
        if (!entry.triggers.has(node.type)) entry.triggers.set(node.type, []);
        entry.triggers.get(node.type).push({ flow: active, node });
      }
    }
    this.index.set(guildId, entry);
    if (!this.remembersMessages(guildId)) this.services.messageMemory.clear(guildId);
    this.#stopRemovedRuns(guildId, entry);
    this.watchers.sync(guildId);
    this.syncSchedules(guildId); // also decides whether the one-minute ticker is needed (schedules AND watchers use it)
    return entry;
  }

  /** Switching a flow off (or deleting it) stops its runs that are still going, e.g. an endless loop or a long wait. */
  #stopRemovedRuns(guildId, entry) {
    const stopped = new Map();
    for (const ctx of this.live) {
      // a run that is inside a flow it was sent to by Run Flow stops when that flow, or any flow it came through, is gone
      const gone = !entry.flows.has(ctx.flow.id) || (ctx.callers ?? []).some((id) => !entry.flows.has(id));
      if (ctx.guild.id !== guildId || !gone || ctx.aborted) continue;
      this.abortRun(ctx);
      stopped.set(ctx.flow.name, (stopped.get(ctx.flow.name) ?? 0) + 1);
    }
    for (const [name, n] of stopped) this.logger.log(guildId, 'info', `Stopped ${n} running instance(s) of “${name}” because it was switched off or deleted.`);
  }

  abortRun(ctx) {
    ctx.aborted = true;
    ctx.abortController.abort();
  }

  loadAll() { for (const gid of this.db.guildIdsWithFlows()) this.loadGuild(gid); }

  unloadGuild(guildId) {
    for (const id of this.index.get(guildId)?.flows.keys() ?? []) this.flowsById.delete(id);
    this.index.delete(guildId);
    this.#stopRemovedRuns(guildId, { flows: new Map() });
    this.watchers.clear(guildId);
    this.clearSchedules(guildId);
    this.services.messageMemory.clear(guildId);
    this.services.channelEdits.cancel(guildId);
  }

  hasTrigger(guildId, type) { return Boolean(this.index.get(guildId)?.triggers.get(type)?.length); }
  /** Recent messages are kept in memory only while a flow needs them: to quote a deleted message, or the text before an edit. */
  remembersMessages(guildId) { return this.hasTrigger(guildId, 'trigger.message.deleted') || this.hasTrigger(guildId, 'trigger.message.edited'); }
  /** Every trigger Discord has to know about: slash commands (with their sub-commands) and right-click commands. */
  commandsFor(guildId) {
    const entry = this.index.get(guildId);
    return entry ? [...entry.commands.values(), ...entry.menus.values()] : [];
  }

  // ---- starting runs ----------------------------------------------------------------------------
  createContext(flow, base) {
    const { guild, channel, user, member, message, role, interaction, data = {} } = base;
    const runId = uid(8);
    const templateData = {
      guild: guildData(guild),
      ...(user ? { user: userData(user, member) } : {}),
      ...(member ? { member: memberData(member) } : {}),
      ...(channel ? { channel: channelData(channel) } : {}),
      ...(message ? { message: messageData(message) } : {}),
      ...(role ? { role: roleData(role) } : {}),
    };
    // extra data (option, emoji, executor, message.after …) is merged into, not over, the base objects
    for (const [k, v] of Object.entries(data)) {
      const plain = v && typeof v === 'object' && !Array.isArray(v);
      templateData[k] = plain && templateData[k] && typeof templateData[k] === 'object' ? { ...templateData[k], ...v } : v;
    }
    const ctx = {
      runId, flow, guild, channel, user, member, message, interaction,
      services: this.services,
      data: templateData,
      vars: base.vars ?? {},
      loop: null, error: null, lastError: null, steps: 0, failed: false, aborted: false, abortController: new AbortController(),
      fromFailure: Boolean(base.fromFailure), // a run started by “Flow Failed”: if it fails too, it does not start another one
      ack: newAck(),
      deferEphemeral: Boolean(base.deferEphemeral),
      deferTimer: null,
      logMeta: { flowId: flow.id, flowName: flow.name, runId },
    };
    ctx.armDefer = () => {
      clearTimeout(ctx.deferTimer);
      if (ctx.interaction) ctx.deferTimer = setTimeout(() => autoDefer(ctx), this.deferAfterMs);
    };
    return ctx;
  }

  /** @returns {Promise<void>|null} null when throttled */
  start(flow, triggerNode, base, { handle = 'out', label = 'Triggered' } = {}) {
    const gid = base.guild.id;
    if (!this.services.guard.runs.take(gid)) {
      this.logger.log(gid, 'warn', `“${flow.name}” was throttled: too many runs in a short time.`, { flowId: flow.id, flowName: flow.name });
      return null;
    }
    const running = this.active.get(gid) ?? 0;
    if (running >= LIMITS.concurrentRuns) {
      this.logger.log(gid, 'warn', `“${flow.name}” was skipped: ${LIMITS.concurrentRuns} runs are already in progress.`, { flowId: flow.id, flowName: flow.name });
      return null;
    }
    this.active.set(gid, running + 1);
    const ctx = this.createContext(flow, base);
    this.live.add(ctx);
    return this.#execute(flow, triggerNode, handle, ctx, label).finally(() => {
      this.live.delete(ctx);
      const n = (this.active.get(gid) ?? 1) - 1;
      if (n <= 0) this.active.delete(gid); else this.active.set(gid, n);
    });
  }

  async #execute(flow, triggerNode, handle, ctx, label) {
    const gid = ctx.guild.id;
    const started = Date.now();
    this.logger.log(gid, 'info', `▶ ${flow.name}: ${label}`, { ...ctx.logMeta, nodeId: triggerNode.id });
    ctx.armDefer();
    try {
      await runFlow(flow, triggerNode.id, handle, ctx);
    } catch (err) {
      if (err instanceof FlowAbort && ctx.aborted) {
        this.logger.log(gid, 'info', `■ ${flow.name} was stopped.`, ctx.logMeta);
      } else {
        ctx.failed = true;
        const message = friendlyError(err);
        ctx.lastError ??= { message, flowId: flow.id, flowName: flow.name, nodeId: '', nodeLabel: '' };
        this.logger.log(gid, 'error', `${flow.name}: ${message}`, ctx.logMeta);
      }
    } finally {
      clearTimeout(ctx.deferTimer);
      await finalize(ctx, { failed: ctx.failed });
      if (ctx.failed && !ctx.aborted) this.#recordFailure(flow, ctx);
      this.logger.log(gid, 'debug', `■ ${flow.name} finished in ${Date.now() - started} ms`, ctx.logMeta);
    }
  }

  /**
   * A run failed: a step ran into an error with nothing on its On error output. It is written down so it can still be read after a restart
   * (the live log is memory only), and every “Flow Failed” trigger of the server runs — except for a run that such a trigger started.
   */
  #recordFailure(flow, ctx) {
    const gid = ctx.guild.id;
    const e = ctx.lastError ?? { message: 'The run failed.', flowId: flow.id, flowName: flow.name, nodeId: '', nodeLabel: '' };
    const message = String(e.message).slice(0, 500);
    if (this.failureWrites.take(gid)) {
      try {
        this.db.addFlowError({ guildId: gid, flowId: e.flowId, flowName: e.flowName, nodeId: e.nodeId, nodeLabel: e.nodeLabel, message, at: Date.now() }, KEEP.savedErrors);
      } catch (err) {
        this.logger.log(gid, 'warn', `The failed run could not be saved: ${friendlyError(err)}`);
      }
    }
    if (ctx.fromFailure || !this.hasTrigger(gid, 'trigger.flow.failed') || !this.failureRuns.take(gid)) return;
    this.fire('trigger.flow.failed', {
      guild: ctx.guild, channel: ctx.channel, user: ctx.user, member: ctx.member, fromFailure: true,
      data: { failure: { flow: e.flowName, flowId: e.flowId, node: e.nodeLabel, message, time: new Date().toISOString() } },
      info: { flowId: e.flowId }, label: `“${e.flowName}” failed`,
    }).catch((err) => this.logger.log(gid, 'warn', `“Flow Failed” could not run: ${friendlyError(err)}`));
  }

  /** Fire every active trigger of `type` in `guild`; resolves when those runs finish. `info` feeds the filters. */
  fire(type, { guild, info = {}, label, ...base }) {
    const list = this.index.get(guild.id)?.triggers.get(type);
    if (!list?.length) return Promise.resolve();
    const runs = [];
    for (const { flow, node } of list) {
      const m = matches(type, node.data, info);
      if (!m) continue;
      const data = { ...(base.data || {}) };
      for (const [k, v] of Object.entries(m.data || {})) data[k] = { ...(data[k] || {}), ...v };
      const run = this.start(flow, node, { ...base, guild, data }, { label: label ?? NODE_TYPES[type].label });
      if (run) runs.push(run);
    }
    return Promise.all(runs);
  }

  /** A visitor submitted a web form: start every active "Form Submitted" flow bound to it. */
  fireForm({ guildId, user, member = null, page, formBlock, answers, summary, responseId, pageUrl }) {
    const guild = this.client?.guilds.cache.get(guildId);
    if (!guild) return Promise.resolve();
    return this.fire('trigger.form.submitted', {
      guild, user, member: member ?? undefined,
      data: { form: { ...answers, title: formBlock.data.title, summary }, page: { title: page.title, url: pageUrl }, response: { id: responseId } },
      info: { formKey: `${page.id}:${formBlock.id}`, isBot: false },
      label: `Form “${formBlock.data.title}” submitted by ${user.username}`,
    });
  }

  // ---- interactions -----------------------------------------------------------------------------
  async handleInteraction(interaction) {
    try {
      if (interaction.isAutocomplete?.()) await this.#handleAutocomplete(interaction);
      else if (interaction.isChatInputCommand()) await this.#handleCommand(interaction);
      else if (interaction.isContextMenuCommand?.()) await this.#handleMenu(interaction);
      else if (interaction.isMessageComponent()) await this.#handleComponent(interaction);
    } catch (err) {
      this.logger.log(interaction.guildId, 'error', `Interaction failed: ${friendlyError(err)}`);
    }
  }

  async #memberAndChannel(guild, interaction) {
    const member = interaction.member?.roles?.cache ? interaction.member : await guild.members.fetch(interaction.user.id).catch(() => null);
    const channel = interaction.channel ?? await guild.channels.fetch(interaction.channelId).catch(() => null);
    return { member, channel };
  }

  async #handleCommand(interaction) {
    const guild = interaction.guild;
    if (!guild) return;
    const { key, given } = this.#commandParts(interaction);
    const cmd = this.index.get(guild.id)?.commands.get(key);
    if (!cmd) {
      await interaction.reply({ content: 'This command is not set up (any more).', flags: EPHEMERAL }).catch(() => {});
      return;
    }
    const option = {};
    for (const o of given) option[o.name] = o.value ?? '';
    const { member, channel } = await this.#memberAndChannel(guild, interaction);
    const started = this.start(cmd.flow, cmd.node, {
      guild, channel, member, user: interaction.user, interaction, data: { option }, deferEphemeral: cmd.node.data.deferEphemeral,
    }, { label: `/${key} by ${interaction.user.username}` });
    if (started) await started;
    else await interaction.reply({ content: 'Too many requests right now — try again in a moment.', flags: EPHEMERAL }).catch(() => {});
  }

  /** Which trigger a command interaction is for ("ticket", or "ticket open" for a sub-command) and the options that were given to it. */
  #commandParts(interaction) {
    const data = interaction.options?.data ?? [];
    const sub = data[0]?.type === ApplicationCommandOptionType.Subcommand ? data[0].name : '';
    return { key: commandKey(interaction.commandName, sub), given: sub ? data[0].options ?? [] : data };
  }

  /**
   * Someone is typing into an option that has suggestions: answer with the entries of its list (and of the server variable it names)
   * that fit what was typed. No flow runs. Discord wants an answer within three seconds, so anything unexpected answers with nothing.
   */
  async #handleAutocomplete(interaction) {
    let choices = [];
    try {
      const guild = interaction.guild;
      const { key, given } = this.#commandParts(interaction);
      const focused = given.find((o) => o.focused);
      const def = guild && focused ? this.index.get(guild.id)?.commands.get(key)?.node.data.options?.find((o) => o.name === focused.name) : null;
      if (def?.choiceMode === 'suggest') {
        const list = parseChoices(def.choices);
        const seen = new Set(list.map((c) => c.name));
        const name = String(def.choicesVar ?? '').trim();
        for (const item of name ? toList(this.db.getVar(guild.id, 'guild', '', name)) : []) {
          const text = String(typeof item === 'object' ? JSON.stringify(item) : item).trim().slice(0, 100);
          if (text && !seen.has(text)) { seen.add(text); list.push({ name: text, value: text }); }
        }
        choices = suggestChoices(list, focused.value, def.type);
      }
    } catch (err) {
      this.logger.log(interaction.guildId, 'warn', `Could not suggest values for /${interaction.commandName}: ${friendlyError(err)}`);
    }
    await interaction.respond(choices).catch(() => {});
  }

  /** A right-click command (Apps menu) on a member or on a message. */
  async #handleMenu(interaction) {
    const guild = interaction.guild;
    if (!guild) return;
    const onMessage = Boolean(interaction.isMessageContextMenuCommand?.());
    const menu = this.index.get(guild.id)?.menus.get(menuKey(onMessage ? 'message' : 'user', interaction.commandName));
    if (!menu) {
      await interaction.reply({ content: 'This command is not set up (any more).', flags: EPHEMERAL }).catch(() => {});
      return;
    }
    const message = onMessage ? interaction.targetMessage : undefined;
    const target = onMessage ? message?.author : interaction.targetUser;
    const targetMember = onMessage ? message?.member : interaction.targetMember;
    const { member, channel } = await this.#memberAndChannel(guild, interaction);
    const started = this.start(menu.flow, menu.node, {
      guild, channel, member, user: interaction.user, interaction, message, data: { target: userData(target, targetMember) ?? {} }, deferEphemeral: menu.node.data.deferEphemeral,
    }, { label: `“${interaction.commandName}” used by ${interaction.user.username}` });
    if (started) await started;
    else await interaction.reply({ content: 'Too many requests right now — try again in a moment.', flags: EPHEMERAL }).catch(() => {});
  }

  #stale(interaction, content) {
    return interaction.reply({ content, flags: EPHEMERAL, allowedMentions: { parse: [] } }).catch(() => {});
  }

  async #handleComponent(interaction) {
    const button = parseButtonId(interaction.customId);
    if (button) return this.#handleButton(interaction, button);
    const parsed = parseCustomId(interaction.customId);
    if (!parsed) return;
    const stale = (content) => this.#stale(interaction, content);
    const flow = this.flowsById.get(parsed.flowId);
    if (!flow || (interaction.guildId && flow.guildId !== interaction.guildId)) return stale('This button is no longer active.');
    const node = flow.graph.nodes.find((n) => n.id === parsed.nodeId && (n.type === 'action.message.send' || n.type === 'action.message.buttons'));
    if (!node) return stale('This button is no longer active.');
    const isMenu = parsed.handle === 'sel';
    const handle = isMenu ? `opt_${interaction.values?.[0]}` : parsed.handle;
    if (!getOutputs(node.type, node.data).some((o) => o.id === handle)) return stale('This button is no longer active.');
    if (parsed.invokerId && parsed.invokerId !== interaction.user.id) return stale(`Only <@${parsed.invokerId}> can use this.`);
    const guild = interaction.guild ?? this.client?.guilds.cache.get(flow.guildId);
    if (!guild) return stale('This button is no longer active.');

    const snap = this.services.components.get(flow.guildId, interaction.message?.id);
    const { member, channel } = await this.#memberAndChannel(guild, interaction);
    const data = {};
    if (snap) data.original = snap.data;
    if (isMenu) data.select = { value: interaction.values?.[0] ?? '', values: interaction.values ?? [] };
    const started = this.start(flow, node, {
      guild, channel, member, user: interaction.user, message: interaction.message, interaction, data, vars: snap?.vars ?? {},
    }, { handle, label: `${isMenu ? 'menu' : 'button'} used by ${interaction.user.username}` });
    if (started) await started;
    else await stale('Too many requests right now — try again in a moment.');
  }

  /** A reusable button (`fcb:<id>`): found by its Button ID in this server, whichever message or flow posted it. */
  async #handleButton(interaction, { id, invokerId }) {
    const guildId = interaction.guildId;
    if (!guildId) return this.#stale(interaction, 'This button only works inside a server.');
    const handler = this.index.get(guildId)?.buttons.get(id); // only this server's flows can answer this server's buttons
    if (!handler) return this.#stale(interaction, 'This button is no longer active.');
    if (invokerId && invokerId !== interaction.user.id) return this.#stale(interaction, `Only <@${invokerId}> can use this.`);
    const guild = interaction.guild ?? this.client?.guilds.cache.get(guildId);
    if (!guild) return this.#stale(interaction, 'This button is no longer active.');

    const snap = this.services.components.get(guildId, interaction.message?.id);
    const { member, channel } = await this.#memberAndChannel(guild, interaction);
    const data = { button: { id, label: interaction.component?.label ?? '' } };
    if (snap) data.original = snap.data;
    const started = this.start(handler.flow, handler.node, {
      guild, channel, member, user: interaction.user, message: interaction.message, interaction, data, vars: snap?.vars ?? {},
    }, { label: `button “${id}” used by ${interaction.user.username}` });
    if (started) await started;
    else await this.#stale(interaction, 'Too many requests right now — try again in a moment.');
  }

  // ---- manual + scheduled runs ------------------------------------------------------------------
  async runManual(guildId, flowId, nodeId) {
    const entry = this.index.get(guildId);
    const t = entry?.triggers.get('trigger.manual')?.find((x) => x.flow.id === flowId && x.node.id === nodeId);
    if (!t) return { ok: false, error: 'That trigger is not active. Enable the flow, save it and fix any errors on the trigger.' };
    const guild = this.client?.guilds.cache.get(guildId);
    if (!guild) return { ok: false, error: 'The bot is not connected to this server right now.' };
    const channel = t.node.data.channelId ? await guild.channels.fetch(String(t.node.data.channelId).replace(/\D/g, '')).catch(() => null) : null;
    if (channel && channel.guildId !== guildId) return { ok: false, error: 'That channel is not in this server.' };
    const started = this.start(t.flow, t.node, { guild, channel }, { label: 'Run pressed in the editor' });
    return started ? { ok: true } : { ok: false, error: 'Too many runs right now — try again in a moment.' };
  }

  // ---- schedules ---------------------------------------------------------------------------------
  // One timer serves every Schedule trigger of every server: it wakes at the start of each minute and asks each schedule whether that
  // minute is one of its own. Times of day and cron expressions are read on the wall clock of the zone they name, so they do not depend
  // on when the bot started or when a flow was last saved; "every N …" counts from when the schedule first appeared and keeps counting
  // through saves that do not touch it.
  clearSchedules(guildId) {
    for (const key of this.schedules.keys()) if (key.startsWith(`${guildId}|`)) this.schedules.delete(key);
    this.#syncTicker();
  }

  syncSchedules(guildId) {
    const now = minuteOf(this.clock.now());
    const keep = new Set();
    for (const { flow, node } of this.index.get(guildId)?.triggers.get('trigger.schedule') ?? []) {
      let schedule;
      try { schedule = scheduleOf(node.data); } catch { continue; } // already reported as “not active” by loadGuild
      const key = `${guildId}|${flow.id}|${node.id}`;
      const signature = schedule.mode === 'every' ? `every|${schedule.ms}` : `${schedule.mode}|${schedule.source}|${schedule.tz}`;
      keep.add(key);
      const known = this.schedules.get(key);
      if (known?.signature === signature) { Object.assign(known, { flow, node }); continue; } // unchanged: carry on where it was
      this.schedules.set(key, { key, guildId, flow, node, schedule, signature, due: schedule.mode === 'every' ? now + schedule.ms : 0, lastKey: '' });
    }
    for (const key of [...this.schedules.keys()]) if (key.startsWith(`${guildId}|`) && !keep.has(key)) this.schedules.delete(key);
    this.#syncTicker();
  }

  #syncTicker() { if (this.schedules.size || this.watchers.size) this.#armTicker(); else this.#disarmTicker(); }

  #armTicker() {
    if (this.ticker) return;
    this.lastMinute = minuteOf(this.clock.now()); // the minute in progress is not run, and nothing before it is replayed
    this.#scheduleTick();
  }

  #disarmTicker() {
    if (this.ticker) this.clock.clearTimer(this.ticker);
    this.ticker = null;
    this.lastMinute = null;
  }

  #scheduleTick() {
    const now = this.clock.now();
    this.ticker = this.clock.setTimer(async () => {
      this.ticker = null;
      try { await this.runScheduleTick(this.clock.now()); } finally { if (this.schedules.size || this.watchers.size) this.#scheduleTick(); }
    }, MINUTE - (now % MINUTE) + TICK_SLACK_MS);
    this.ticker.unref?.();
  }

  /**
   * Run every schedule that is due in the minutes up to `now` (normally just the minute that has begun). A stalled event loop makes up at
   * most MAX_CATCH_UP minutes, so it never skips a minute but a bot that was off is not answered with a burst of runs.
   * Resolves when the runs have been started (not when they finish).
   */
  async runScheduleTick(now = this.clock.now()) {
    const current = minuteOf(now);
    let minute = this.lastMinute === null ? current : this.lastMinute + MINUTE;
    minute = Math.max(minute, current - (MAX_CATCH_UP - 1) * MINUTE);
    const started = [];
    for (; minute <= current; minute += MINUTE) started.push(...this.#dueAt(minute));
    this.lastMinute = current;
    this.watchers.tick(now); // feed watchers look at what is due in the background: a slow website never delays a schedule
    await Promise.allSettled(started.map((state) => this.#fireSchedule(state)));
  }

  /** The schedules that run in `minute` (a timestamp at the start of a minute). */
  #dueAt(minute) {
    const due = [];
    const clocks = new Map(); // what the wall clock says in each zone, worked out once per minute
    for (const state of this.schedules.values()) {
      try {
        const { schedule } = state;
        if (schedule.mode === 'every') {
          if (minute < state.due) continue;
          state.due += schedule.ms;
          if (state.due <= minute) state.due = minute + schedule.ms; // after a stall, skip the runs that were missed
        } else {
          if (!clocks.has(schedule.tz)) clocks.set(schedule.tz, zonedParts(minute, schedule.tz));
          const parts = clocks.get(schedule.tz);
          // a local minute that happens twice (clocks going back) runs once
          if (parts.key === state.lastKey || !cronMatches(schedule.cron, parts)) continue;
          state.lastKey = parts.key;
        }
        due.push(state);
      } catch (err) {
        this.schedules.delete(state.key);
        this.logger.log(state.guildId, 'warn', `The schedule in “${state.flow.name}” was switched off: ${friendlyError(err)}`, { flowId: state.flow.id, flowName: state.flow.name, nodeId: state.node.id });
      }
    }
    return due;
  }

  /** A watcher found something new (a feed post …): start the flow that is watching, with the item as `{{feed.*}}` etc. */
  async fireWatched({ guildId, flow, node }, { data, label }) {
    const guild = this.client?.guilds.cache.get(guildId);
    if (!guild) return null;
    const cid = String(node.data.channelId || '').replace(/\D/g, '');
    const channel = cid ? await guild.channels.fetch(cid).catch(() => null) : null;
    return this.start(flow, node, { guild, channel: channel?.guildId === guildId ? channel : null, data }, { label });
  }

  /** Someone called a trigger's webhook address. `payload` is already shaped (see server/hooks.js). @returns {{ok: true} | {ok: false, reason: 'off'|'offline'|'busy'}} */
  async fireWebhook(guildId, flowId, nodeId, payload) {
    const found = this.index.get(guildId)?.triggers.get('trigger.webhook')?.find((t) => t.flow.id === flowId && t.node.id === nodeId);
    if (!found) return { ok: false, reason: 'off' };
    const guild = this.client?.guilds.cache.get(guildId);
    if (!guild) return { ok: false, reason: 'offline' };
    const cid = String(found.node.data.channelId || '').replace(/\D/g, '');
    const channel = cid ? await guild.channels.fetch(cid).catch(() => null) : null;
    const started = this.start(found.flow, found.node, { guild, channel: channel?.guildId === guildId ? channel : null, data: { webhook: payload } }, { label: 'Webhook' });
    return started ? { ok: true } : { ok: false, reason: 'busy' };
  }

  async #fireSchedule({ guildId, flow, node }) {
    const guild = this.client?.guilds.cache.get(guildId);
    if (!guild) return;
    const cid = String(node.data.channelId || '').replace(/\D/g, '');
    const channel = cid ? await guild.channels.fetch(cid).catch(() => null) : null;
    this.start(flow, node, { guild, channel: channel?.guildId === guildId ? channel : null }, { label: 'Schedule' });
  }

  async stop() {
    for (const ctx of this.live) this.abortRun(ctx);
    this.watchers.stop();
    this.schedules.clear();
    this.#disarmTicker();
    this.services.channelEdits.cancel();
  }
}
