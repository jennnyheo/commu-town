import { useEffect, useRef } from "react";
import { ART_H, ART_W, paintAvatar } from "./avatarArt";
import { filler } from "./pixel";

interface Props {
  color: number;
  /** 얼굴만 보일지, 온몸이 보일지 */
  full?: boolean;
}

/** 화면 곳곳에서 쓰는 아바타 그림. 이름이 늘 옆에 있으므로 화면 낭독기에는 숨긴다. */
export function Face({ color, full = false }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    ctx.clearRect(0, 0, ART_W, ART_H);
    paintAvatar(filler(ctx), color, "down", 0);
  }, [color, full]);
  return (
    <canvas
      ref={ref}
      className={full ? "figure" : "face"}
      width={ART_W}
      height={full ? ART_H : ART_W - 3}
      aria-hidden="true"
    />
  );
}
