import { DESK, type DecorKind, type Floor, KINDS, ROOM_DOTS } from "../shared/decor";
import { type Fill, grain } from "./pixel";

const T = 16;

/** 참나무 마루. 널빤지 하나가 가로 네 칸이다. */
export function paintPlanks(p: Fill, tx: number, ty: number) {
  for (let row = 0; row < 2; row++) {
    const line = ty * 2 + row;
    const shift = tx + (line % 4);
    const tone = grain(Math.floor(shift / 4), line);
    const [x, y] = [tx * T, ty * T + row * 8];
    p(tone < 0.33 ? "#deb98c" : tone < 0.66 ? "#dab586" : "#d7b181", x, y, T, 8);
    p("#cba274", x, y + 7, T);
    if (shift % 4 === 0) p("#cba274", x, y, 1, 7);
    if (grain(tx, line + 90) > 0.7) p("#cda576", x + 3, y + 3, 7);
  }
}

export const MOSS = ["#a3b08a", "#98a67e", "#adb995"];
const CREAM = ["#e9dcc3", "#dfd0b3", "#f1e7d3"];
const BLUE = ["#8ba5a8", "#7f9a9e", "#98b1b3"];

export function paintCarpet(p: Fill, tx: number, ty: number, [base, dark, light]: string[]) {
  p(base, tx * T, ty * T, T, T);
  for (let i = 0; i < 6; i++) {
    const x = Math.floor(grain(tx * 7 + i, ty) * (T - 2));
    const y = Math.floor(grain(tx, ty * 7 + i) * T);
    p(i % 2 ? dark : light, tx * T + x, ty * T + y, 2);
  }
}

/** 구운 흙 타일 */
export function paintClay(p: Fill, tx: number, ty: number) {
  const [x, y] = [tx * T, ty * T];
  p("#c08a68", x, y, T, T);
  p((tx + ty) % 2 ? "#d3a07c" : "#cb9672", x, y, T - 1, T - 1);
  p("#dcae8c", x, y, T - 1, 1);
}

/** 개인 사무실의 바닥 */
export function paintOfficeFloor(p: Fill, floor: Floor) {
  for (let y = 0; y < ROOM_DOTS / T; y++)
    for (let x = 0; x < ROOM_DOTS / T; x++) {
      if (floor === "oak") paintPlanks(p, x, y);
      else if (floor === "clay") paintClay(p, x, y);
      else paintCarpet(p, x, y, floor === "moss" ? MOSS : floor === "cream" ? CREAM : BLUE);
    }
  p("rgba(58, 42, 32, 0.16)", 0, 0, ROOM_DOTS, 3);
}

/** 아래가 트인 벽. 회벽과 나무 걸레받이가 보인다. */
export function paintWallFace(p: Fill, x: number, y: number, w: number) {
  p("#5b3e2b", x, y, w, 3);
  p("#f3e6cf", x, y + 3, w, 10);
  p("#e6d4b6", x, y + 11, w, 2);
  p("#8b5e3c", x, y + 13, w, 3);
}

/** 개인 사무실의 빈 책상 */
export function paintWorkbench(p: Fill, w = DESK.w, h = DESK.h) {
  p("rgba(58, 42, 32, 0.2)", 1, h - 1, w - 1, 1);
  p("#7a5033", 2, h - 9, w - 4, 7);
  p("#69432a", 2, h - 4, w - 4, 2);
  p("#c48f5c", 0, 0, w, h - 9);
  p("#d8a873", 0, 0, w, 2);
  p("#a87443", 0, h - 10, w, 2);
  for (let i = 0; i < 5; i++) p("#b98250", 3 + ((i * 17) % (w - 14)), 5 + i * 3, 9);
}

function pot(p: Fill, x: number, y: number, w: number, h: number) {
  p("#a84f33", x + 1, y + 2, w - 2, h - 2);
  p("#c65a3c", x, y, w, 3);
}

const ART: Record<DecorKind, (p: Fill, w: number, h: number) => void> = {
  plant(p) {
    p("#4d6b3c", 0, 4, 5, 6);
    p("#4d6b3c", 7, 4, 5, 6);
    p("#64854f", 3, 0, 6, 11);
    p("#7ea066", 4, 1, 2, 5);
    pot(p, 2, 9, 8, 7);
  },
  tree(p) {
    p("#6f4a2f", 8, 12, 2, 10);
    p("#4d6b3c", 0, 6, 18, 9);
    p("#64854f", 2, 1, 14, 12);
    p("#7ea066", 4, 2, 5, 4);
    p("#7ea066", 11, 6, 4, 3);
    p("#7ea066", 2, 9, 3, 3);
    pot(p, 4, 20, 10, 8);
  },
  cactus(p) {
    p("#64854f", 3, 0, 4, 9);
    p("#64854f", 0, 3, 2, 4);
    p("#64854f", 1, 5, 3, 2);
    p("#64854f", 8, 2, 2, 4);
    p("#64854f", 6, 4, 3, 2);
    p("#e59a82", 4, 0, 2);
    p("#7ea066", 4, 2, 1, 6);
    pot(p, 2, 8, 6, 5);
  },
  flower(p) {
    p("#64854f", 4, 4, 1, 6);
    p("#64854f", 2, 6, 5);
    p("#c65a3c", 0, 2, 3, 3);
    p("#e2b04a", 3, 0, 3, 4);
    p("#c97f86", 6, 2, 3, 3);
    p("#8fb9b4", 2, 9, 5, 5);
    p("#b9d8cf", 3, 9, 1, 4);
  },
  nameplate(p, w, h) {
    p("#5b3e2b", 0, 0, w, h);
    p("#e2b04a", 1, 1, w - 2, h - 3);
    p("#f6dfa4", 1, 1, w - 2);
  },
  monitor(p) {
    p("#3a2a20", 0, 0, 18, 12);
    p("#8fb9b4", 1, 1, 16, 9);
    p("#b9d8cf", 2, 2, 6, 2);
    p("#5f7f7e", 2, 6, 9);
    p("#5f7f7e", 2, 8, 6);
    p("#3a2a20", 8, 12, 2);
    p("#3a2a20", 5, 13, 8, 2);
  },
  laptop(p) {
    p("#46525c", 1, 0, 12, 7);
    p("#b9d8cf", 2, 1, 10, 5);
    p("#5f7f7e", 3, 3, 6);
    p("#d5d0c6", 0, 7, 14, 3);
    p("#9b968c", 2, 8, 10);
  },
  lamp(p) {
    p("#fff0b8", 1, 6, 8, 2);
    p("#c65a3c", 2, 0, 6, 3);
    p("#c65a3c", 1, 3, 8, 3);
    p("#5b3e2b", 4, 8, 2, 5);
    p("#5b3e2b", 2, 13, 6, 2);
  },
  mug(p) {
    p("#f1e4cd", 0, 0, 4, 6);
    p("#5b3e2b", 0, 0, 4, 1);
    p("#d6c4a4", 4, 1, 2);
    p("#d6c4a4", 5, 2, 1, 2);
    p("#d6c4a4", 4, 4, 2);
  },
  books(p) {
    p("#4f8391", 1, 0, 9, 3);
    p("#f1e4cd", 9, 1, 1, 1);
    p("#e2b04a", 0, 3, 11, 3);
    p("#b9563a", 1, 6, 11, 3);
    p("#f1e4cd", 11, 7);
  },
  frame(p) {
    p("#8b5e3c", 0, 0, 11, 11);
    p("#fbf5ea", 1, 1, 9, 9);
    p("#a9cfd0", 2, 2, 7, 4);
    p("#7ea066", 2, 5, 7, 4);
    p("#e2b04a", 7, 2, 2, 2);
  },
  clock(p) {
    p("#5b3e2b", 2, 0, 6, 10);
    p("#5b3e2b", 0, 2, 10, 6);
    p("#fbf5ea", 2, 1, 6, 8);
    p("#fbf5ea", 1, 2, 8, 6);
    p("#3a2a20", 5, 2, 1, 4);
    p("#c65a3c", 5, 5, 3);
  },
  poster(p) {
    p("#f1e4cd", 0, 0, 14, 12);
    p("#4f8391", 1, 1, 12, 10);
    p("#e2b04a", 8, 2, 4, 4);
    p("#64854f", 1, 7, 12, 4);
    p("#7ea066", 3, 5, 5, 4);
  },
  garland(p, w) {
    p("#8b5e3c", 0, 1, w);
    ["#c65a3c", "#e2b04a", "#64854f", "#4f8391", "#c97f86", "#e2b04a"].forEach((color, i) => {
      const x = 2 + i * 6;
      p(color, x, 1, 5, 3);
      p(color, x + 1, 4, 3, 2);
      p(color, x + 2, 6);
    });
  },
  rug(p, w, h) {
    p("#8f3f2a", 0, 0, w, h);
    p("#f0dcb8", 1, 1, w - 2, h - 2);
    p("#64854f", 2, 2, w - 4, h - 4);
    for (let x = 6; x < w - 8; x += 8) {
      p("#e2b04a", x, h / 2 - 2, 4, 4);
      p("#f0dcb8", x + 1, h / 2 - 1, 2, 2);
    }
  },
  cushion(p) {
    p("#a34930", 0, 1, 13, 8);
    p("#c65a3c", 1, 0, 11, 7);
    p("#e2b04a", 5, 2, 3, 3);
  },
  cat(p) {
    p("#a06a3c", 3, 5, 11, 7);
    p("#c48f5c", 4, 4, 9, 6);
    p("#c48f5c", 0, 3, 7, 6);
    p("#a06a3c", 0, 1, 2, 2);
    p("#a06a3c", 5, 1, 2, 2);
    p("#3a2a20", 1, 5);
    p("#3a2a20", 5, 5);
    p("#e59a82", 3, 6);
    p("#a06a3c", 13, 7, 2, 4);
    p("#a06a3c", 8, 4, 1, 3);
    p("#a06a3c", 11, 4, 1, 3);
  },
  trophy(p) {
    p("#e2b04a", 2, 0, 5, 6);
    p("#f6dfa4", 3, 1, 1, 4);
    p("#b98a2e", 0, 1, 2);
    p("#b98a2e", 0, 1, 1, 3);
    p("#b98a2e", 7, 1, 2);
    p("#b98a2e", 8, 1, 1, 3);
    p("#b98a2e", 4, 6, 1, 3);
    p("#5b3e2b", 2, 9, 5, 3);
  },
  star(p) {
    p("#e2b04a", 4, 0, 1, 2);
    p("#e2b04a", 3, 2, 3);
    p("#e2b04a", 0, 3, 9);
    p("#e2b04a", 1, 4, 7);
    p("#e2b04a", 2, 5, 5, 2);
    p("#e2b04a", 1, 7, 3);
    p("#e2b04a", 5, 7, 3);
    p("#e2b04a", 1, 8);
    p("#e2b04a", 7, 8);
    p("#f6dfa4", 3, 3, 2, 2);
  },
  heart(p) {
    p("#c65a3c", 1, 0, 3, 2);
    p("#c65a3c", 5, 0, 3, 2);
    p("#c65a3c", 0, 1, 9, 3);
    p("#c65a3c", 1, 4, 7);
    p("#c65a3c", 2, 5, 5);
    p("#c65a3c", 3, 6, 3);
    p("#c65a3c", 4, 7);
    p("#f0b9a2", 2, 1, 1, 2);
  },
};

export const paintItem = (p: Fill, kind: DecorKind, w: number = KINDS[kind].w) =>
  ART[kind](p, w, KINDS[kind].h);

export const NAMEPLATE_FONT = "Pretendard, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif";
