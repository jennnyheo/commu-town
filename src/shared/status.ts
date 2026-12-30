/** 사람이 고르거나 일정에 따라 바뀌는 상태. 온라인과 오프라인은 접속에 따라 저절로 정해진다. */
export const STATUSES = ["meeting", "out", "vacation", "focus"] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_NAMES: Record<Status, string> = {
  meeting: "회의 중",
  out: "외근 중",
  vacation: "휴가 중",
  focus: "집중 모드",
};
/** 이름표와 목록에 찍는 점의 색 */
export const ONLINE_COLOR = 0x9ccb6f;
export const STATUS_COLORS: Record<Status, number> = {
  meeting: 0xe9b13f,
  out: 0x6fb7c9,
  vacation: 0xc3a0dc,
  focus: 0xf0907c,
};

export const isStatus = (value: unknown): value is Status => STATUSES.includes(value as Status);

export const TITLE_MAX = 40;
/** 끝난 일정을 내 목록에 보여 주는 기간 (일) */
export const PAST_DAYS = 30;
/** 한 사람이 등록해 둘 수 있는 일정 수 */
export const MAX_PLANS = 100;
const YEAR = 366 * 86_400_000;

export interface NewPlan {
  status: Status;
  title: string;
  /** 공개하지 않으면 다른 사람에게는 그 시간의 상태만 보인다. */
  open: boolean;
  startsAt: number;
  endsAt: number;
}
export interface Plan extends NewPlan {
  id: string;
  ended: boolean;
}
export interface MyPlans {
  /** 앞으로의 일정과 최근에 끝난 일정 */
  plans: Plan[];
  /** 지금 상태를 정한 일정. 직접 고른 상태면 null */
  active: string | null;
}

/** 등록할 수 없는 일정이면 null. */
export function cleanPlan(value: unknown, now: number): NewPlan | null {
  const { status, title, open, startsAt, endsAt } = (value ?? {}) as Partial<Record<keyof NewPlan, unknown>>;
  if (!isStatus(status) || !Number.isSafeInteger(startsAt) || !Number.isSafeInteger(endsAt)) return null;
  const [start, end] = [startsAt as number, endsAt as number];
  if (end <= start || end <= now || start < now - YEAR || end > now + 2 * YEAR) return null;
  const text = typeof title === "string" ? title.normalize("NFC").replace(/[\p{C}\s]+/gu, " ").trim() : "";
  return { status, title: [...text].slice(0, TITLE_MAX).join("").trim(), open: open === true, startsAt: start, endsAt: end };
}
