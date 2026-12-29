export type ChatScope = "all" | "area";

export interface ChatRequest {
  scope: ChatScope;
  text: string;
}
export interface ChatMessage {
  id: number;
  /** 보낸 접속의 id. 저장된 기록에서는 빈 문자열이다. */
  from: string;
  /** 보낸 계정의 id. 봇이면 null이다. */
  userId: string | null;
  name: string;
  color: number;
  scope: ChatScope;
  /** 보낸 사람이 있던 구역 */
  area: string;
  text: string;
  at: number;
}
export type ChatResult = { ok: true } | { ok: false; reason: "empty" | "too-fast" | "failed" };
export interface ChatHistory {
  messages: ChatMessage[];
  /** 더 오래된 기록이 남아 있는지 */
  more: boolean;
}

export const CHAT_MAX = 200;
/** 한 번에 불러오는 지난 전체 채팅 수 */
export const CHAT_HISTORY = 50;
/** 한 번에 이어 보낼 수 있는 수. 이후 1초에 하나씩 다시 채워진다. */
export const CHAT_BURST = 5;

/** 줄바꿈, 제어 문자, 글자 방향을 뒤집는 문자를 없앤다. */
export function cleanChat(value: unknown): string {
  if (typeof value !== "string") return "";
  const text = value.replace(/[\u202A-\u202E\u2066-\u2069]/g, "").replace(/[\p{Cc}\s]+/gu, " ").trim();
  return [...text].slice(0, CHAT_MAX).join("").trim();
}
