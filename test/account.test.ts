import { Client, type Room } from "@colyseus/sdk";
import { expect, test, vi } from "vitest";
import { sessionCookie } from "../src/server/session";
import type { WorldRoom } from "../src/server/WorldRoom";
import { CHAT_HISTORY, type ChatResult } from "../src/shared/chat";
import { ROOM_NAME } from "../src/shared/config";
import type { DirectHistory, DirectMessage } from "../src/shared/direct";
import { BOT_KEY, URL, store, world, account, apiFor, join, enter, me, inbox, say, historyOf } from "./server";

test("모두 나갔다 와도 채팅 기록이 남고, 오래된 것은 나눠서 불러온다", async () => {
  const { user, cookie } = await account("기록");
  for (let i = 1; i <= CHAT_HISTORY + 5; i++)
    await store.saveMessage({
      id: await store.nextChatId(),
      from: "",
      userId: user.id,
      name: "기록",
      color: 1,
      scope: "all",
      area: "office",
      text: `글 ${i}`,
      at: 1_700_000_000_123 + i,
    });
  const room = await enter(cookie);
  const recent = await historyOf(room);
  expect(recent.more).toBe(true);
  expect(recent.messages).toHaveLength(CHAT_HISTORY);
  expect(recent.messages.at(-1)).toMatchObject({
    text: `글 ${CHAT_HISTORY + 5}`,
    userId: user.id,
    at: 1_700_000_000_123 + CHAT_HISTORY + 5,
  });
  const older = await historyOf(room, recent.messages[0].id);
  expect(older.messages.at(-1)?.text).toBe("글 5");
});

test("채팅은 관리자만 지울 수 있다", async () => {
  const [admin, member] = await Promise.all([join("관리", "admin"), join("멤버")]);
  const [got] = [admin, member].map(inbox);
  const deleted = vi.fn();
  member.onMessage("chat-deleted", deleted);
  await say(member, "all", "지울 글");
  await vi.waitFor(() => expect(got).toHaveLength(1));
  const { id } = got[0];
  expect(await member.request<any, unknown>("chat-delete", { id })).toEqual({ ok: false });
  expect(deleted).not.toHaveBeenCalled();
  expect(await admin.request<any, unknown>("chat-delete", { id })).toEqual({ ok: true });
  await vi.waitFor(() => expect(deleted).toHaveBeenCalledWith(id));
  expect((await historyOf(member)).messages.some((m) => m.id === id)).toBe(false);
});

test("내보내기는 관리자만 할 수 있고, 끊긴 자리도 바로 비운다", async () => {
  const [admin, a, b] = await Promise.all([join("관리", "admin"), join("가"), join("나")]);
  a.send("kick", { id: b.sessionId });
  await new Promise((r) => setTimeout(r, 150));
  expect(admin.state.players.has(b.sessionId)).toBe(true);

  const reason = vi.fn();
  const left = vi.fn();
  a.onMessage("removed", reason);
  a.onLeave(left);
  admin.send("kick", { id: a.sessionId });
  await vi.waitFor(() => expect(left).toHaveBeenCalled());
  expect(reason).toHaveBeenCalledWith("관리자가 내보냈습니다.");

  b.reconnection.enabled = false;
  b.connection.close(4010);
  await vi.waitFor(() => expect(admin.state.players.get(b.sessionId)?.connected).toBe(false));
  admin.send("kick", { id: b.sessionId });
  await vi.waitFor(() => expect(admin.state.players.has(b.sessionId)).toBe(false));
  world.rooms = [admin];
});

test("초대 하나로 한 명만 가입하고, 로그인과 로그아웃이 된다", async () => {
  const guest = apiFor("");
  const admin = await account("관리", "admin");
  const { token } = await (await admin.api("POST", "/admin/invites", { role: "member" })).json();
  const form = { token, password: "correct horse", name: "새 사람", color: 2 };
  expect((await guest("POST", "/signup", { ...form, email: "x@y.kr", password: "short" })).status).toBe(400);
  // 이메일이 겹치면 실패하지만 초대는 그대로 쓸 수 있다.
  expect((await guest("POST", "/signup", { ...form, email: admin.user.email })).status).toBe(409);
  const both = await Promise.all(
    ["One@Example.com", "two@example.com"].map((email) => guest("POST", "/signup", { ...form, email })),
  );
  expect(both.map((r) => r.status).sort()).toEqual([200, 404]);

  const email = both[0].ok ? "one@example.com" : "two@example.com";
  expect((await guest("POST", "/login", { email, password: "wrong password" })).status).toBe(401);
  const login = await guest("POST", "/login", { email: email.toUpperCase(), password: form.password });
  expect(login.status).toBe(200);
  const header = login.headers.get("set-cookie")!;
  expect(header).toContain("HttpOnly");
  const api = apiFor(header.split(";")[0]);
  expect(await (await api("GET", "/me")).json()).toMatchObject({ user: { email, role: "member" } });
  expect((await api("GET", "/admin/members")).status).toBe(403);
  await api("POST", "/logout");
  expect(await (await api("GET", "/me")).json()).toMatchObject({ user: null });
});

test("계속 틀리면 로그인을 잠시 막는다", async () => {
  const tries = Array.from({ length: 12 }, () =>
    apiFor("")("POST", "/login", { email: "guess@example.com", password: "wrong password" }),
  );
  const statuses = (await Promise.all(tries)).map((r) => r.status);
  expect(statuses.filter((s) => s === 401)).toHaveLength(10);
  expect(statuses.filter((s) => s === 429)).toHaveLength(2);
});

test("역할 변경과 이용 중지가 접속 중인 사람에게 바로 적용된다", async () => {
  const admin = await account("관리", "admin");
  const other = await account("멤버");
  const room = await enter(other.cookie);
  const path = `/admin/members/${other.user.id}`;
  expect((await other.api("PATCH", path, { role: "admin" })).status).toBe(403);
  expect((await admin.api("PATCH", `/admin/members/${admin.user.id}`, { role: "member" })).status).toBe(400);
  await admin.api("PATCH", path, { role: "admin" });
  await vi.waitFor(() => expect(me(room).role).toBe("admin"));

  const left = vi.fn();
  room.onLeave(left);
  await admin.api("PATCH", path, { disabled: true });
  await vi.waitFor(() => expect(left).toHaveBeenCalled());
  world.rooms = [];
  await expect(enter(other.cookie)).rejects.toThrow("로그인");
});

test("비밀번호 재설정 링크는 한 번만 쓸 수 있고 기존 로그인을 푼다", async () => {
  const admin = await account("관리", "admin");
  const other = await account("멤버");
  const link = await (await admin.api("POST", `/admin/members/${other.user.id}/reset`)).json();
  const guest = apiFor("");
  // 재설정 링크로는 새로 가입할 수 없다.
  const signup = { token: link.token, email: "z@z.kr", password: "new password", name: "침입", color: 0 };
  expect((await guest("POST", "/signup", signup)).status).toBe(404);
  const reset = { token: link.token, password: "new password" };
  expect((await guest("POST", "/reset", reset)).status).toBe(200);
  expect((await guest("POST", "/reset", reset)).status).toBe(404);
  expect(await (await other.api("GET", "/me")).json()).toMatchObject({ user: null });
  const login = { email: other.user.email, password: "new password" };
  expect((await guest("POST", "/login", login)).status).toBe(200);
});

test("다른 사이트에서 보낸 API 요청을 거부한다", async () => {
  const { cookie } = await account("관리", "admin");
  const res = await fetch(`${URL}/api/admin/members`, { headers: { cookie, origin: "http://localhost:9999" } });
  expect(res.status).toBe(403);
});

test("1:1 메시지는 두 사람만 받고, 없던 사람은 나중에 들어와서 본다", async () => {
  const [a, b, c] = await Promise.all([account("가"), account("나"), account("다")]);
  const [roomA, roomC] = await Promise.all([enter(a.cookie), enter(c.cookie)]);
  const [gotA, gotC] = [roomA, roomC].map((room) => {
    const got: DirectMessage[] = [];
    room.onMessage("direct", (m: DirectMessage) => got.push(m));
    return got;
  });
  const send = (to: string) => roomA.request<any, ChatResult>("direct", { with: to, text: "둘만 아는 말" });
  expect(await send(b.user.id)).toEqual({ ok: true });
  expect(await send(a.user.id)).toMatchObject({ ok: false });
  expect(await send("00000000-0000-4000-8000-000000000000")).toMatchObject({ ok: false });
  await vi.waitFor(() => expect(gotA).toHaveLength(1));

  const roomB = await enter(b.cookie);
  roomB.onMessage("direct", () => {});
  expect(await roomB.request("direct-unread")).toEqual({ [a.user.id]: 1 });
  const read = (room: Room<WorldRoom>, other: string) =>
    room.request<any, DirectHistory>("direct-history", { with: other });
  expect((await read(roomB, a.user.id)).messages).toMatchObject([{ text: "둘만 아는 말", from: a.user.id }]);
  await roomB.request("direct-read", { with: a.user.id });
  expect(await roomB.request("direct-unread")).toEqual({});
  // 다른 사람에게는 오지도 않고, 불러올 수도 없다.
  expect(gotC).toEqual([]);
  expect((await read(roomC, a.user.id)).messages).toEqual([]);
  expect((await read(roomC, b.user.id)).messages).toEqual([]);
});

test("사람 목록에는 접속하지 않은 사람도 있고 이메일은 없다", async () => {
  const [a, away] = await Promise.all([account("가"), account("자리 비움")]);
  const people = await (await enter(a.cookie)).request<any, object[]>("people");
  expect(people).toContainEqual({ id: away.user.id, name: "자리 비움", color: 1, role: "member", status: "" });
});

test("자리는 한 사람이 하나씩 갖고, 주인만 꾸민다", async () => {
  const [a, b] = await Promise.all([account("가"), account("나")]);
  const [roomA, roomB] = await Promise.all([enter(a.cookie), enter(b.cookie)]);
  const ask = (room: Room<WorldRoom>, type: string, body?: object) =>
    room.request<any, { ok: boolean }>(type, body);
  const decor = { floor: "moss", items: [{ kind: "nameplate", x: 40, y: 500, text: " 대장 " }] };

  expect(await ask(roomA, "desk-save", decor)).toEqual({ ok: false });
  expect(await ask(roomA, "desk-take", { area: "meeting" })).toEqual({ ok: false });
  const both = await Promise.all([roomA, roomB].map((r) => ask(r, "desk-take", { area: "desk-1" })));
  expect(both.map((r) => r.ok).sort()).toEqual([false, true]);
  const [owner, other] = both[0].ok ? [roomA, roomB] : [roomB, roomA];
  await vi.waitFor(() => expect(other.state.desks.get("desk-1")?.userId).toBe(me(owner).userId));

  expect(await ask(owner, "desk-save", { ...decor, items: [{ kind: "bomb", x: 1, y: 1 }] })).toEqual({ ok: false });
  expect(await ask(owner, "desk-save", decor)).toEqual({ ok: true });
  const saved = { floor: "moss", items: [{ kind: "nameplate", x: 40, y: 80, text: "대장" }] };
  await vi.waitFor(() => expect(JSON.parse(other.state.desks.get("desk-1")!.decor)).toEqual(saved));

  // 옮겨도 꾸민 것은 그대로다.
  expect(await ask(owner, "desk-take", { area: "desk-7" })).toEqual({ ok: true });
  await vi.waitFor(() => {
    expect(other.state.desks.has("desk-1")).toBe(false);
    expect(JSON.parse(other.state.desks.get("desk-7")!.decor)).toEqual(saved);
  });
  expect(await ask(owner, "desk-leave")).toEqual({ ok: true });
  await vi.waitFor(() => expect(other.state.desks.size).toBe(0));
});

test("이름은 겹칠 수 없고, 정한 이름은 다시 로그인해도 그대로다", async () => {
  const first = await account("Dana");
  const second = await account("다나");
  const rename = (who: typeof first, name: string) => who.api("PATCH", "/me", { name, color: 2 });
  const refused = await rename(second, " dana ");
  expect(refused.status).toBe(409);
  expect((await refused.json()).error).toContain("이미 다른 사람이 쓰는 이름");
  // 내 이름을 그대로 두는 것은 겹치는 것이 아니다. 자모로 풀린 한글도 같은 이름이다.
  expect((await rename(first, "Dana")).status).toBe(200);
  expect((await rename(first, "다나".normalize("NFD"))).status).toBe(409);
  const again = apiFor(sessionCookie(await store.createSession(second.user.id)).split(";")[0]);
  expect((await (await again("GET", "/me")).json()).user.name).toBe("다나");

  const { token } = await store.createInvite("member");
  const signup = (name: string) =>
    apiFor("")("POST", "/signup", { token, email: "dana@example.com", password: "password1", name, color: 1 });
  expect((await signup("DANA")).status).toBe(409);
  // 거절돼도 초대 링크는 그대로 쓸 수 있다.
  expect((await signup("Dana 2")).status).toBe(200);
});

test("봇과도 1:1로 채팅하고, 봇의 이름은 겹치지 않는다", async () => {
  const mine = await join("봇주인");
  const bot = async () => {
    const room = await new Client(URL).joinOrCreate<WorldRoom>(ROOM_NAME, { name: "봇 1", color: 1, botKey: BOT_KEY });
    world.rooms.push(room);
    await vi.waitFor(() => expect(room.state.players?.get(room.sessionId)).toBeDefined());
    return room;
  };
  const [a, b] = [await bot(), await bot()];
  expect([me(a).name, me(b).name]).toEqual(["봇 1", "봇 2"]);
  const got: string[] = [];
  const leaked: string[] = [];
  a.onMessage("direct", (m: DirectMessage) => got.push(m.text));
  b.onMessage("direct", (m: DirectMessage) => leaked.push(m.text));
  mine.onMessage("direct", () => {});
  const other = me(a).userId;
  expect(await mine.request("direct", { with: other, text: "안녕" })).toEqual({ ok: true });
  await vi.waitFor(() => expect(got).toEqual(["안녕"]));
  await a.request("direct", { with: me(mine).userId, text: "반가워요" });
  const { messages } = await mine.request<any, any>("direct-history", { with: other });
  expect(messages.map((m: { text: string }) => m.text)).toEqual(["안녕", "반가워요"]);
  expect(leaked).toEqual([]);
});
