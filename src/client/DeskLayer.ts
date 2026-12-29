import type * as Phaser from "phaser";
import { type Decor, decorDepth, itemWidth, KINDS } from "../shared/decor";
import { type Area, OFFICES, TILE } from "../shared/map";
import { NAMEPLATE_FONT, paintItem, paintOfficeFloor } from "./decorArt";
import { pixelTexture } from "./drawMap";
import type { World } from "./network";
import { DOT } from "./pixel";

const FLOOR_DEPTH = -1.9;

/** 개인 사무실의 바닥, 장식, 주인 이름. 바뀐 방만 다시 그린다. */
export class DeskLayer {
  private rooms = new Map<string, { key: string; objects: Phaser.GameObjects.GameObject[] }>();

  constructor(
    private scene: Phaser.Scene,
    private world: World,
  ) {
    this.refresh();
    world.onStateChange(this.refresh);
  }

  private refresh = () => {
    for (const office of OFFICES) {
      const desk = this.world.state.desks.get(office.id);
      const key = desk ? `${desk.name}\n${desk.decor}` : "";
      const drawn = this.rooms.get(office.id);
      if (drawn?.key === key) continue;
      drawn?.objects.forEach((o) => o.destroy());
      this.rooms.set(office.id, {
        key,
        objects: desk
          ? this.draw(office, desk.name, JSON.parse(desk.decor))
          : [this.label(office, "빈자리")],
      });
    }
  };

  private draw(office: Area, owner: string, { floor, items }: Decor) {
    const { scene } = this;
    const [left, top] = [office.x * TILE, office.y * TILE];
    const ground = pixelTexture(scene, `floor-${floor}`, 80, 80, (p) => paintOfficeFloor(p, floor));
    const objects: Phaser.GameObjects.GameObject[] = [
      scene.add.image(left, top, ground).setOrigin(0).setScale(DOT).setDepth(FLOOR_DEPTH),
      this.label(office, `${owner}의 자리`),
    ];
    for (const item of items) {
      const w = itemWidth(item);
      const { h } = KINDS[item.kind];
      const [x, y] = [left + item.x * DOT, top + item.y * DOT];
      const relative = decorDepth(item);
      // 깔개는 바닥 바로 위, 벽 장식은 그 위, 나머지는 아바타와 앞뒤를 가린다.
      const depth =
        relative < 0 ? FLOOR_DEPTH + 0.3 + relative / 10 : top + relative * DOT;
      const key = pixelTexture(scene, `decor-${item.kind}-${w}`, w, h, (p) =>
        paintItem(p, item.kind, w),
      );
      objects.push(scene.add.image(x, y, key).setOrigin(0.5, 1).setScale(DOT).setDepth(depth));
      if (item.text)
        objects.push(
          scene.add
            .text(x, y - h - 1, item.text, {
              fontFamily: NAMEPLATE_FONT,
              fontSize: "11px",
              fontStyle: "bold",
              color: "#3a2a20",
            })
            .setResolution(4)
            .setOrigin(0.5)
            .setDepth(depth),
        );
    }
    return objects;
  }

  private label(office: Area, text: string) {
    return this.scene.add
      .text((office.x + office.w / 2) * TILE, (office.y + office.h - 0.4) * TILE, text, {
        fontFamily: NAMEPLATE_FONT,
        fontSize: "12px",
        fontStyle: "bold",
        color: "#3a2a20",
      })
      .setResolution(3)
      .setOrigin(0.5)
      .setAlpha(0.65)
      .setDepth(-1);
  }

  destroy() {
    this.world.onStateChange.remove(this.refresh);
  }
}
