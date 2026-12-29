export const ROOM_NAME = "world";
export const MAX_CLIENTS = 50;

/** 아바타 이동 속도 (px/초) */
export const SPEED = 200;
/** 위치 전송 및 상태 동기화 주기 (ms) */
export const SYNC_INTERVAL = 50;
/** 연결이 끊긴 사용자의 자리를 유지하는 시간 (초) */
export const RECONNECT_SECONDS = 20;

export const NAME_MAX = 12;
export const AVATAR_COLORS = [
  0xc65a3c, 0xd9a033, 0x64854f, 0x4f8391, 0x7f6391, 0xc97f86, 0x46525c, 0x9a6b45,
];

export const DIRECTIONS = ["down", "up", "left", "right"] as const;
export type Direction = (typeof DIRECTIONS)[number];

/** 봇만 쓴다. 사람의 이름과 색은 계정에서 가져온다. */
export interface JoinOptions {
  name: string;
  color: number;
  botKey: string;
}
export interface MoveMessage {
  x: number;
  y: number;
  dir: Direction;
}

/** 표시할 수 있는 이름으로 정리한다. 쓸 수 없는 이름이면 빈 문자열을 돌려준다. */
export const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export function cleanName(value: unknown): string {
  if (typeof value !== "string") return "";
  // macOS는 한글을 자모로 풀어 보내기도 해서 한 가지 모양으로 맞춘다.
  const text = value.normalize("NFC").replace(/[\p{C}\s]+/gu, " ").trim();
  return [...text].slice(0, NAME_MAX).join("").trim();
}
