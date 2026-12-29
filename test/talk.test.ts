import { expect, test } from "vitest";
import { canTalk, TALK_FAR, TALK_NEAR } from "../src/shared/talk";

const at = (x: number, area: string) => ({ x, y: 0, area });

test("열린 구역에서는 거리로 정하고, 경계에서 깜빡이지 않는다", () => {
  const between = (TALK_NEAR + TALK_FAR) / 2;
  expect(canTalk(at(0, "office"), at(TALK_NEAR, "office"), false)).toBe(true);
  expect(canTalk(at(0, "office"), at(between, "office"), false)).toBe(false);
  expect(canTalk(at(0, "office"), at(between, "office"), true)).toBe(true);
  expect(canTalk(at(0, "office"), at(TALK_FAR + 1, "office"), true)).toBe(false);
});

test("회의실은 거리와 상관없이 안에 있는 사람끼리만 연결된다", () => {
  expect(canTalk(at(0, "meeting"), at(9999, "meeting"), false)).toBe(true);
  expect(canTalk(at(0, "meeting"), at(1, "office"), true)).toBe(false);
  expect(canTalk(at(0, "office"), at(1, "lounge"), true)).toBe(false);
});
