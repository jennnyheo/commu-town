import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEY_LENGTH = 32;

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password.normalize("NFC"), salt, KEY_LENGTH, COST, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  );

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString("base64url")}.${(await derive(password, salt)).toString("base64url")}`;
}

const NO_ACCOUNT = `${"A".repeat(22)}.${"A".repeat(43)}`;

/** 없는 계정이어도 같은 시간이 걸리게 해서, 가입한 이메일인지 알 수 없게 한다. */
export async function checkPassword(password: string, stored: string | undefined) {
  const [salt, key] = (stored ?? NO_ACCOUNT).split(".").map((s) => Buffer.from(s, "base64url"));
  const same = timingSafeEqual(await derive(password, salt), key);
  return same && stored !== undefined;
}

export const newToken = () => randomBytes(32).toString("base64url");
/** DB가 새어 나가도 로그인이나 초대에 쓸 수 없게, 토큰은 해시만 저장한다. */
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export const sameSecret = (a: string, b: string) =>
  timingSafeEqual(Buffer.from(hashToken(a)), Buffer.from(hashToken(b)));
