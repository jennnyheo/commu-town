import type * as Phaser from "phaser";
import { WORLD_W } from "../shared/map";

const SHOW_MS = 5000;
const MAX_CHARS = 60;
const HEAD = 82;
const EDGE = 4;

/** 아바타 머리 위에 잠깐 뜨는 말풍선 */
export class Bubble {
  private root: Phaser.GameObjects.Container;
  private width: number;
  private height: number;
  private until: number;

  constructor(scene: Phaser.Scene, text: string, areaOnly: boolean, now: number) {
    const chars = [...text];
    const short = chars.length > MAX_CHARS ? `${chars.slice(0, MAX_CHARS).join("")}…` : text;
    const label = scene.add
      .text(0, 0, short, {
        fontFamily: "Pretendard, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif",
        fontSize: "13px",
        color: "#3a2a20",
        lineSpacing: 3,
        // 띄어쓰기 없는 긴 글도 줄이 바뀌도록 글자 단위 줄바꿈을 켠다.
        wordWrap: { width: 180, useAdvancedWrap: true },
      })
      .setResolution(2)
      .setOrigin(0.5);
    this.width = label.width + 20;
    this.height = label.height + 12;
    const box = scene.add
      .graphics()
      .fillStyle(areaOnly ? 0xf6dfa4 : 0xfffaf0)
      .lineStyle(1, 0x3a2a20, 0.35)
      .fillRoundedRect(-this.width / 2, -this.height / 2, this.width, this.height, 10)
      .strokeRoundedRect(-this.width / 2, -this.height / 2, this.width, this.height, 10);
    this.root = scene.add.container(0, 0, [box, label]).setDepth(10_000);
    this.until = now + SHOW_MS;
  }

  /** 아바타를 따라간다. 시간이 다 되면 false를 돌려준다. */
  update(x: number, y: number, now: number): boolean {
    if (now >= this.until) return false;
    const half = this.width / 2 + EDGE;
    const above = y - HEAD - this.height / 2;
    // 맵 위쪽 끝에서는 잘리지 않게 발밑에 띄운다.
    const fits = above - this.height / 2 >= EDGE;
    this.root.setPosition(
      Math.min(WORLD_W - half, Math.max(half, x)),
      fits ? above : y + 14 + this.height / 2,
    );
    return true;
  }

  destroy() {
    this.root.destroy();
  }
}
