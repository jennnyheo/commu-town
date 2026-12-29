import { expect, test } from "vitest";
import { SPEED } from "../src/shared/config";
import { areaAt, canStand, moveWithCollision, OFFICES, TILE } from "../src/shared/map";
import { findPath, type Point } from "../src/shared/path";

const tile = (x: number, y: number): Point => ({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE });
const start = tile(12, 12);

/** 실제 이동과 같은 방법으로 끝까지 걸어 본다. */
function walk(from: Point, path: Point[]) {
  let at = from;
  for (const goal of path)
    for (let i = 0; i < 1000 && Math.hypot(goal.x - at.x, goal.y - at.y) > 0.5; i++) {
      const d = Math.hypot(goal.x - at.x, goal.y - at.y);
      const step = Math.min(d, SPEED / 60);
      at = moveWithCollision(at.x, at.y, ((goal.x - at.x) / d) * step, ((goal.y - at.y) / d) * step);
    }
  return at;
}

test("모든 방의 문 앞까지 벽에 걸리지 않고 걸어간다", () => {
  for (const goal of [tile(29, 3), tile(37, 23), ...OFFICES.map((o) => tile(o.x + 2, o.y + 4))]) {
    const end = walk(start, findPath(start, goal));
    expect(Math.hypot(end.x - goal.x, end.y - goal.y)).toBeLessThan(1);
  }
});

test("막힌 곳을 누르면 가까운 빈 곳까지 가고, 빈 바닥은 곧장 간다", () => {
  const end = walk(start, findPath(start, tile(32, 6)));
  expect(canStand(end.x, end.y)).toBe(true);
  expect(areaAt(end.x, end.y)).toBe("meeting");
  expect(findPath(start, tile(16, 14))).toEqual([tile(16, 14)]);
  expect(walk(start, findPath(start, { x: -500, y: -500 })).x).toBeGreaterThan(0);
});
