// 도트 그림 도구. 그림 1칸이 맵에서는 2px이다.
export const DOT = 2;

export type Fill = (color: string, x: number, y: number, w?: number, h?: number) => void;

export const filler =
  (ctx: CanvasRenderingContext2D): Fill =>
  (color, x, y, w = 1, h = 1) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };

/** 위치마다 늘 같은 값이 나오는 0~1 난수. 새로고침해도 나뭇결이 바뀌지 않는다. */
export function grain(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
