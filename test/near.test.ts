import { expect, test, vi } from "vitest";
import { join, walk, peersOf, world } from "./server";

test("가까이 가면 서로 연결되고, 멀어지거나 끊기면 풀린다", async () => {
  const [a, b] = await Promise.all([join("가"), join("나")]);
  await Promise.all([walk(a, [[10, 12]]), walk(b, [[12, 12]])]);
  await vi.waitFor(async () => {
    expect(await peersOf(a)).toEqual([b.sessionId]);
    expect(await peersOf(b)).toEqual([a.sessionId]);
  });
  await walk(b, [[16, 12]]);
  await vi.waitFor(async () => expect(await peersOf(a)).toEqual([]));
  await walk(b, [[12, 12]]);
  await vi.waitFor(async () => expect(await peersOf(a)).toEqual([b.sessionId]));
  b.reconnection.enabled = false;
  b.connection.close(4010);
  world.rooms = [a];
  await vi.waitFor(async () => expect(await peersOf(a)).toEqual([]));
}, 15_000);
