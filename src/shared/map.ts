// 서버(이동 검증)와 클라이언트(그리기, 이동)가 함께 쓰는 맵 정의. 단위는 타일.
export const TILE = 32;
export const COLS = 40;
export const ROWS = 41;
export const WORLD_W = COLS * TILE;
export const WORLD_H = ROWS * TILE;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export type FurnitureKind = "desk" | "table" | "sofa" | "plant" | "counter" | "board" | "shelf" | "workbench";
export interface Furniture extends Rect {
  kind: FurnitureKind;
}
export interface Area extends Rect {
  id: string;
  name: string;
  /** 안에 있는 사람끼리만, 거리와 상관없이 대화하는 구역 */
  private?: boolean;
}

// 아래층의 개인 사무실 12개. 가운데 복도 위아래로 여섯 개씩 있고, 방마다 책상이 하나 있다.
const OFFICE_X = [1, 7, 13, 22, 28, 34];
const OFFICE_SIZE = 5;
export const OFFICES: Area[] = [26, 35].flatMap((y, row) =>
  OFFICE_X.map((x, i) => ({
    id: `desk-${row * 6 + i + 1}`,
    name: `자리 ${row * 6 + i + 1}`,
    x,
    y,
    w: OFFICE_SIZE,
    h: OFFICE_SIZE,
    private: true,
  })),
);

export const AREAS: Area[] = [
  { id: "office", name: "사무실", x: 1, y: 1, w: 25, h: 24 },
  { id: "meeting", name: "회의실", x: 27, y: 1, w: 12, h: 11, private: true },
  { id: "lounge", name: "라운지", x: 27, y: 13, w: 12, h: 12 },
  { id: "hall", name: "복도", x: 1, y: 32, w: 38, h: 2 },
  // 같은 id라서 복도 전체가 한 구역이다.
  { id: "hall", name: "복도", x: 19, y: 25, w: 2, h: 7 },
  { id: "hall", name: "복도", x: 19, y: 34, w: 2, h: 6 },
  ...OFFICES,
];

/** 해당 위치의 구역 id. 문간처럼 어느 구역도 아니면 null. */
export function areaAt(px: number, py: number): string | null {
  const x = px / TILE;
  const y = py / TILE;
  const area = AREAS.find((a) => x >= a.x && x < a.x + a.w && y >= a.y && y < a.y + a.h);
  return area?.id ?? null;
}

export const areaName = (id: string) => AREAS.find((a) => a.id === id)?.name ?? "";

export const WALLS: Rect[] = [
  { x: 0, y: 0, w: COLS, h: 1 },
  { x: 0, y: ROWS - 1, w: COLS, h: 1 },
  // 사무실·라운지와 아래층 사이. 비어 있는 x 19~20이 통로다.
  { x: 1, y: 25, w: 18, h: 1 },
  { x: 21, y: 25, w: 18, h: 1 },
  // 개인 사무실 사이 벽과, 가운데가 문인 복도 쪽 벽
  ...[6, 12, 18, 21, 27, 33].flatMap((x) => [
    { x, y: 26, w: 1, h: 6 },
    { x, y: 34, w: 1, h: 6 },
  ]),
  ...OFFICE_X.flatMap((x) =>
    [31, 34].flatMap((y) => [
      { x, y, w: 2, h: 1 },
      { x: x + 3, y, w: 2, h: 1 },
    ]),
  ),
  { x: 0, y: 1, w: 1, h: ROWS - 2 },
  { x: COLS - 1, y: 1, w: 1, h: ROWS - 2 },
  // 사무실 오른쪽 벽. 비어 있는 y 5~6, 18~19가 문이다.
  { x: 26, y: 1, w: 1, h: 4 },
  { x: 26, y: 7, w: 1, h: 11 },
  { x: 26, y: 20, w: 1, h: 5 },
  // 회의실과 라운지 사이 벽
  { x: 27, y: 12, w: 12, h: 1 },
];

const desks: Furniture[] = [4, 17].flatMap((y) =>
  [3, 10, 17].map((x) => ({ kind: "desk" as const, x, y, w: 4, h: 2 })),
);

export const FURNITURE: Furniture[] = [
  ...desks,
  ...OFFICES.map((o) => ({ kind: "workbench" as const, x: o.x + 1, y: o.y + 1, w: 3, h: 2 })),
  { kind: "plant", x: 19, y: 39, w: 1, h: 1 },
  { kind: "plant", x: 20, y: 39, w: 1, h: 1 },
  { kind: "shelf", x: 5, y: 1, w: 3, h: 1 },
  { kind: "shelf", x: 12, y: 1, w: 3, h: 1 },
  { kind: "shelf", x: 19, y: 1, w: 3, h: 1 },
  { kind: "plant", x: 1, y: 1, w: 1, h: 1 },
  { kind: "plant", x: 25, y: 1, w: 1, h: 1 },
  { kind: "plant", x: 1, y: 24, w: 1, h: 1 },
  { kind: "plant", x: 25, y: 24, w: 1, h: 1 },
  { kind: "board", x: 30, y: 1, w: 6, h: 1 },
  { kind: "table", x: 30, y: 5, w: 6, h: 3 },
  { kind: "plant", x: 38, y: 11, w: 1, h: 1 },
  { kind: "counter", x: 29, y: 13, w: 7, h: 1 },
  { kind: "sofa", x: 30, y: 17, w: 5, h: 1 },
  { kind: "table", x: 31, y: 19, w: 3, h: 1 },
  { kind: "sofa", x: 30, y: 21, w: 5, h: 1 },
  { kind: "plant", x: 38, y: 24, w: 1, h: 1 },
];

/** 밟고 지나가는 깔개 */
export const RUGS: Rect[] = [
  { x: 8, y: 9, w: 10, h: 6 },
  { x: 29, y: 16, w: 7, h: 7 },
];
/** 위쪽 벽에 난 창문의 왼쪽 칸. 창문은 두 칸 너비다. */
export const WINDOWS = [2, 9, 16, 23];

/** 입장 위치로 쓰는 빈 공간 */
export const SPAWN: Rect = { x: 9, y: 10, w: 8, h: 4 };

const solid = new Uint8Array(COLS * ROWS);
for (const r of [...WALLS, ...FURNITURE]) {
  for (let y = r.y; y < r.y + r.h; y++) solid.fill(1, y * COLS + r.x, y * COLS + r.x + r.w);
}

export function isSolidAt(px: number, py: number): boolean {
  const tx = Math.floor(px / TILE);
  const ty = Math.floor(py / TILE);
  if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return true;
  return solid[ty * COLS + tx] === 1;
}

// 아바타의 (x, y)는 발 중심이고, 충돌 영역은 발 주변의 작은 사각형이다.
const HALF_W = 10;
const HALF_H = 6;
const EPS = 0.01;

export function canStand(x: number, y: number): boolean {
  const w = HALF_W - EPS;
  const h = HALF_H - EPS;
  return !(
    isSolidAt(x - w, y - h) ||
    isSolidAt(x + w, y - h) ||
    isSolidAt(x - w, y + h) ||
    isSolidAt(x + w, y + h)
  );
}

function slide(from: number, delta: number, free: (v: number) => boolean): number {
  let at = from;
  let left = Math.abs(delta);
  const sign = Math.sign(delta);
  while (left > 0) {
    const next = at + sign * Math.min(1, left);
    if (!free(next)) break;
    at = next;
    left -= 1;
  }
  return at;
}

/** 벽에 막히면 막히지 않은 축으로 미끄러지며 이동한다. */
export function moveWithCollision(x: number, y: number, dx: number, dy: number) {
  const nx = slide(x, dx, (v) => canStand(v, y));
  const ny = slide(y, dy, (v) => canStand(nx, v));
  return { x: nx, y: ny };
}

/**
 * 두 지점 사이를 벽을 통과하지 않고 지나갈 수 있는지 본다.
 * 모서리를 도는 정상 이동이 걸리지 않도록 몸 전체가 아니라 중심선만 검사한다.
 */
export function pathIsClear(x0: number, y0: number, x1: number, y1: number): boolean {
  const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 4);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (isSolidAt(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return false;
  }
  return true;
}

export function randomSpawn() {
  return {
    x: (SPAWN.x + 0.5 + Math.random() * (SPAWN.w - 1)) * TILE,
    y: (SPAWN.y + 0.5 + Math.random() * (SPAWN.h - 1)) * TILE,
  };
}
