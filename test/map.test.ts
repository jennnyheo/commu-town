import { expect, test } from "vitest";
import { cleanName } from "../src/shared/config";
import {
  AREAS, canStand, COLS, isSolidAt, moveWithCollision, pathIsClear, ROWS, SPAWN, TILE,
} from "../src/shared/map";

const center = (t: number) => (t + 0.5) * TILE;

test("입장 위치는 모두 빈 공간이다", () => {
  for (let y = SPAWN.y; y < SPAWN.y + SPAWN.h; y++)
    for (let x = SPAWN.x; x < SPAWN.x + SPAWN.w; x++)
      expect(canStand(center(x), center(y))).toBe(true);
});

test("모든 빈 타일은 입장 위치에서 걸어갈 수 있다", () => {
  const seen = new Set<number>([SPAWN.y * COLS + SPAWN.x]);
  for (const at of seen) {
    const x = at % COLS;
    const y = Math.floor(at / COLS);
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]])
      if (!isSolidAt(center(nx), center(ny))) seen.add(ny * COLS + nx);
  }
  let open = 0;
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) if (!isSolidAt(center(x), center(y))) open++;
  expect(seen.size).toBe(open);
  for (const a of AREAS) expect(a.x + a.w).toBeLessThan(COLS);
});

test("벽 앞에서 멈추고 벽을 따라 미끄러진다", () => {
  const p = moveWithCollision(center(1), center(10), -100, 50);
  expect(p.x).toBeGreaterThanOrEqual(TILE + 9.9);
  expect(p.y).toBeCloseTo(center(10) + 50);
  expect(canStand(p.x, p.y)).toBe(true);
});

test("벽을 가로지르는 경로는 막힌다", () => {
  expect(pathIsClear(center(25), center(10), center(27), center(10))).toBe(false);
  expect(pathIsClear(center(25), center(5), center(27), center(5))).toBe(true);
});

test("이름을 정리한다", () => {
  expect(cleanName("  홍  길동\n")).toBe("홍 길동");
  expect(cleanName("   ")).toBe("");
  expect(cleanName(3)).toBe("");
  expect([...cleanName("가".repeat(50))].length).toBe(12);
});
