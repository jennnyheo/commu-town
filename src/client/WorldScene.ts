import * as Phaser from "phaser";
import type { ChatMessage } from "../shared/chat";
import { type Direction, type MoveMessage, SPEED, SYNC_INTERVAL } from "../shared/config";
import { moveWithCollision, WORLD_H, WORLD_W } from "../shared/map";
import { findPath, type Point } from "../shared/path";
import { Avatar } from "./Avatar";
import { DeskLayer } from "./DeskLayer";
import { drawMap } from "./drawMap";
import { Interpolator } from "./interpolation";
import { MoveKeys } from "./keyboard";
import type { MapControl } from "./mapControl";
import type { World } from "./network";

const START_ZOOM = 1.5;
const MAX_ZOOM = 4;
const ZOOM_STEP = 1.25;

interface Other {
  avatar: Avatar;
  path: Interpolator;
}

export class WorldScene extends Phaser.Scene {
  private keys!: MoveKeys;
  private self!: Avatar;
  private pos = { x: 0, y: 0 };
  private dir: Direction = "down";
  private others = new Map<string, Other>();
  private lastSent = { x: 0, y: 0, dir: "down" as Direction, at: 0 };

  /** 맵을 눌러서 걸어가는 길 */
  private path: Point[] = [];
  private marker!: Phaser.GameObjects.Graphics;
  private zoom = START_ZOOM;

  constructor(
    private room: World,
    private control: MapControl,
  ) {
    super("world");
  }

  create() {
    drawMap(this);
    const desks = new DeskLayer(this, this.room);
    this.marker = this.add
      .graphics()
      .lineStyle(3, 0xfff3d6, 0.95)
      .strokeEllipse(0, 0, 26, 13)
      .fillStyle(0xa8452c, 0.8)
      .fillEllipse(0, 0, 10, 5)
      .setDepth(-0.5)
      .setVisible(false);

    const me = this.room.state.players.get(this.room.sessionId)!;
    this.pos = { x: me.x, y: me.y };
    this.dir = me.dir as Direction;
    this.lastSent = { ...this.pos, dir: this.dir, at: 0 };
    this.self = new Avatar(this, me.name, me.color, true);
    this.self.update(me.x, me.y, this.dir, false, true, 0);

    const camera = this.cameras.main;
    this.fitCamera();
    camera.startFollow(this.self.target, false, 0.15, 0.15);
    camera.centerOn(me.x, me.y);
    this.scale.on("resize", this.fitCamera, this);

    this.input.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
      if (pointer.button !== 0) return;
      const at = camera.getWorldPoint(pointer.x, pointer.y);
      this.walkTo(at.x, at.y);
    });
    // 트랙패드는 조금씩 여러 번 오므로 굴린 양에 맞춰 확대한다.
    this.input.on("wheel", (_p: unknown, _o: unknown, _dx: number, dy: number) =>
      this.setZoom(this.zoom * Math.exp(-Math.max(-120, Math.min(120, dy)) * 0.002)),
    );
    this.control.zoom = (direction) => this.setZoom(this.zoom * ZOOM_STEP ** direction);
    this.control.walkTo = (x, y) => this.walkTo(x, y);

    this.keys = new MoveKeys();
    const offCorrect = this.room.onMessage("correct", (p: { x: number; y: number }) => {
      this.pos = { x: p.x, y: p.y };
      this.lastSent = { ...this.lastSent, ...this.pos };
      this.stop();
    });

    const offChat = this.room.onMessage("chat", (m: ChatMessage) => {
      const avatar = m.from === this.room.sessionId ? this.self : this.others.get(m.from)?.avatar;
      avatar?.say(m.text, m.scope === "area");
    });

    this.events.once("destroy", () => {
      this.keys.destroy();
      desks.destroy();
      offCorrect();
      offChat();
      this.scale.off("resize", this.fitCamera, this);
    });
  }

  update(time: number, delta: number) {
    const dt = Math.min(delta, 100) / 1000;
    this.updateSelf(time, dt);
    this.updateOthers(dt);
  }

  private updateSelf(time: number, dt: number) {
    const online = this.room.connection.isOpen;
    const v = online ? this.keys.vector() : { x: 0, y: 0 };
    let walking = v.x !== 0 || v.y !== 0;
    if (walking) {
      this.stop();
      this.dir = v.x ? (v.x > 0 ? "right" : "left") : v.y > 0 ? "down" : "up";
      this.pos = moveWithCollision(this.pos.x, this.pos.y, v.x * SPEED * dt, v.y * SPEED * dt);
    } else if (online && this.path.length > 0) {
      walking = this.followPath(SPEED * dt);
    }
    this.self.update(this.pos.x, this.pos.y, this.dir, walking, online, dt);
    this.self.show(this.room.state.players.get(this.room.sessionId)?.status ?? "");

    const last = this.lastSent;
    const changed = last.x !== this.pos.x || last.y !== this.pos.y || last.dir !== this.dir;
    if (online && changed && time - last.at >= SYNC_INTERVAL) {
      const message: MoveMessage = { ...this.pos, dir: this.dir };
      this.room.send("move", message);
      this.lastSent = { ...message, at: time };
    }
  }

  private updateOthers(dt: number) {
    const now = performance.now();
    const players = this.room.state.players;

    players.forEach((p, id) => {
      if (id === this.room.sessionId) return;
      let other = this.others.get(id);
      if (!other) {
        other = {
          avatar: new Avatar(this, p.name, p.color, false),
          path: new Interpolator(p.x, p.y),
        };
        this.others.set(id, other);
        other.avatar.update(p.x, p.y, p.dir as Direction, false, p.connected, 0);
      }
      other.path.push(now, p.x, p.y);
      const at = other.path.at(now);
      const { avatar } = other;
      const walking = Math.hypot(at.x - avatar.x, at.y - avatar.y) > 0.05;
      avatar.update(at.x, at.y, p.dir as Direction, walking, p.connected, dt);
      avatar.show(p.status);
    });

    for (const [id, other] of this.others) {
      if (players.has(id)) continue;
      other.avatar.destroy();
      this.others.delete(id);
    }
  }

  private walkTo(x: number, y: number) {
    this.path = findPath(this.pos, { x, y });
    const goal = this.path.at(-1);
    this.marker.setVisible(goal !== undefined);
    if (goal) this.marker.setPosition(goal.x, goal.y);
  }

  private stop() {
    this.path = [];
    this.marker.setVisible(false);
  }

  /** 길을 따라 distance만큼 간다. 움직였으면 true. */
  private followPath(distance: number): boolean {
    const from = this.pos;
    while (distance > 0.01 && this.path.length > 0) {
      const [goal] = this.path;
      const [dx, dy] = [goal.x - this.pos.x, goal.y - this.pos.y];
      const left = Math.hypot(dx, dy);
      if (left < 0.5) {
        this.path.shift();
        continue;
      }
      const step = Math.min(distance, left);
      const next = moveWithCollision(this.pos.x, this.pos.y, (dx / left) * step, (dy / left) * step);
      const moved = Math.hypot(next.x - this.pos.x, next.y - this.pos.y);
      this.pos = next;
      if (moved < step * 0.1) this.path = [];
      distance -= step;
    }
    if (this.path.length === 0) this.stop();
    const [dx, dy] = [this.pos.x - from.x, this.pos.y - from.y];
    if (Math.abs(dx) + Math.abs(dy) < 0.01) return false;
    if (Math.abs(dx) >= Math.abs(dy)) this.dir = dx > 0 ? "right" : "left";
    else this.dir = dy > 0 ? "down" : "up";
    return true;
  }

  private setZoom(zoom: number) {
    this.zoom = zoom;
    this.fitCamera();
  }

  /** 맵 전체가 보일 때까지 축소할 수 있고, 맵이 화면보다 작으면 가운데에 둔다. */
  private fitCamera() {
    const { width, height } = this.scale;
    const whole = Math.min(width / WORLD_W, height / WORLD_H, START_ZOOM);
    this.zoom = Math.min(MAX_ZOOM, Math.max(whole, this.zoom));
    const padX = Math.max(0, (width / this.zoom - WORLD_W) / 2);
    const padY = Math.max(0, (height / this.zoom - WORLD_H) / 2);
    this.cameras.main
      .setZoom(this.zoom)
      .setBounds(-padX, -padY, WORLD_W + padX * 2, WORLD_H + padY * 2);
  }
}
