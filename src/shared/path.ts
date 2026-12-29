import { canStand, COLS, isSolidAt, ROWS, TILE } from "./map";

export interface Point {
  x: number;
  y: number;
}
const center = (tile: number): Point => ({
  x: ((tile % COLS) + 0.5) * TILE,
  y: (Math.floor(tile / COLS) + 0.5) * TILE,
});

/** 몸이 걸리지 않고 곧장 갈 수 있는지 */
function straight(a: Point, b: Point): boolean {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 2);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!canStand(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return false;
  }
  return true;
}

/** 벽을 피해 걸어갈 지점들. 갈 수 없는 곳을 고르면 그곳에서 가장 가까운 빈 곳까지 간다. */
export function findPath(from: Point, to: Point): Point[] {
  const start = Math.floor(from.y / TILE) * COLS + Math.floor(from.x / TILE);
  const previous = new Map<number, number>([[start, -1]]);
  const away = (tile: number) => Math.hypot(center(tile).x - to.x, center(tile).y - to.y);
  let goal = start;
  // Map은 도는 중에 넣은 것도 이어서 돌기 때문에 그대로 너비 우선 탐색의 줄이 된다.
  for (const tile of previous.keys()) {
    if (away(tile) < away(goal)) goal = tile;
    const [x, y] = [tile % COLS, Math.floor(tile / COLS)];
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      const next = ny * COLS + nx;
      const at = center(next);
      if (!previous.has(next) && !isSolidAt(at.x, at.y)) previous.set(next, tile);
    }
  }

  const points: Point[] = [];
  for (let tile = goal; tile !== -1; tile = previous.get(tile)!) points.unshift(center(tile));
  if (canStand(to.x, to.y) && straight(center(goal), to)) points.push(to);

  // 곧장 갈 수 있는 구간은 하나로 합친다.
  const path: Point[] = [];
  let at = from;
  for (let i = 0; i < points.length; ) {
    let far = i;
    for (let j = points.length - 1; j > i; j--)
      if (straight(at, points[j])) {
        far = j;
        break;
      }
    at = points[far];
    path.push(at);
    i = far + 1;
  }
  return path;
}
