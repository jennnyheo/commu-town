import { AVATAR_COLORS, type Direction } from "../shared/config";
import { hex } from "./color";
import type { Fill } from "./pixel";

// 나무 작업실 사람들. 색마다 머리 모양이 다르고 모두 가죽 앞치마를 두른다.
export const ART_W = 18;
export const ART_H = 28;
/** 서 있는 모습과 두 걸음 */
export const FRAMES = 3;

const SKIN = "#f3c9a5";
const SKIN_SHADE = "#dba67f";
const BLUSH = "#e59a82";
const EYE = "#3a2a20";
const APRON = "#8b5e3c";
const APRON_DARK = "#6f4a2f";
const PANTS = "#4d4a55";
const SHOE = "#33261f";
const OUTLINE = "#3a2a20";

type Hair = "short" | "long" | "bun" | "beanie";
const LOOKS: { hair: Hair; tone: string }[] = [
  { hair: "short", tone: "#4a3023" },
  { hair: "bun", tone: "#7a4a2b" },
  { hair: "beanie", tone: "#3b2a22" },
  { hair: "long", tone: "#2f2624" },
  { hair: "bun", tone: "#39302f" },
  { hair: "long", tone: "#8f5631" },
  { hair: "beanie", tone: "#a06a3c" },
  { hair: "short", tone: "#b98a4e" },
];

/** 왼쪽 위가 (0, 0)인 그림. 발바닥은 맨 아래에서 한 칸 위에 온다. */
export function paintAvatar(target: Fill, index: number, dir: Direction, frame: number) {
  const grid: (string | undefined)[][] = Array.from({ length: ART_H }, () => []);
  const mirror = dir === "left";
  const p: Fill = (color, x, y, w = 1, h = 1) => {
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) grid[j][mirror ? ART_W - 1 - i : i] = color;
  };

  const shirt = hex(AVATAR_COLORS[index] ?? AVATAR_COLORS[0]);
  const { hair, tone } = LOOKS[index] ?? LOOKS[0];
  const side = dir === "left" || dir === "right";
  // 걸을 때 몸이 한 칸 올라간다.
  const top = frame ? 2 : 3;

  if (side) {
    const reach = frame === 1 ? 2 : frame === 2 ? -1 : 0;
    p(SHOE, 7 - reach, 25, 3, 2);
    p(PANTS, 7 - reach, 20, 3, 5);
    p(SHOE, 8 + reach, 25, 3, 2);
    p(PANTS, 8 + reach, 20, 3, 5);
    p(shirt, 6, top + 10, 6, 8);
    p(APRON, 9, top + 12, 3, 7);
    p(APRON_DARK, 6, top + 14, 3);
    p(shirt, 8 - reach, top + 11, 2, 4);
    p(SKIN, 8 - reach, top + 15, 2, 2);
    p(SKIN, 5, top + 1, 8, 9);
    p(tone, 4, top, 8, 3);
    p(tone, 4, top + 3, 4, hair === "long" ? 9 : 5);
    p(tone, 12, top + 1, 1, 1);
    p(EYE, 11, top + 5, 1, 2);
    p(BLUSH, 10, top + 7, 2);
    if (hair === "bun") p(tone, 3, top - 1, 4, 3);
  } else {
    const [left, right] = [frame === 1 ? 2 : 0, frame === 2 ? 2 : 0];
    p(PANTS, 6, 20, 2, 5 - left);
    p(SHOE, 5, 25 - left, 3, 2);
    p(PANTS, 10, 20, 2, 5 - right);
    p(SHOE, 10, 25 - right, 3, 2);
    p(shirt, 5, top + 10, 8, 8);
    p(shirt, 4, top + 11, 1, 4);
    p(shirt, 13, top + 11, 1, 4);
    p(SKIN, 4, top + 15, 1, 2);
    p(SKIN, 13, top + 15, 1, 2);
    p(SKIN, 5, top + 1, 8, 9);
    if (dir === "down") {
      p(SKIN_SHADE, 6, top + 9, 6);
      p(APRON, 6, top + 12, 6, 7);
      p(APRON, 6, top + 10, 1, 2);
      p(APRON, 11, top + 10, 1, 2);
      p(APRON_DARK, 7, top + 15, 4, 2);
      p(tone, 5, top, 8, 3);
      p(tone, 4, top + 1, 1, hair === "long" ? 11 : 5);
      p(tone, 13, top + 1, 1, hair === "long" ? 11 : 5);
      p(tone, 5, top + 3, 2);
      p(EYE, 6, top + 5, 1, 2);
      p(EYE, 11, top + 5, 1, 2);
      p(BLUSH, 5, top + 7);
      p(BLUSH, 12, top + 7);
    } else {
      p(APRON_DARK, 5, top + 14, 8);
      p(APRON_DARK, 8, top + 15, 2, 2);
      p(tone, 5, top, 8, hair === "long" ? 12 : 9);
      p(tone, 4, top + 1, 1, hair === "long" ? 10 : 6);
      p(tone, 13, top + 1, 1, hair === "long" ? 10 : 6);
    }
    if (hair === "bun") p(tone, 7, top - 2, 4, 2);
  }
  if (hair === "beanie") {
    p(shirt, 4, top, 10, 3);
    p(shirt, 5, top - 1, 8);
    p("#f1e4cd", 4, top + 2, 10);
  }

  for (let y = 0; y < ART_H; y++)
    for (let x = 0; x < ART_W; x++) {
      const near = grid[y][x - 1] || grid[y][x + 1] || grid[y - 1]?.[x] || grid[y + 1]?.[x];
      const color = grid[y][x] ?? (near && OUTLINE);
      if (color) target(color, x, y);
    }
}
