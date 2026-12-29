import { expect, test } from "vitest";
import { ASK_AGAIN, keepAnswers, shouldAsk } from "../src/client/meetingRules";

const later = { a: { video: false, leftAt: null } };

test("답한 사람에게는 다시 묻지 않고, 한참 뒤에 만나면 새로 묻는다", () => {
  expect(shouldAsk(undefined, false)).toBe(true);
  expect(shouldAsk(later.a, false)).toBe(false);
  expect(keepAnswers(later, ["a"], 0)).toBe(later);
  const apart = keepAnswers(later, [""], 1000);
  expect(keepAnswers(apart, ["a"], 1000 + ASK_AGAIN - 1)).toEqual(later);
  expect(keepAnswers(apart, ["a"], 1000 + ASK_AGAIN)).toEqual({});
});

test("나중에 하기로 했어도 상대가 화상을 시작하면 다시 묻는다", () => {
  expect(shouldAsk(later.a, true)).toBe(true);
  expect(shouldAsk({ video: true, leftAt: null }, true)).toBe(false);
});
