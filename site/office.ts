import { ART_H, ART_W, FRAMES, paintAvatar } from "../src/client/avatarArt";
import { DeskLayer } from "../src/client/DeskLayer";
import { drawMap } from "../src/client/drawMap";
import type { World } from "../src/client/network";
import { DOT, filler } from "../src/client/pixel";
import { type Direction, SPEED } from "../src/shared/config";
import { type Decor, defaultDecor } from "../src/shared/decor";
import { areaAt, areaName, moveWithCollision, OFFICES, TILE } from "../src/shared/map";
import { findPath, type Point } from "../src/shared/path";
import { canTalk } from "../src/shared/talk";
import { drawSprite, Stage } from "./stage";

interface Person extends Point {
  name: string;
  color: number;
  dir: Direction;
  path: Point[];
  walked: number;
  walking: boolean;
  line?: string;
  linked?: boolean;
  /** "만나기" 버튼으로 걸어갈 곳 */
  visit?: Point;
  bubble?: HTMLElement;
}
const tile = (x: number, y: number): Point => ({ x: x * TILE, y: y * TILE });
const person = (name: string, color: number, at: Point, more: Partial<Person> = {}): Person => ({
  name, color, ...at, dir: "down", path: [], walked: 0, walking: false, ...more,
});

const DESKS: Record<string, { name: string; decor: Decor }> = {
  "desk-5": {
    name: "제니",
    decor: {
      floor: "moss",
      items: [
        ...defaultDecor("제니").items,
        { kind: "garland", x: 40, y: 0 },
        { kind: "rug", x: 40, y: 74 },
        { kind: "tree", x: 70, y: 70 },
        { kind: "cat", x: 12, y: 68 },
        { kind: "mug", x: 54, y: 30 },
      ],
    },
  },
  "desk-4": {
    name: "헤일리",
    decor: {
      floor: "clay",
      items: [...defaultDecor("헤일리").items, { kind: "books", x: 54, y: 30 }, { kind: "poster", x: 40, y: 0 }, { kind: "cactus", x: 70, y: 66 }],
    },
  },
  "desk-10": {
    name: "지우",
    decor: {
      floor: "blue",
      items: [...defaultDecor("지우").items, { kind: "lamp", x: 56, y: 28 }, { kind: "clock", x: 62, y: 0 }, { kind: "cushion", x: 14, y: 66 }],
    },
  },
};

export function startOffice(tour: HTMLElement) {
  const canvas = tour.querySelector<HTMLCanvasElement>("#map")!;
  const ctx = canvas.getContext("2d")!;
  const place = tour.querySelector<HTMLElement>("#place")!;
  const spoken = tour.querySelector<HTMLElement>("#spoken")!;
  const bubbles = tour.querySelector<HTMLElement>("#bubbles")!;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const stage = new Stage();
  drawMap(stage.scene);
  new DeskLayer(stage.scene, {
    state: {
      desks: new Map(OFFICES.map((o) => [o.id, DESKS[o.id] && { ...DESKS[o.id], decor: JSON.stringify(DESKS[o.id].decor) }])),
    },
    onStateChange: () => {},
  } as unknown as World);
  const sprites = stage.sprites.sort((a, b) => a.depth - b.depth);
  const ground = sprites.filter((s) => s.depth < 0);
  const things = sprites.filter((s) => s.depth >= 0);

  const me = person("나", 0, tile(17, 13.5));
  const others = [
    person("헤일리", 2, tile(29.5, 23.2), {
      visit: tile(31.5, 23.4),
      line: "어서 와요! 가까이 와서 대화가 시작됐어요. 멀어지면 저절로 끝나요.",
    }),
    person("하준", 6, tile(33, 9.2), {
      visit: tile(29, 6.5),
      line: "회의실에서의 대화는 회의실에서만 들려요! 밖에서는 안 들린답니다~",
    }),
    person("제니", 5, tile(31.6, 29.9), {
      visit: tile(29.9, 30.4),
      line: "제 자리예요. 이끼 카펫이랑 고양이는 직접 골라 놓았어요.",
    }),
    person("지우", 1, tile(9, 7.5), { line: "안녕하세요! 저는 커피 마시러 돌아다니는 중이에요." }),
  ];
  const wanderer = others[3];
  const stops = [tile(22, 7.5), tile(5, 7.5)];
  let nextStop = 0;
  let rest = 1.5;

  const art = new Map<string, HTMLCanvasElement>();
  const pose = (color: number, dir: Direction, frame: number) => {
    const key = `${color}${dir}${frame}`;
    let image = art.get(key);
    if (!image) {
      image = document.createElement("canvas");
      image.width = ART_W;
      image.height = ART_H;
      paintAvatar(filler(image.getContext("2d")!), color, dir, frame);
      art.set(key, image);
    }
    return image;
  };

  const face = (p: Person, dx: number, dy: number) => {
    if (Math.abs(dx) > Math.abs(dy)) p.dir = dx > 0 ? "right" : "left";
    else if (dy) p.dir = dy > 0 ? "down" : "up";
  };
  function follow(p: Person, distance: number) {
    p.walking = p.path.length > 0;
    while (p.path.length && distance > 0) {
      const [dx, dy] = [p.path[0].x - p.x, p.path[0].y - p.y];
      const left = Math.hypot(dx, dy);
      if (left > 1) face(p, dx, dy);
      const step = Math.min(1, distance / (left || 1));
      p.x += dx * step;
      p.y += dy * step;
      distance -= left;
      if (step === 1) p.path.shift();
    }
  }

  let [width, height, zoom] = [0, 0, 1];
  let eye: Point = { ...me };
  function measure() {
    const box = canvas.getBoundingClientRect();
    [width, height] = [box.width, box.height];
    const ratio = Math.min(devicePixelRatio, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    zoom = Math.min(1.7, Math.max(1, width / 900));
  }
  const toScreen = (p: Point) => ({ x: (p.x - eye.x) * zoom + width / 2, y: (p.y - eye.y) * zoom + height / 2 });

  function drawPerson(p: Person) {
    ctx.fillStyle = "rgba(58, 42, 32, 0.28)";
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 13, 5.5, 0, 0, 7);
    ctx.fill();
    if (p === me) {
      ctx.strokeStyle = "#fff3d6";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 17, 8, 0, 0, 7);
      ctx.stroke();
    }
    const frame = p.walking ? 1 + (Math.floor(p.walked * 7) % (FRAMES - 1)) : 0;
    ctx.drawImage(pose(p.color, p.dir, frame), p.x - (ART_W * DOT) / 2, p.y - (ART_H - 1) * DOT, ART_W * DOT, ART_H * DOT);
    ctx.font = '600 13px "Pretendard Variable", Pretendard, "Apple SD Gothic Neo", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const w = ctx.measureText(p.name).width + 26;
    ctx.fillStyle = p === me ? "#a8452c" : "#3a2a20";
    ctx.beginPath();
    ctx.roundRect(p.x - w / 2, p.y - 76, w, 20, 6);
    ctx.fill();
    ctx.fillStyle = "#9ccb6f";
    ctx.beginPath();
    ctx.arc(p.x - w / 2 + 10, p.y - 66, 3.5, 0, 7);
    ctx.fill();
    ctx.fillStyle = "#fff8ea";
    ctx.fillText(p.name, p.x + 5, p.y - 65.5);
  }

  function meet(p: Person) {
    const standing = (q: Person) => ({ x: q.x, y: q.y, area: areaAt(q.x, q.y) ?? "" });
    const linked = canTalk(standing(me), standing(p), !!p.linked);
    if (linked !== !!p.linked) {
      p.linked = linked;
      p.bubble?.remove();
      p.bubble = undefined;
      if (linked) {
        p.bubble = document.createElement("p");
        p.bubble.textContent = p.line!;
        bubbles.append(p.bubble);
        spoken.textContent = `${p.name}: ${p.line}`;
      }
    }
    if (linked) face(p, me.x - p.x, me.y - p.y);
    if (p.bubble) {
      const at = toScreen({ x: p.x, y: p.y - 82 });
      const half = p.bubble.offsetWidth / 2 + 8;
      const x = Math.min(width - half, Math.max(half, at.x));
      p.bubble.style.transform = `translate(${Math.round(x)}px, ${Math.round(at.y)}px) translate(-50%, -100%)`;
      p.bubble.style.setProperty("--tail", `${Math.round(at.x - x)}px`);
    }
  }

  const keys = new Set<string>();
  const AXES: Record<string, [number, number]> = {
    ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
    ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1],
  };

  let last = 0;
  let running = 0;
  function tick(now: number) {
    running = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    let [kx, ky] = [0, 0];
    for (const code of keys) {
      kx += AXES[code][0];
      ky += AXES[code][1];
    }
    if (kx || ky) {
      me.path = [];
      const reach = (SPEED * dt) / Math.hypot(kx, ky);
      Object.assign(me, moveWithCollision(me.x, me.y, kx * reach, ky * reach));
      face(me, kx, ky);
      me.walking = true;
    } else follow(me, SPEED * 1.25 * dt);

    if (wanderer.linked) wanderer.walking = false;
    else {
      if (!wanderer.path.length && !calm && (rest -= dt) < 0) {
        wanderer.path = findPath(wanderer, stops[nextStop++ % stops.length]);
        rest = 2.5;
      }
      follow(wanderer, SPEED * 0.45 * dt);
    }
    for (const p of [me, ...others]) p.walked = p.walking ? p.walked + dt : 0;

    const ease = calm ? 1 : 1 - Math.exp(-7 * dt);
    eye.x += (me.x - eye.x) * ease;
    eye.y += (me.y - 24 - eye.y) * ease;

    const ratio = canvas.width / width;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "#4a3326";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;
    const origin = toScreen({ x: 0, y: 0 });
    ctx.setTransform(zoom * ratio, 0, 0, zoom * ratio, Math.round(origin.x * ratio), Math.round(origin.y * ratio));
    for (const s of ground) drawSprite(ctx, s);
    const goal = me.path.at(-1);
    if (goal) {
      ctx.strokeStyle = "#fff3d6";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(goal.x, goal.y, 11, 5.5, 0, 0, 7);
      ctx.stroke();
    }
    const people = [me, ...others].sort((a, b) => a.y - b.y);
    let i = 0;
    for (const s of things) {
      while (i < people.length && people[i].y < s.depth) drawPerson(people[i++]);
      drawSprite(ctx, s);
    }
    while (i < people.length) drawPerson(people[i++]);

    others.forEach(meet);
    const here = areaAt(me.x, me.y);
    const owner = here && DESKS[here]?.name;
    if (here) place.textContent = owner ? `${owner}의 자리` : areaName(here);
  }

  canvas.addEventListener("click", (e) => {
    const box = canvas.getBoundingClientRect();
    me.path = findPath(me, {
      x: (e.clientX - box.left - width / 2) / zoom + eye.x,
      y: (e.clientY - box.top - height / 2) / zoom + eye.y,
    });
  });
  // 한글 입력 상태에서도 되도록 key가 아니라 code를 쓴다.
  canvas.addEventListener("keydown", (e) => {
    if (!(e.code in AXES) || e.metaKey || e.ctrlKey || e.altKey) return;
    e.preventDefault();
    keys.add(e.code);
  });
  addEventListener("keyup", (e) => keys.delete(e.code));
  canvas.addEventListener("blur", () => keys.clear());
  for (const button of tour.querySelectorAll<HTMLButtonElement>("[data-visit]"))
    button.addEventListener("click", () => {
      const host = others.find((p) => p.name === button.dataset.visit)!;
      me.path = findPath(me, host.visit!);
    });

  new ResizeObserver(measure).observe(tour);
  measure();
  // 맵이 보이지 않을 때는 그리지 않는다.
  new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(running);
    if (!entry.isIntersecting) return;
    last = performance.now();
    running = requestAnimationFrame(tick);
  }).observe(canvas);
}
