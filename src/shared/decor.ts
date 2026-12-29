import { cleanName } from "./config";
import { TILE } from "./map";

// 개인 사무실 꾸미기. 위치 단위는 도트(맵에서 2px)이고, 방의 왼쪽 위가 (0, 0)이다.
export const ROOM_DOTS = (5 * TILE) / 2;
export const MAX_ITEMS = 30;

export const FLOORS = { oak: "참나무", moss: "이끼 카펫", clay: "흙 타일", cream: "크림 카펫", blue: "푸른 카펫" };
export type Floor = keyof typeof FLOORS;

interface Kind {
  name: string;
  w: number;
  h: number;
  /** 바닥에 깔려서 밟고 지나가는 것 */
  flat?: boolean;
  /** 처음에 벽에 걸리는 것 */
  wall?: boolean;
}
export type DecorKind =
  | "plant" | "tree" | "cactus" | "flower" | "nameplate" | "monitor" | "laptop" | "lamp" | "mug" | "books"
  | "frame" | "clock" | "poster" | "garland" | "rug" | "cushion" | "cat" | "trophy" | "star" | "heart";
export const KINDS: Record<DecorKind, Kind> = {
  plant: { name: "화분", w: 12, h: 16 },
  tree: { name: "큰 화초", w: 18, h: 28 },
  cactus: { name: "선인장", w: 10, h: 13 },
  flower: { name: "꽃병", w: 9, h: 14 },
  nameplate: { name: "명패", w: 30, h: 10 },
  monitor: { name: "모니터", w: 18, h: 15 },
  laptop: { name: "노트북", w: 14, h: 10 },
  lamp: { name: "스탠드", w: 10, h: 15 },
  mug: { name: "머그잔", w: 6, h: 6 },
  books: { name: "책", w: 12, h: 9 },
  frame: { name: "사진 액자", w: 11, h: 11, wall: true },
  clock: { name: "시계", w: 10, h: 10, wall: true },
  poster: { name: "포스터", w: 14, h: 12, wall: true },
  garland: { name: "가랜드", w: 40, h: 8, wall: true },
  rug: { name: "러그", w: 44, h: 22, flat: true },
  cushion: { name: "쿠션", w: 13, h: 9 },
  cat: { name: "고양이", w: 15, h: 12 },
  trophy: { name: "트로피", w: 9, h: 12 },
  star: { name: "별 스티커", w: 9, h: 9 },
  heart: { name: "하트 스티커", w: 9, h: 8 },
};
export const DECOR_KINDS = Object.keys(KINDS) as DecorKind[];

export interface DecorItem {
  kind: DecorKind;
  /** 그림의 아래쪽 가운데 */
  x: number;
  y: number;
  /** 명패에 쓰는 글 */
  text?: string;
}
export interface Decor {
  floor: Floor;
  items: DecorItem[];
}

export const defaultDecor = (name: string): Decor => ({
  floor: "oak",
  items: [
    { kind: "monitor", x: 34, y: 28 },
    { kind: "nameplate", x: 40, y: 44, text: name },
    { kind: "plant", x: 8, y: 18 },
  ],
});

/** 위쪽 벽(-4)부터 방 아래 끝까지 놓을 수 있다. */
export function clampItem(x: number, y: number) {
  const fit = (v: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(v)));
  return { x: fit(x, 3, ROOM_DOTS - 3), y: fit(y, -4, ROOM_DOTS) };
}

/** 받은 값을 검사한다. 모르는 종류나 숫자가 아닌 위치가 있으면 null. */
export function cleanDecor(value: unknown): Decor | null {
  const { floor, items } = (value ?? {}) as Partial<Decor>;
  if (typeof floor !== "string" || !Object.hasOwn(FLOORS, floor)) return null;
  if (!Array.isArray(items) || items.length > MAX_ITEMS) return null;
  const cleaned: DecorItem[] = [];
  for (const item of items as Partial<DecorItem>[]) {
    const { kind, x, y, text } = item ?? {};
    if (typeof kind !== "string" || !Object.hasOwn(KINDS, kind)) return null;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    cleaned.push({
      kind,
      ...clampItem(x!, y!),
      ...(kind === "nameplate" && { text: cleanName(text) }),
    });
  }
  return { floor, items: cleaned };
}

// 방 안의 책상 자리 (map.ts의 workbench와 같다)
export const DESK = { x: 16, y: 16, w: 48, h: 32 };
export const DESK_DEPTH = DESK.y + DESK.h - 4;

/** 겹칠 때의 순서. 클수록 앞에 보이고, 단위는 방 위쪽부터 잰 도트다. */
export function decorDepth({ kind, x, y }: DecorItem): number {
  if (KINDS[kind].flat) return -2;
  if (y <= 2) return -1;
  const onDesk = x >= DESK.x && x <= DESK.x + DESK.w && y >= DESK.y && y <= DESK.y + DESK.h;
  return onDesk ? DESK_DEPTH + 0.1 + (y - DESK.y) * 0.1 : y;
}

/** 명패는 글자 수에 맞춰 넓어진다. */
export const itemWidth = ({ kind, text }: DecorItem) =>
  kind === "nameplate" ? Math.max(18, 8 + [...(text ?? "")].length * 6) : KINDS[kind].w;
