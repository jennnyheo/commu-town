import * as Phaser from "phaser";
import {
  AREAS, COLS, FURNITURE, type Furniture, OFFICES, ROWS, RUGS, TILE, WALLS, WINDOWS, WORLD_H, WORLD_W,
} from "../shared/map";
import { MOSS, paintCarpet, paintClay, paintPlanks, paintWallFace, paintWorkbench } from "./decorArt";
import { DOT, type Fill, filler, grain } from "./pixel";

/** 타일 하나의 도트 수 */
const T = TILE / DOT;
/** 가구 그림이 칸 위로 솟을 수 있는 높이 (도트) */
const RISE = 14;

/** 도트 그림을 텍스처로 만든다. 확대해도 흐려지지 않는다. */
export function pixelTexture(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  paint: (p: Fill) => void,
) {
  if (scene.textures.exists(key)) return key;
  const texture = scene.textures.createCanvas(key, w, h)!;
  paint(filler(texture.getContext()));
  texture.refresh();
  texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
  return key;
}

export function drawMap(scene: Phaser.Scene) {
  pixelTexture(scene, "room", WORLD_W / DOT, WORLD_H / DOT, (p) => {
    paintFloor(p);
    for (const rug of RUGS) paintRug(p, rug.x * T, rug.y * T, rug.w * T, rug.h * T);
    paintWalls(p);
    for (const x of WINDOWS) paintWindow(p, x * T);
  });
  scene.add.image(0, 0, "room").setOrigin(0).setScale(DOT).setDepth(-2);

  for (const area of AREAS) {
    // 개인 사무실의 이름은 주인에 따라 바뀌므로 DeskLayer가 쓴다. 복도 이름은 한 번만 쓴다.
    if ((area.id === "hall" && area.w === 2) || OFFICES.includes(area)) continue;
    scene.add
      .text((area.x + area.w / 2) * TILE, (area.y + area.h - 1) * TILE, area.name, {
        fontFamily: "Pretendard, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif",
        fontSize: "20px",
        fontStyle: "bold",
        color: "#3a2a20",
      })
      .setResolution(3)
      .setOrigin(0.5)
      .setAlpha(0.4)
      .setDepth(-1);
  }

  for (const f of FURNITURE) {
    const [w, h] = [f.w * T, f.h * T];
    const key = pixelTexture(scene, `${f.kind}-${f.w}x${f.h}`, w, h + RISE, (p) =>
      paintFurniture((color, x, y, pw, ph) => p(color, x, y + RISE, pw, ph), f.kind, w, h),
    );
    // 아래쪽 가장자리를 깊이로 써서, 아바타가 가구 뒤에 서면 가려지게 한다.
    scene.add
      .image(f.x * TILE, f.y * TILE - RISE * DOT, key)
      .setOrigin(0)
      .setScale(DOT)
      .setDepth((f.y + f.h) * TILE - 8);
  }
}

function paintFloor(p: Fill) {
  p("#d9b488", 0, 0, COLS * T, ROWS * T);
  for (const area of AREAS)
    for (let y = area.y; y < area.y + area.h; y++)
      for (let x = area.x; x < area.x + area.w; x++) {
        if (area.id === "meeting") paintCarpet(p, x, y, MOSS);
        else if (area.id === "lounge" || area.id === "hall") paintClay(p, x, y);
        else paintPlanks(p, x, y);
      }
}

function paintRug(p: Fill, x: number, y: number, w: number, h: number) {
  p("#8f3f2a", x, y, w, h);
  p("#f0dcb8", x + 2, y + 2, w - 4, h - 4);
  p("#b9563a", x + 3, y + 3, w - 6, h - 6);
  for (let i = 8; i < w - 8; i += 8) {
    for (const ry of [y + 6, y + h - 8]) p("#e2b04a", x + i, ry, 3, 2);
  }
  // 가운데에 마름모를 한 줄로 짜 넣는다.
  for (let cx = 20; cx <= w - 20; cx += 24)
    for (let d = -9; d <= 9; d++) {
      const half = 9 - Math.abs(d);
      p("#a34930", x + cx - half, y + h / 2 + d, half * 2 + 1);
      if (half > 4) p("#e2b04a", x + cx - half + 4, y + h / 2 + d, half * 2 - 7);
      if (half > 6) p("#64854f", x + cx - half + 6, y + h / 2 + d, half * 2 - 11);
    }
  for (let i = 0; i < h; i += 3) {
    p("#f0dcb8", x - 2, y + i, 2);
    p("#f0dcb8", x + w, y + i, 2);
  }
}

const WALL = new Set(
  WALLS.flatMap((r) =>
    Array.from({ length: r.w * r.h }, (_, i) => `${r.x + (i % r.w)},${r.y + Math.floor(i / r.w)}`),
  ),
);

function paintWalls(p: Fill) {
  for (const key of WALL) {
    const [tx, ty] = key.split(",").map(Number);
    const [x, y] = [tx * T, ty * T];
    p("#5b3e2b", x, y, T, T);
    if (!WALL.has(`${tx},${ty - 1}`)) p("#7a5539", x, y, T, 2);
    if (ty === ROWS - 1 || WALL.has(`${tx},${ty + 1}`)) continue;
    // 아래가 트인 벽은 회벽과 나무 걸레받이가 보인다.
    paintWallFace(p, x, y, T);
    // 바닥에 드리운 그림자
    p("rgba(58, 42, 32, 0.16)", x, y + T, T, 3);
  }
}

function paintWindow(p: Fill, x: number) {
  p("#8b5e3c", x, 1, 32, 12);
  p("#a9cfd0", x + 2, 3, 28, 8);
  p("#c9e3dc", x + 4, 3, 6, 8);
  p("#7f9a63", x + 2, 9, 28, 2);
  p("#8b5e3c", x + 15, 3, 2, 8);
  // 창으로 든 햇빛
  for (let i = 0; i < 24; i++) p("rgba(255, 240, 200, 0.22)", x + 2 + (i >> 1), 19 + i, 28);
}

const BOOKS = ["#b9563a", "#e2b04a", "#64854f", "#4f8391", "#f0dcb8", "#7f6391"];

function paintFurniture(p: Fill, kind: Furniture["kind"], w: number, h: number) {
  const shadow = () => p("rgba(58, 42, 32, 0.2)", 1, h - 1, w - 1, 1);
  switch (kind) {
    case "workbench":
      paintWorkbench(p, w, h);
      break;
    case "desk": {
      shadow();
      // 다리, 앞판, 상판
      p("#7a5033", 2, h - 12, w - 4, 10);
      p("#69432a", 2, h - 4, w - 4, 2);
      p("#5b3e2b", w / 2 - 1, h - 12, 2, 10);
      p("#c48f5c", 0, 0, w, h - 12);
      p("#d8a873", 0, 0, w, 2);
      p("#a87443", 0, h - 13, w, 2);
      for (let i = 0; i < 4; i++) p("#b98250", 4 + i * 15, 5 + (i % 2) * 6, 9);
      for (const mx of [Math.round(w * 0.25), Math.round(w * 0.75)]) {
        p("#3a2a20", mx - 9, -9, 18, 12);
        p("#8fb9b4", mx - 8, -8, 16, 9);
        p("#b9d8cf", mx - 7, -7, 6, 2);
        p("#5f7f7e", mx - 7, -3, 9);
        p("#5f7f7e", mx - 7, -1, 6);
        p("#3a2a20", mx - 2, 3, 4, 2);
        p("#f1e4cd", mx - 7, 9, 14, 4);
        p("#d6c4a4", mx - 6, 11, 12);
      }
      // 머그잔과 연필꽂이
      p("#c65a3c", w / 2 - 4, 6, 4, 4);
      p("#5b3e2b", w / 2 - 3, 6, 2);
      p("#64854f", w / 2 + 3, 5, 3, 5);
      p("#e2b04a", w / 2 + 3, 2, 1, 3);
      p("#b9563a", w / 2 + 5, 3, 1, 2);
      break;
    }
    case "table":
      shadow();
      p("#69432a", 3, h - 6, w - 6, 5);
      p("#8b5e3c", 1, h - 9, w - 2, 5);
      p("#c48f5c", 0, 1, w, h - 9);
      p("#d8a873", 1, 0, w - 2, 2);
      for (let y = 6; y < h - 10; y += 8) p("#b07b49", 1, y, w - 2);
      if (w > 60) {
        for (let x = 10; x < w - 12; x += 22) {
          p("#fbf5ea", x, 4, 9, 7);
          p("#b8a88c", x + 1, 6, 6);
          p("#b8a88c", x + 1, 8, 4);
          p("#fbf5ea", x + 5, h - 18, 9, 7);
          p("#b8a88c", x + 6, h - 16, 6);
        }
      } else {
        p("#64854f", w / 2 - 3, 0, 6, 4);
        p("#f1e4cd", w / 2 - 2, 3, 4, 3);
      }
      break;
    case "sofa": {
      shadow();
      p("#4d6340", 0, -5, w, h + 4);
      p("#64854f", 1, -5, w - 2, 8);
      p("#769a5e", 1, -5, w - 2, 1);
      const cushion = Math.floor((w - 10) / 3);
      for (let i = 0; i < 3; i++) {
        p("#7ea066", 5 + i * cushion, 3, cushion - 1, 9);
        p("#8fb076", 5 + i * cushion, 3, cushion - 1, 2);
      }
      p("#587546", 0, -1, 4, h);
      p("#587546", w - 4, -1, 4, h);
      p("#e2b04a", 8, -1, 8, 7);
      p("#c65a3c", w - 17, -1, 8, 7);
      break;
    }
    case "plant":
      shadow();
      p("#a84f33", 4, 6, 8, 8);
      p("#c65a3c", 3, 5, 10, 3);
      p("#4d6b3c", 1, -4, 6, 7);
      p("#4d6b3c", 9, -4, 6, 7);
      p("#64854f", 4, -11, 8, 15);
      p("#7ea066", 5, -10, 3, 6);
      p("#7ea066", 2, -3, 3, 3);
      p("#7ea066", 11, -3, 2, 3);
      break;
    case "shelf":
      shadow();
      p("#5b3e2b", 0, -13, w, h + 12);
      p("#8b5e3c", 0, -13, w, 2);
      for (const y of [-10, 2]) {
        p("#3f2b1f", 2, y, w - 4, 9);
        for (let x = 3; x < w - 5; x += 3) {
          const pick = grain(x, y + w);
          if (pick < 0.15) continue;
          const tall = 5 + Math.floor(grain(y, x) * 4);
          p(BOOKS[Math.floor(pick * BOOKS.length)], x, y + 9 - tall, 2, tall);
        }
      }
      break;
    case "counter":
      shadow();
      p("#7a5033", 0, 5, w, h - 6);
      for (let x = 6; x < w; x += 8) p("#69432a", x, 6, 1, h - 8);
      p("#f1e4cd", 0, -1, w, 7);
      p("#d6c4a4", 0, 5, w, 1);
      // 커피 머신, 머그잔, 빵 접시
      p("#46525c", 8, -11, 14, 13);
      p("#6b7a85", 9, -10, 12, 3);
      p("#c65a3c", 18, -6, 2, 2);
      p("#f1e4cd", 13, -2, 4, 3);
      for (const [x, color] of [[30, "#c65a3c"], [36, "#e2b04a"], [42, "#4f8391"]] as const) {
        p(color, x, -3, 4, 5);
        p("#3a2a20", x, -3, 4, 1);
      }
      p("#fbf5ea", 62, 0, 18, 3);
      p("#c48f5c", 64, -3, 6, 4);
      p("#a87443", 71, -3, 6, 4);
      break;
    case "board":
      p("#8b5e3c", 0, -12, w, 19);
      p("#3f5146", 2, -10, w - 4, 15);
      p("#e9e2cf", 8, -7, 28);
      p("#e9e2cf", 8, -3, 18);
      p("#e2b04a", 8, 1, 23);
      p("#e59a82", 58, -7, 12, 9);
      p("#3f5146", 60, -5, 8, 5);
      p("#e9e2cf", 72, -3, 14);
      p("#c9b795", 0, 7, w, 2);
      break;
  }
}
