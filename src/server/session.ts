import type { Me } from "../shared/auth";
import { SESSION_DAYS, type Store } from "./store";

const COOKIE = "mo_session";
const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";

export const sessionCookie = (token: string) =>
  `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_DAYS * 86_400}${secure}`;
export const CLEAR_COOKIE = `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure}`;

export function sessionToken(cookie: string | null | undefined): string | undefined {
  for (const part of (cookie ?? "").split(";")) {
    const [name, value] = part.trim().split("=");
    if (name === COOKIE && value) return value;
  }
}

/**
 * 다른 사이트가 로그인한 사람의 쿠키로 요청하는 것을 막는다.
 * 같은 PC의 다른 포트는 SameSite 쿠키로 막히지 않아서 주소를 직접 비교한다.
 * 브라우저가 아닌 프로그램은 Origin을 보내지 않는다.
 */
export function sameOrigin(origin: string | null | undefined, host: string | null | undefined) {
  if (!origin) return true;
  return URL.canParse(origin) && new URL(origin).host === host;
}

export async function userFromCookie(
  store: Store,
  cookie: string | null | undefined,
): Promise<Me | undefined> {
  const token = sessionToken(cookie);
  return token ? store.sessionUser(token) : undefined;
}
