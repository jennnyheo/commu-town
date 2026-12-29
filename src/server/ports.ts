import { existsSync } from "node:fs";
import { join } from "node:path";

// 다른 프로그램과 겹치면 프로젝트 폴더의 .env 파일에서 바꾼다. (.env.example 참고)
const envFile = join(import.meta.dirname, "..", "..", ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

function port(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error(`${name} 값이 올바른 포트 번호가 아닙니다: ${raw}`);
  }
  return value;
}

/** 인터넷에 공개하는 앱. 개발용과 함께 켤 수 있게 따로 쓴다. */
export const PUBLIC_PORT = port("PUBLIC_PORT", 4330);
/** 개발할 때 브라우저로 여는 주소 */
export const WEB_PORT = port("WEB_PORT", 4320);
/** 실시간 서버 */
export const GAME_PORT = port("GAME_PORT", 4311);
/** 음성·화상 서버 입장 */
export const VOICE_PORT = port("VOICE_PORT", 4312);
/** 소리와 영상 전송 (UDP) */
export const VOICE_UDP_PORT = port("VOICE_UDP_PORT", 4313);
