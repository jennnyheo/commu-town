import { AREAS, TILE } from "./map";

/** 이 거리 안에 들어오면 대화가 연결된다. */
export const TALK_NEAR = TILE * 3.5;
/** 연결된 뒤에는 이 거리를 넘어야 끊긴다. 경계에서 연결이 깜빡이지 않게 한다. */
export const TALK_FAR = TILE * 4.5;

export interface Standing {
  x: number;
  y: number;
  area: string;
}
export type VoiceGrant = { ok: true; token: string; url: string | null } | { ok: false };

const isPrivate = (id: string) => AREAS.some((a) => a.id === id && a.private);

/** 벽 너머로 들리지 않도록 같은 구역끼리만 연결하고, 회의실은 거리와 상관없이 모두 연결한다. */
export function canTalk(a: Standing, b: Standing, linked: boolean): boolean {
  if (a.area !== b.area) return false;
  if (isPrivate(a.area)) return true;
  return Math.hypot(a.x - b.x, a.y - b.y) <= (linked ? TALK_FAR : TALK_NEAR);
}
