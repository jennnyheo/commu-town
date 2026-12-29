import { Client } from "@colyseus/sdk";
import { expect, test, vi } from "vitest";
import type { WorldRoom } from "../src/server/WorldRoom";
import { CHAT_BURST } from "../src/shared/chat";
import { ROOM_NAME, SPEED } from "../src/shared/config";
import { TILE } from "../src/shared/map";
import type { VoiceGrant } from "../src/shared/talk";
import { URL, BOT_KEY, world, account, join, enter, me, inbox, say, historyOf, walk } from "./server";

test("여러 명이 같은 공간에서 서로를 온라인으로 본다", async () => {
  const [a, b, c] = await Promise.all([join("가"), join("나"), join("다")]);
  for (const viewer of [a, b, c])
    await vi.waitFor(() => {
      const names = [...viewer.state.players.values()].map((p) => p.name).sort();
      expect(names).toEqual(["가", "나", "다"]);
      expect([...viewer.state.players.values()].every((p) => p.connected)).toBe(true);
    });
  await c.leave();
  world.rooms = [a, b];
  await vi.waitFor(() => expect(a.state.players.size).toBe(2));
});

test("움직이면 다른 사람 화면에도 같은 위치로 보인다", async () => {
  const a = await join("가");
  const b = await join("나");
  const x = me(a).x + 10;
  const y = me(a).y;
  a.send("move", { x, y, dir: "right" });
  await vi.waitFor(() => {
    expect(me(b, a).x).toBeCloseTo(x, 2);
    expect(me(b, a).dir).toBe("right");
  });
});

test("순간이동, 벽 통과, 잘못된 값은 거부한다", async () => {
  const a = await join("가");
  const before = { x: me(a).x, y: me(a).y };
  const corrected = vi.fn();
  a.onMessage("correct", corrected);
  a.send("move", { x: before.x + SPEED * 3, y: before.y, dir: "right" });
  a.send("move", { x: TILE / 2, y: TILE / 2, dir: "left" });
  await vi.waitFor(() => expect(corrected).toHaveBeenCalledTimes(2));
  a.send("move", { x: Number.NaN, y: 1, dir: "up" });
  a.send("move", { x: before.x, y: before.y, dir: "sideways" });
  a.send("move", null);
  await new Promise((r) => setTimeout(r, 150));
  expect(me(a).x).toBe(before.x);
  expect(me(a).dir).toBe("down");
});

test("로그인하지 않거나 다른 사이트에서 온 요청은 입장할 수 없다", async () => {
  await expect(enter("")).rejects.toThrow("로그인");
  await expect(enter("mo_session=wrong")).rejects.toThrow("로그인");
  const { cookie } = await account("가");
  const elsewhere = new Client(URL, { headers: { cookie, origin: "http://localhost:9999" } });
  await expect(elsewhere.joinOrCreate(ROOM_NAME)).rejects.toThrow("로그인");
});

test("이름은 보낸 값이 아니라 계정의 값을 쓰고, 봇은 키가 맞아야 들어온다", async () => {
  const { cookie } = await account("진짜");
  const client = new Client(URL, { headers: { cookie } });
  const room = await client.joinOrCreate<WorldRoom>(ROOM_NAME, { name: "가짜", color: 3 });
  world.rooms.push(room);
  await vi.waitFor(() => expect(me(room).name).toBe("진짜"));
  const bot = { name: "봇", color: 1 };
  await expect(new Client(URL).joinOrCreate(ROOM_NAME, { ...bot, botKey: "x" })).rejects.toThrow();
  world.rooms.push(await new Client(URL).joinOrCreate(ROOM_NAME, { ...bot, botKey: BOT_KEY }));
});

test("연결이 끊기면 표시되고, 재접속하면 같은 아바타로 돌아온다", async () => {
  const a = await join("가");
  const b = await join("나");
  a.reconnection.enabled = false;
  const { sessionId, reconnectionToken } = a;
  world.rooms = [b];
  a.connection.close(4010);
  await vi.waitFor(() => expect(b.state.players.get(sessionId)?.connected).toBe(false));
  const back = await new Client(URL).reconnect<WorldRoom>(reconnectionToken);
  back.onMessage("correct", () => {});
  back.onMessage("peers", () => {});
  world.rooms.push(back);
  expect(back.sessionId).toBe(sessionId);
  await vi.waitFor(() => expect(b.state.players.get(sessionId)?.connected).toBe(true));
});

test("전체 채팅은 모두에게 가고, 나중에 온 사람도 최근 내용을 본다", async () => {
  const [a, b] = await Promise.all([join("가"), join("나")]);
  const gotB = inbox(b);
  expect(await say(a, "all", " 안녕\n하세요 ")).toEqual({ ok: true });
  await vi.waitFor(() => expect(gotB).toHaveLength(1));
  expect(gotB[0]).toMatchObject({ name: "가", text: "안녕 하세요", scope: "all" });
  const c = await join("다");
  expect((await historyOf(c)).messages.at(-1)).toMatchObject({ text: "안녕 하세요" });
});

test("구역 채팅은 같은 구역에만 가고 기록에도 남지 않는다", async () => {
  const [a, b, c] = await Promise.all([join("가"), join("나"), join("다")]);
  const [gotA, gotB, gotC] = [a, b, c].map(inbox);
  await walk(a, [[23, 11], [25, 6], [28, 6]]);
  await vi.waitFor(() => expect(me(b, a).area).toBe("meeting"));

  await say(a, "area", "회의실 비밀");
  await say(b, "area", "사무실 이야기");
  await vi.waitFor(() => expect(gotC).toHaveLength(1));
  await new Promise((r) => setTimeout(r, 150));
  expect(gotA.map((m) => m.text)).toEqual(["회의실 비밀"]);
  expect(gotB.map((m) => m.text)).toEqual(["사무실 이야기"]);
  expect(gotC.map((m) => m.text)).toEqual(["사무실 이야기"]);
  const { messages } = await historyOf(b);
  expect(messages.some((m) => /비밀|이야기/.test(m.text))).toBe(false);
}, 15_000);

test("빈 메시지, 잘못된 범위, 도배를 거부한다", async () => {
  const a = await join("가");
  inbox(a);
  expect(await say(a, "all", "  ")).toMatchObject({ ok: false });
  expect(await say(a, "secret", "x")).toMatchObject({ ok: false });
  expect(await a.request("chat", null)).toMatchObject({ ok: false });
  const results = await Promise.all(Array.from({ length: CHAT_BURST + 3 }, () => say(a, "all", "ㅋ")));
  expect(results.filter((r) => r.ok)).toHaveLength(CHAT_BURST);
  expect(results.at(-1)).toEqual({ ok: false, reason: "too-fast" });
});

test("음성 입장권은 본인 이름과 마이크, 카메라, 화면 공유 권한만 담는다", async () => {
  const a = await join("가");
  const grant = await a.request<any, VoiceGrant>("voice-token");
  if (!grant.ok) throw new Error("입장권이 없음");
  const claims = JSON.parse(Buffer.from(grant.token.split(".")[1], "base64url").toString());
  expect(claims.sub).toBe(a.sessionId);
  expect(claims.video).toMatchObject({
    room: `world-${a.roomId}`,
    canPublishData: false,
    canPublishSources: ["microphone", "camera", "screen_share", "screen_share_audio"],
  });
  expect(claims.video.roomAdmin).toBeFalsy();
});

test("장치를 켠 사람은 다른 사람에게도 표시된다", async () => {
  const [a, b] = [await join("하나"), await join("둘")];
  expect(me(b, a).live).toBe(false);
  a.send("live", true);
  await vi.waitFor(() => expect(me(b, a).live).toBe(true));
  a.send("live", "yes");
  await vi.waitFor(() => expect(me(b, a).live).toBe(false));
});
