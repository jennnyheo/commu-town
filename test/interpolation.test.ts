import { expect, test } from "vitest";
import { Interpolator, RENDER_DELAY } from "../src/client/interpolation";

test("위치 갱신 사이를 일정한 속도로 잇는다", () => {
  const path = new Interpolator(0, 0);
  for (let i = 1; i <= 10; i++) path.push(1000 + i * 50, i * 10, 0);
  expect(path.at(1325 + RENDER_DELAY).x).toBeCloseTo(65);
  expect(path.at(5000).x).toBe(100);
});

test("오래 멈춰 있다가 움직여도 순간이동하지 않는다", () => {
  const path = new Interpolator(0, 0);
  path.push(10_000, 10, 0);
  expect(path.at(10_000).x).toBe(0);
  expect(path.at(9_975 + RENDER_DELAY).x).toBeCloseTo(5);
});
