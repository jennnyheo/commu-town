import { randomUUID } from "node:crypto";
import { type AuthContext, type Client, CloseCode, type Deferred, Room, ServerError } from "@colyseus/core";
import { cleanProfile, type Role } from "../shared/auth";
import {
  CHAT_BURST,
  type ChatHistory,
  type ChatMessage,
  type ChatRequest,
  type ChatResult,
  cleanChat,
} from "../shared/chat";
import {
  DIRECTIONS,
  type JoinOptions,
  MAX_CLIENTS,
  type MoveMessage,
  RECONNECT_SECONDS,
  sameName,
  SPEED,
  SYNC_INTERVAL,
} from "../shared/config";
import { cleanDecor, defaultDecor } from "../shared/decor";
import type { DirectHistory, DirectMessage } from "../shared/direct";
import { AREAS, areaAt, canStand, OFFICES, pathIsClear, randomSpawn } from "../shared/map";
import { cleanPlan, isStatus, type MyPlans, type Plan } from "../shared/status";
import { canTalk } from "../shared/talk";
import { Desk, Player, WorldState } from "./state";
import { sameSecret } from "./secrets";
import { sameOrigin, userFromCookie } from "./session";
import { type Store, UUID } from "./store";
import { createVoiceGrant } from "./voice";

// 네트워크 지연으로 메시지가 몰려 올 수 있어 속도에 여유를 둔다.
const SPEED_TOLERANCE = 1.25;
const MAX_BUDGET = SPEED;
/** 대화 상대를 다시 계산하는 주기 (ms) */
const TALK_INTERVAL = 200;
/** 일정이 시작되거나 끝났는지 확인하는 주기 (ms) */
const STATUS_INTERVAL = 5000;

/** 입장한 사람. 봇은 계정이 없어 userId가 null이고, 가입한 사람과 겹치지 않는 이름을 받는다. */
interface Entrant {
  userId: string | null;
  name: string;
  color: number;
  role: Role;
  status: string;
  /** 봇이 쓰면 안 되는 이름 */
  taken?: string[];
}
/** 봇과 나눈 대화는 이만큼만 메모리에 둔다. */
const BOT_MESSAGES = 200;

interface MoveBudget {
  distance: number;
  at: number;
}

function isMoveMessage(m: unknown): m is MoveMessage {
  if (typeof m !== "object" || m === null) return false;
  const { x, y, dir } = m as MoveMessage;
  return Number.isFinite(x) && Number.isFinite(y) && DIRECTIONS.includes(dir);
}

export class WorldRoom extends Room<{ state: WorldState }> {
  static store: Store;
  static botKey: string | undefined;
  private static open = new Set<WorldRoom>();

  /** 로그인한 사람만 들어온다. 이름과 색은 보낸 값이 아니라 계정에 저장된 값을 쓴다. */
  static async onAuth(
    _token: string,
    options: Partial<JoinOptions> | undefined,
    { headers }: AuthContext,
  ): Promise<Entrant> {
    const { botKey } = WorldRoom;
    if (botKey && typeof options?.botKey === "string" && sameSecret(options.botKey, botKey)) {
      const profile = cleanProfile(options.name, options.color);
      if (!profile) throw new ServerError(400, "이름을 입력해 주세요.");
      const taken = (await WorldRoom.store.members()).map((m) => m.name);
      return { userId: null, role: "member", status: "", ...profile, taken };
    }
    const user = sameOrigin(headers.get("origin"), headers.get("host"))
      ? await userFromCookie(WorldRoom.store, headers.get("cookie"))
      : undefined;
    if (!user) throw new ServerError(401, "로그인이 필요합니다.");
    const status = await WorldRoom.store.statusOf(user.id);
    return { userId: user.id, name: user.name, color: user.color, role: user.role, status };
  }

  /** 그 계정으로 들어와 있는 모든 접속을 끊는다. */
  static removeUser(userId: string, reason: string) {
    for (const room of WorldRoom.open)
      for (const [id, user] of room.userIds) if (user === userId) room.remove(id, reason);
  }
  /** 계정이나 자리가 바뀌면 부른다. 사람 목록은 각자 다시 받아 가게 알린다. */
  static async refresh() {
    if (WorldRoom.open.size === 0) return;
    const desks = await WorldRoom.store.desks();
    for (const room of WorldRoom.open) {
      room.showDesks(desks);
      room.broadcast("people-changed");
    }
  }
  /** 접속 중인 봇이 쓰는 이름인지 */
  static botNamed(name: string) {
    return [...WorldRoom.open].some((room) =>
      [...room.state.players].some(([id, p]) => room.userIds.get(id) === null && sameName(p.name, name)),
    );
  }
  /** 이름을 바꾸면 그 계정의 다른 창에 있는 아바타에도 반영한다. */
  static setProfile(userId: string, name: string, color: number) {
    for (const room of WorldRoom.open)
      for (const [id, user] of room.userIds) {
        const player = room.state.players.get(id);
        if (user === userId && player) Object.assign(player, { name, color });
      }
  }
  /** 바뀐 상태를 아바타와 사람 목록에 반영한다. 접속하지 않은 사람의 상태도 바뀔 수 있다. */
  static async refreshStatuses() {
    if (WorldRoom.open.size === 0) return;
    const people = await WorldRoom.store.people();
    const statuses = new Map(people.map((p) => [p.id, p.status]));
    const key = JSON.stringify([...statuses]);
    for (const room of WorldRoom.open) {
      for (const [id, user] of room.userIds) {
        const player = room.state.players.get(id);
        if (user && player) player.status = statuses.get(user) ?? "";
      }
      if (room.shownStatuses !== key) room.broadcast("people-changed");
      room.shownStatuses = key;
    }
  }
  static setRole(userId: string, role: Role) {
    for (const room of WorldRoom.open)
      for (const [id, user] of room.userIds) {
        const player = room.state.players.get(id);
        if (user === userId && player) player.role = role;
      }
  }

  maxClients = MAX_CLIENTS;
  maxMessagesPerSecond = 120;
  patchRate = SYNC_INTERVAL;
  state = new WorldState();

  private budgets = new Map<string, MoveBudget>();
  private chatTokens = new Map<string, { count: number; at: number }>();
  /** 접속별 계정 */
  private userIds = new Map<string, string | null>();
  /** 마지막으로 알린 모두의 상태 */
  private shownStatuses = "";
  /** 봇과의 1:1 대화. 봇은 계정이 없어서 DB에 저장할 수 없다. */
  private botMessages: DirectMessage[] = [];
  /** 끊긴 뒤 재접속을 기다리는 자리 */
  private waiting = new Map<string, Deferred<Client>>();
  /** 접속자별 현재 대화 상대 */
  private peers = new Map<string, Set<string>>();

  async onCreate() {
    this.showDesks(await WorldRoom.store.desks());
    WorldRoom.open.add(this);
    const { store } = WorldRoom;
    this.onMessage("people", () => store.people());
    this.onMessage("desk-take", (client, message: unknown) => this.takeDesk(client, message));
    this.onMessage("desk-save", (client, message: unknown) => this.saveDesk(client, message));
    this.onMessage("desk-leave", async (client) => {
      const me = this.userIds.get(client.sessionId);
      if (!me) return { ok: false };
      await store.leaveDesk(me);
      await WorldRoom.refresh();
      return { ok: true };
    });
    this.onMessage("direct", (client, message: unknown) => this.direct(client, message));
    this.onMessage("direct-history", (client, message: unknown) => this.directHistory(client, message));
    this.onMessage("direct-unread", (client) => {
      const me = this.userIds.get(client.sessionId);
      return me ? store.unreadDirect(me) : {};
    });
    this.onMessage("direct-read", async (client, message: unknown) => {
      const pair = this.pair(client, message);
      if (pair && !this.isBot(pair.other) && !this.isBot(pair.me)) await store.readDirect(pair.me, pair.other);
      return { ok: pair !== null };
    });
    this.onMessage("status", async (client, message: unknown) => {
      const me = this.userIds.get(client.sessionId);
      const status = (message as { status?: unknown } | null)?.status;
      if (!me || (status !== null && !isStatus(status))) return { ok: false };
      await store.setStatus(me, status);
      await WorldRoom.refreshStatuses();
      return { ok: true };
    });
    this.onMessage("plans", (client): Promise<MyPlans> | MyPlans => {
      const me = this.userIds.get(client.sessionId);
      return me ? store.plans(me) : { plans: [], active: null };
    });
    this.onMessage("plans-of", (client, message: unknown): Promise<Plan[]> | Plan[] => {
      const id = (message as { id?: unknown } | null)?.id;
      if (!this.userIds.get(client.sessionId) || typeof id !== "string" || !UUID.test(id)) return [];
      return store.openPlans(id);
    });
    this.onMessage("plan-open", async (client, message: unknown) => {
      const me = this.userIds.get(client.sessionId);
      const { id, open } = (message ?? {}) as { id?: unknown; open?: unknown };
      if (!me || typeof id !== "string" || !UUID.test(id) || typeof open !== "boolean") return { ok: false };
      return { ok: await store.openPlan(me, id, open) };
    });
    this.onMessage("plan-add", async (client, message: unknown) => {
      const me = this.userIds.get(client.sessionId);
      const plan = cleanPlan(message, Date.now());
      if (!me || !plan) return { ok: false };
      const ok = await store.addPlan(me, plan);
      await WorldRoom.refreshStatuses();
      return { ok };
    });
    this.onMessage("plan-delete", async (client, message: unknown) => {
      const me = this.userIds.get(client.sessionId);
      const id = (message as { id?: unknown } | null)?.id;
      if (!me || typeof id !== "string" || !UUID.test(id)) return { ok: false };
      const ok = await store.deletePlan(me, id);
      await WorldRoom.refreshStatuses();
      return { ok };
    });
    this.onMessage("live", (client, on: unknown) => {
      const player = this.state.players.get(client.sessionId);
      if (player) player.live = on === true;
    });
    this.onMessage("move", (client, message: unknown) => this.move(client, message));
    this.onMessage("chat", (client, message: unknown) => this.chat(client, message));
    this.onMessage("chat-history", (_client, message: unknown) => this.history(message));
    this.onMessage("chat-delete", (client, message: unknown) => this.deleteChat(client, message));
    this.onMessage("kick", (client, message: unknown) => {
      const id = (message as { id?: unknown } | null)?.id;
      if (this.isAdmin(client) && typeof id === "string" && id !== client.sessionId)
        this.remove(id, "관리자가 내보냈습니다.");
    });
    this.onMessage("peers", (client) => [...(this.peers.get(client.sessionId) ?? [])]);
    this.onMessage("voice-token", (client) => {
      const player = this.state.players.get(client.sessionId);
      return player
        ? createVoiceGrant(this.roomId, client.sessionId, player.name)
        : { ok: false };
    });
    this.clock.setInterval(() => this.updatePeers(), TALK_INTERVAL);
    this.clock.setInterval(
      () =>
        WorldRoom.refreshStatuses().catch((error) => console.error("상태를 갱신하지 못했습니다.", error)),
      STATUS_INTERVAL,
    );
  }

  onDispose() {
    WorldRoom.open.delete(this);
  }

  onJoin(client: Client, _options: unknown, entrant: Entrant) {
    const player = new Player();
    player.name = entrant.userId ? entrant.name : this.freeName(entrant.name, entrant.taken ?? []);
    player.color = entrant.color;
    player.role = entrant.role;
    player.status = entrant.status;
    player.userId = entrant.userId ?? randomUUID();
    player.dir = "down";
    player.connected = true;
    player.live = false;
    Object.assign(player, randomSpawn());
    player.area = areaAt(player.x, player.y) ?? AREAS[0].id;

    this.userIds.set(client.sessionId, entrant.userId);
    this.budgets.set(client.sessionId, { distance: MAX_BUDGET, at: Date.now() });
    this.state.players.set(client.sessionId, player);
  }

  /** 예기치 않게 끊기면 잠시 자리를 남겨 두고 재접속을 기다린다. */
  async onDrop(client: Client) {
    const player = this.state.players.get(client.sessionId);
    if (player) player.connected = false;
    this.updatePeers();
    try {
      const seat = this.allowReconnection(client, RECONNECT_SECONDS);
      this.waiting.set(client.sessionId, seat);
      await seat;
    } catch {
      // 시간이 지나거나 관리자가 내보내면 onLeave에서 정리된다.
    } finally {
      this.waiting.delete(client.sessionId);
    }
  }

  onReconnect(client: Client) {
    const player = this.state.players.get(client.sessionId);
    if (player) player.connected = true;
  }

  onLeave(client: Client) {
    this.state.players.delete(client.sessionId);
    this.userIds.delete(client.sessionId);
    this.budgets.delete(client.sessionId);
    this.chatTokens.delete(client.sessionId);
    this.updatePeers();
  }

  private isAdmin = (client: Client) =>
    this.state.players.get(client.sessionId)?.role === "admin";

  private remove(id: string, reason: string) {
    this.waiting.get(id)?.reject();
    const client = this.clients.getById(id);
    client?.send("removed", reason);
    // 스스로 나간 것과 같은 코드라서 자리를 남기거나 자동으로 재접속하지 않는다.
    client?.leave(CloseCode.CONSENTED);
  }

  /** 대화 상대를 계산해서, 상대가 바뀐 사람에게만 알린다. */
  private updatePeers() {
    const online = [...this.state.players.entries()].filter(([, p]) => p.connected);
    const next = new Map(online.map(([id]) => [id, new Set<string>()]));
    for (let i = 0; i < online.length; i++) {
      for (let j = i + 1; j < online.length; j++) {
        const [idA, a] = online[i];
        const [idB, b] = online[j];
        if (!canTalk(a, b, this.peers.get(idA)?.has(idB) ?? false)) continue;
        next.get(idA)!.add(idB);
        next.get(idB)!.add(idA);
      }
    }
    const previous = this.peers;
    this.peers = next;
    for (const client of this.clients) {
      const now = next.get(client.sessionId);
      if (!now) continue;
      const before = previous.get(client.sessionId) ?? new Set();
      if (now.size === before.size && [...now].every((id) => before.has(id))) continue;
      client.send("peers", [...now]);
    }
  }

  private move(client: Client, message: unknown) {
    const player = this.state.players.get(client.sessionId);
    const budget = this.budgets.get(client.sessionId);
    if (!player || !budget || !isMoveMessage(message)) return;

    const now = Date.now();
    const earned = ((now - budget.at) / 1000) * SPEED * SPEED_TOLERANCE;
    budget.distance = Math.min(MAX_BUDGET, budget.distance + earned);
    budget.at = now;

    const { x, y, dir } = message;
    const distance = Math.hypot(x - player.x, y - player.y);
    const allowed =
      distance <= budget.distance && canStand(x, y) && pathIsClear(player.x, player.y, x, y);

    if (!allowed) {
      client.send("correct", { x: player.x, y: player.y });
      return;
    }
    budget.distance -= distance;
    player.x = x;
    player.y = y;
    player.dir = dir;
    // 문간에서는 방금 있던 구역을 유지한다.
    player.area = areaAt(x, y) ?? player.area;
  }

  private async chat(client: Client, message: unknown): Promise<ChatResult> {
    const player = this.state.players.get(client.sessionId);
    const { scope, text: raw } = (message ?? {}) as Partial<ChatRequest>;
    const text = cleanChat(raw);
    if (!player || !text || (scope !== "all" && scope !== "area")) {
      return { ok: false, reason: "empty" };
    }
    if (!this.takeChatToken(client.sessionId)) return { ok: false, reason: "too-fast" };

    const { store } = WorldRoom;
    const chat: ChatMessage = {
      id: 0,
      from: client.sessionId,
      userId: this.userIds.get(client.sessionId) ?? null,
      name: player.name,
      color: player.color,
      scope,
      area: player.area,
      text,
      at: Date.now(),
    };
    try {
      chat.id = await store.nextChatId();
      if (scope === "all") await store.saveMessage(chat);
    } catch (error) {
      console.error("채팅을 저장하지 못했습니다.", error);
      return { ok: false, reason: "failed" };
    }
    if (scope === "all") {
      this.broadcast("chat", chat);
    } else {
      // 구역 채팅은 같은 구역에 있는 사람에게만 전송한다.
      for (const other of this.clients) {
        if (this.state.players.get(other.sessionId)?.area === chat.area) other.send("chat", chat);
      }
    }
    return { ok: true };
  }

  private showDesks(rows: Awaited<ReturnType<Store["desks"]>>) {
    const { desks } = this.state;
    const taken = new Set(rows.map((r) => r.area));
    for (const area of [...desks.keys()]) if (!taken.has(area)) desks.delete(area);
    for (const { area, userId, name, decor } of rows) {
      const desk = desks.get(area) ?? new Desk();
      Object.assign(desk, { userId, name, decor });
      if (!desks.has(area)) desks.set(area, desk);
    }
  }

  private async takeDesk(client: Client, message: unknown): Promise<{ ok: boolean }> {
    const me = this.userIds.get(client.sessionId);
    const name = this.state.players.get(client.sessionId)?.name;
    const area = (message as { area?: unknown } | null)?.area;
    if (!me || !name || typeof area !== "string" || !OFFICES.some((o) => o.id === area))
      return { ok: false };
    const ok = await WorldRoom.store.takeDesk(me, area, JSON.stringify(defaultDecor(name)));
    await WorldRoom.refresh();
    return { ok };
  }

  private async saveDesk(client: Client, message: unknown): Promise<{ ok: boolean }> {
    const me = this.userIds.get(client.sessionId);
    const decor = cleanDecor(message);
    if (!me || !decor) return { ok: false };
    const ok = await WorldRoom.store.saveDesk(me, JSON.stringify(decor));
    await WorldRoom.refresh();
    return { ok };
  }

  /** 봇의 이름이 이미 쓰이고 있으면 다음 번호를 붙인다. */
  private freeName(name: string, taken: string[]) {
    const used = [...taken, ...[...this.state.players.values()].map((p) => p.name)];
    const base = name.replace(/ \d+$/, "");
    let free = name;
    for (let n = 1; used.some((u) => sameName(u, free)); n++) free = `${base} ${n}`;
    return free;
  }

  private isBot = (userId: string) =>
    [...this.state.players].some(([id, p]) => p.userId === userId && this.userIds.get(id) === null);

  /** 1:1 대화의 나와 상대. 상대가 잘못되면 null. */
  private pair(client: Client, message: unknown) {
    const me = this.state.players.get(client.sessionId)?.userId;
    const other = (message as { with?: unknown } | null)?.with;
    if (!me || typeof other !== "string" || !UUID.test(other) || other === me) return null;
    return { me, other };
  }

  /** 두 사람에게만 보내고 저장한다. 상대가 없으면 다음에 들어올 때 본다. */
  private async direct(client: Client, message: unknown): Promise<ChatResult> {
    const pair = this.pair(client, message);
    const text = cleanChat((message as { text?: unknown } | null)?.text);
    if (!pair || !text) return { ok: false, reason: "empty" };
    if (!this.takeChatToken(client.sessionId)) return { ok: false, reason: "too-fast" };
    const { store } = WorldRoom;
    const withBot = this.isBot(pair.me) || this.isBot(pair.other);
    const direct: DirectMessage = { id: 0, from: pair.me, to: pair.other, text, at: Date.now() };
    try {
      direct.id = await store.nextChatId();
      if (withBot) this.botMessages = [...this.botMessages, direct].slice(-BOT_MESSAGES);
      else if (!(await store.saveDirect(direct))) return { ok: false, reason: "failed" };
    } catch (error) {
      console.error("메시지를 저장하지 못했습니다.", error);
      return { ok: false, reason: "failed" };
    }
    for (const room of WorldRoom.open)
      for (const other of room.clients) {
        const user = room.state.players.get(other.sessionId)?.userId;
        if (user === pair.me || user === pair.other) other.send("direct", direct);
      }
    return { ok: true };
  }

  private async directHistory(client: Client, message: unknown): Promise<DirectHistory> {
    const pair = this.pair(client, message);
    if (!pair) return { messages: [], more: false };
    if (this.isBot(pair.other)) {
      const ids = [pair.me, pair.other];
      return {
        messages: this.botMessages.filter((m) => ids.includes(m.from) && ids.includes(m.to)),
        more: false,
      };
    }
    const before = (message as { before?: unknown }).before;
    return WorldRoom.store.directHistory(
      pair.me,
      pair.other,
      Number.isSafeInteger(before) ? (before as number) : null,
    );
  }

  private history(message: unknown): Promise<ChatHistory> {
    const before = (message as { before?: unknown } | null | undefined)?.before;
    return WorldRoom.store.history(Number.isSafeInteger(before) ? (before as number) : null);
  }

  private async deleteChat(client: Client, message: unknown): Promise<{ ok: boolean }> {
    const id = (message as { id?: unknown } | null)?.id;
    if (!this.isAdmin(client) || !Number.isSafeInteger(id)) return { ok: false };
    if (!(await WorldRoom.store.deleteMessage(id as number))) return { ok: false };
    for (const room of WorldRoom.open) room.broadcast("chat-deleted", id);
    return { ok: true };
  }

  private takeChatToken(id: string): boolean {
    const now = Date.now();
    const last = this.chatTokens.get(id) ?? { count: CHAT_BURST, at: now };
    const count = Math.min(CHAT_BURST, last.count + (now - last.at) / 1000);
    const allowed = count >= 1;
    this.chatTokens.set(id, { count: allowed ? count - 1 : count, at: now });
    return allowed;
  }
}
