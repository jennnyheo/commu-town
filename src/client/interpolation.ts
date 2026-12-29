import { SYNC_INTERVAL } from "../shared/config";

interface Sample {
  t: number;
  x: number;
  y: number;
}

/** 다른 사용자를 이만큼 늦게 그려서, 위치 갱신 사이를 매끄럽게 잇는다. */
export const RENDER_DELAY = SYNC_INTERVAL * 2.5;

export class Interpolator {
  private samples: Sample[];

  constructor(x: number, y: number) {
    this.samples = [{ t: 0, x, y }];
  }

  push(t: number, x: number, y: number) {
    const last = this.samples[this.samples.length - 1];
    if (last.x === x && last.y === y) return;
    // 멈춰 있다가 움직이기 시작하면, 직전까지 제자리에 있었던 것으로 채운다.
    if (t - last.t > SYNC_INTERVAL * 2) {
      this.samples.push({ t: t - SYNC_INTERVAL, x: last.x, y: last.y });
    }
    this.samples.push({ t, x, y });
  }

  at(now: number): { x: number; y: number } {
    const t = now - RENDER_DELAY;
    while (this.samples.length > 1 && this.samples[1].t <= t) this.samples.shift();
    const [a, b] = this.samples;
    if (!b || t <= a.t) return a;
    const k = (t - a.t) / (b.t - a.t);
    return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
  }
}
