import { useEffect, useRef } from "react";
import { type Fill, filler } from "./pixel";

interface Props {
  w: number;
  h: number;
  /** 도트 하나의 화면 크기 (px) */
  scale: number;
  /** 그림이 달라질 때 바꾸는 값 */
  id: string;
  paint: (p: Fill) => void;
}

export function PixelArt({ w, h, scale, id, paint }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    ctx.clearRect(0, 0, w, h);
    paint(filler(ctx));
  }, [id, w, h]);
  return (
    <canvas
      ref={ref}
      className="pixel-art"
      width={w}
      height={h}
      style={{ width: w * scale, height: h * scale }}
      aria-hidden="true"
    />
  );
}
