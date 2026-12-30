import type * as Phaser from "phaser";
import type { Direction } from "../shared/config";
import { isStatus, ONLINE_COLOR, STATUS_COLORS, STATUS_NAMES } from "../shared/status";
import { ART_H, ART_W, FRAMES, paintAvatar } from "./avatarArt";
import { Bubble } from "./Bubble";
import { pixelTexture } from "./drawMap";
import { DOT } from "./pixel";

const STEPS_PER_SECOND = 7;

function poseTexture(scene: Phaser.Scene, color: number, dir: Direction, frame: number) {
  return pixelTexture(scene, `avatar-${color}-${dir}-${frame}`, ART_W, ART_H, (p) =>
    paintAvatar(p, color, dir, frame),
  );
}

/** (x, y)가 발 위치인 아바타. 위쪽에 이름표가 붙는다. */
export class Avatar {
  private root: Phaser.GameObjects.Container;
  private body: Phaser.GameObjects.Image;
  private label: Phaser.GameObjects.Text;
  private plate: Phaser.GameObjects.Graphics;
  private status: string | null = null;
  private walkTime = 0;
  private bubble: Bubble | null = null;

  constructor(
    private scene: Phaser.Scene,
    private name: string,
    private color: number,
    private isSelf: boolean,
  ) {
    const shadow = scene.add.graphics();
    if (isSelf) shadow.lineStyle(2, 0xfff3d6, 0.95).strokeEllipse(0, 0, 34, 16);
    shadow.fillStyle(0x3a2a20, 0.28).fillEllipse(0, 0, 26, 11);
    this.body = scene.add
      .image(0, 2 * DOT, poseTexture(scene, color, "down", 0))
      .setOrigin(0.5, 1)
      .setScale(DOT);

    this.plate = scene.add.graphics();
    this.label = scene.add
      .text(5, -66, name, {
        fontFamily: "Pretendard, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif",
        fontSize: "13px",
        color: "#fff8ea",
      })
      .setResolution(3)
      .setOrigin(0.5);

    this.root = scene.add.container(0, 0, [shadow, this.body, this.plate, this.label]);
    this.show("");
  }

  get x() {
    return this.root.x;
  }
  get y() {
    return this.root.y;
  }
  get target() {
    return this.root;
  }

  /** 이름표에 상태를 붙인다. 바뀌었을 때만 다시 그린다. */
  show(status: string) {
    if (status === this.status) return;
    this.status = status;
    const known = isStatus(status);
    this.label.setText(known ? `${this.name} · ${STATUS_NAMES[status]}` : this.name);
    const width = this.label.width + 26;
    this.plate
      .clear()
      .fillStyle(this.isSelf ? 0xa8452c : 0x3a2a20, 0.9)
      .fillRoundedRect(-width / 2, -76, width, 20, 6)
      .fillStyle(known ? STATUS_COLORS[status] : ONLINE_COLOR)
      .fillCircle(-width / 2 + 10, -66, 3.5);
  }

  update(x: number, y: number, dir: Direction, walking: boolean, connected: boolean, dt: number) {
    this.walkTime = walking ? this.walkTime + dt : 0;
    this.root.setPosition(x, y).setDepth(y).setAlpha(connected ? 1 : 0.4);
    const frame = walking ? 1 + (Math.floor(this.walkTime * STEPS_PER_SECOND) % (FRAMES - 1)) : 0;
    this.body.setTexture(poseTexture(this.scene, this.color, dir, frame));
    if (this.bubble && !this.bubble.update(x, y, performance.now())) this.hush();
  }

  say(text: string, areaOnly: boolean) {
    this.hush();
    const now = performance.now();
    this.bubble = new Bubble(this.scene, text, areaOnly, now);
    this.bubble.update(this.x, this.y, now);
  }

  private hush() {
    this.bubble?.destroy();
    this.bubble = null;
  }

  destroy() {
    this.hush();
    this.root.destroy();
  }
}
