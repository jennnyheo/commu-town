import * as Phaser from "phaser";
import { useEffect, useRef } from "react";
import type { MapControl } from "./mapControl";
import type { World } from "./network";
import { WorldScene } from "./WorldScene";

export function GameView({ room, control }: { room: World; control: MapControl }) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: host.current!,
      backgroundColor: "#5b3e2b",
      scale: { mode: Phaser.Scale.RESIZE, width: "100%", height: "100%" },
      audio: { noAudio: true },
      banner: false,
      scene: new WorldScene(room, control),
    });
    return () => game.destroy(true);
  }, [room, control]);

  // 맵을 누르면 채팅 입력에서 빠져나와 다시 움직일 수 있게 한다.
  const leaveInput = () => (document.activeElement as HTMLElement | null)?.blur();

  return <div className="game" ref={host} onPointerDownCapture={leaveInput} />;
}
