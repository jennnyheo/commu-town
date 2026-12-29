import type { Server } from "@colyseus/core";
import { Client, type Room } from "@colyseus/sdk";
import { afterAll, afterEach, beforeAll, expect, vi } from "vitest";
import { createGameServer } from "../src/server/app";
import { type Db, openEmbedded } from "../src/server/db";
import { sessionCookie } from "../src/server/session";
import { createStore, type Store } from "../src/server/store";
import type { WorldRoom } from "../src/server/WorldRoom";
import type { Role } from "../src/shared/auth";
import type { ChatHistory, ChatMessage, ChatResult } from "../src/shared/chat";
import { ROOM_NAME, SPEED } from "../src/shared/config";
import { moveWithCollision, TILE } from "../src/shared/map";

// 테스트 파일마다 따로 도는 서버라서 포트가 겹치지 않게 한다.
const PORT = 25670 + Number(process.env.VITEST_POOL_ID ?? 1);
export const URL = `http://127.0.0.1:${PORT}`;
export const BOT_KEY = "test-bot-key";
let server: Server;
let db: Db;
export let store: Store;
let users = 0;
/** 테스트가 끝나면 닫을 접속 */
export const world: { rooms: Room<WorldRoom>[] } = { rooms: [] };

beforeAll(async () => {
  db = await openEmbedded();
  store = await createStore(db);
  server = createGameServer({ store, botKey: BOT_KEY, gracefullyShutdown: false });
  await server.listen(PORT, "127.0.0.1");
});
afterEach(async () => {
  await Promise.all(world.rooms.map((r) => r.leave()));
  world.rooms = [];
  // 이름은 겹칠 수 없으므로 다음 테스트가 같은 이름을 쓸 수 있게 비운다.
  await db.query("update users set name = id::text");
});
afterAll(() => server.gracefullyShutdown(false));

/** 계정을 만들고 로그인한 쿠키를 돌려준다. */
export async function account(name: string, role: Role = "member") {
  const { token } = await store.createInvite(role);
  const email = `user${++users}@example.com`;
  const user = (await store.signUp(token, { email, passwordHash: "x", name, color: 1 }))!;
  const cookie = sessionCookie(await store.createSession(user.id)).split(";")[0];
  return { user, cookie, api: apiFor(cookie) };
}
export const apiFor = (cookie: string) => (method: string, path: string, body?: object) =>
  fetch(`${URL}/api${path}`, {
    method,
    headers: { cookie, "content-type": "application/json" },
    body: body && JSON.stringify(body),
  });

export async function join(name: string, role?: Role) {
  return enter((await account(name, role)).cookie);
}
export async function enter(cookie: string) {
  const room = await new Client(URL, { headers: { cookie } }).joinOrCreate<WorldRoom>(ROOM_NAME);
  room.onMessage("correct", () => {});
  for (const type of ["peers", "chat-deleted", "removed", "people-changed"]) room.onMessage(type, () => {});
  world.rooms.push(room);
  await vi.waitFor(() => expect(room.state.players?.get(room.sessionId)).toBeDefined());
  return room;
}
export const me = (viewer: Room<WorldRoom>, who = viewer) => viewer.state.players.get(who.sessionId)!;


export function inbox(room: Room<WorldRoom>) {
  const got: ChatMessage[] = [];
  room.onMessage("chat", (m: ChatMessage) => got.push(m));
  return got;
}
export const say = (room: Room<WorldRoom>, scope: string, text: unknown) =>
  room.request<any, ChatResult>("chat", { scope, text });

export const historyOf = (room: Room<WorldRoom>, before?: number) =>
  room.request<any, ChatHistory>("chat-history", { before });

/** 실제 속도로 걸어서 목표 타일까지 간다. */
export async function walk(room: Room<WorldRoom>, tiles: [number, number][]) {
  let { x, y } = me(room);
  for (const [tx, ty] of tiles) {
    const goal = { x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE };
    while (Math.hypot(goal.x - x, goal.y - y) > 0.5) {
      const d = Math.hypot(goal.x - x, goal.y - y);
      const step = Math.min(d, SPEED * 0.05);
      ({ x, y } = moveWithCollision(x, y, ((goal.x - x) / d) * step, ((goal.y - y) / d) * step));
      room.send("move", { x, y, dir: "right" });
      await new Promise((r) => setTimeout(r, 50));
    }
  }
}

export const peersOf = (room: Room<WorldRoom>) => room.request<any, string[]>("peers");
