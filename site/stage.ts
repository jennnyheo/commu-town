import type * as Phaser from "phaser";

/** 앱의 drawMap과 DeskLayer가 쓰는 만큼만 흉내 낸 Phaser 장면. 그릴 것을 모아 두고 캔버스에 직접 그린다. */
interface Sprite {
  x: number;
  y: number;
  depth: number;
  alpha: number;
  origin: [number, number];
  scale: number;
  image?: HTMLCanvasElement;
  text?: string;
  font?: string;
  color?: string;
}

export class Stage {
  private images = new Map<string, HTMLCanvasElement>();
  readonly sprites: Sprite[] = [];

  /** 앱 코드에 넘기는 장면 */
  readonly scene = {
    textures: {
      exists: (key: string) => this.images.has(key),
      createCanvas: (key: string, w: number, h: number) => {
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        this.images.set(key, canvas);
        return { getContext: () => canvas.getContext("2d")!, refresh() {}, setFilter() {} };
      },
    },
    add: {
      image: (x: number, y: number, key: string) => this.add({ x, y, image: this.images.get(key)! }),
      text: (x: number, y: number, text: string, style: { fontSize: string; fontFamily: string; color: string }) =>
        this.add({
          x,
          y,
          text,
          font: `700 ${style.fontSize} "Pretendard Variable", ${style.fontFamily}`,
          color: style.color,
        }),
    },
  } as unknown as Phaser.Scene;

  private add(init: Partial<Sprite> & { x: number; y: number }) {
    const s: Sprite = { depth: 0, alpha: 1, origin: [0.5, 0.5], scale: 1, ...init };
    this.sprites.push(s);
    const chain = {
      setOrigin: (x: number, y = x) => ((s.origin = [x, y]), chain),
      setScale: (v: number) => ((s.scale = v), chain),
      setDepth: (v: number) => ((s.depth = v), chain),
      setAlpha: (v: number) => ((s.alpha = v), chain),
      setResolution: () => chain,
      destroy: () => {},
    };
    return chain;
  }
}

export function drawSprite(ctx: CanvasRenderingContext2D, s: Sprite) {
  ctx.globalAlpha = s.alpha;
  if (s.image) {
    const [w, h] = [s.image.width * s.scale, s.image.height * s.scale];
    ctx.drawImage(s.image, s.x - w * s.origin[0], s.y - h * s.origin[1], w, h);
  } else {
    ctx.font = s.font!;
    ctx.fillStyle = s.color!;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(s.text!, s.x, s.y);
  }
  ctx.globalAlpha = 1;
}
