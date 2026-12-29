import { AVATAR_COLORS, cleanName } from "./config";

export type Role = "admin" | "member";
export const ROLES: Role[] = ["admin", "member"];
export const roleName = (role: Role) => (role === "admin" ? "관리자" : "멤버");

export interface Me {
  id: string;
  email: string;
  name: string;
  color: number;
  role: Role;
}
export interface MemberAccount extends Me {
  disabled: boolean;
}
export interface PendingInvite {
  id: string;
  role: Role;
  expiresAt: number;
}
export interface MeResponse {
  user: Me | null;
  /** 아직 계정이 하나도 없어서 관리자부터 만들어야 하는 상태 */
  needsSetup: boolean;
}
export type LinkInfo = { kind: "invite"; role: Role } | { kind: "reset" };
export interface NewLink {
  token: string;
  expiresAt: number;
}

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 200;
export const EMAIL_MAX = 254;

/** 비교할 수 있게 소문자로 맞춘다. 이메일 모양이 아니면 빈 문자열을 돌려준다. */
export function cleanEmail(value: unknown): string {
  if (typeof value !== "string") return "";
  const email = value.trim().toLowerCase();
  return email.length <= EMAIL_MAX && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
}

export const validPassword = (value: unknown): value is string =>
  typeof value === "string" && value.length >= PASSWORD_MIN && value.length <= PASSWORD_MAX;

/** 이름이 없으면 null. 없는 색이면 첫 번째 색을 쓴다. */
export function cleanProfile(name: unknown, color: unknown) {
  const cleaned = cleanName(name);
  if (!cleaned) return null;
  const index = Number(color);
  return { name: cleaned, color: AVATAR_COLORS[index] === undefined ? 0 : index };
}
