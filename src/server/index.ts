import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createGameServer } from "./app";
import { DATA_DIR, openDb } from "./db";
import { GAME_PORT, PUBLIC_PORT, WEB_PORT } from "./ports";
import { newToken } from "./secrets";
import { createStore } from "./store";
import { voiceReady } from "./voice";

const host = process.env.HOST ?? "127.0.0.1";
const production = process.env.NODE_ENV === "production";
const store = await createStore(
  await openDb().catch((error) => {
    console.error(error.message);
    process.exit(1);
  }),
);

// 개발할 때만 봇을 받는다. 키는 이 PC의 파일로만 전달한다. (test/bots.ts가 읽는다)
let botKey: string | undefined;
if (!production) {
  botKey = newToken();
  mkdirSync(DATA_DIR, { recursive: true });
  writeFileSync(join(DATA_DIR, "bot-key"), botKey, { mode: 0o600 });
}

// 배포할 때는 화면, API, 실시간 연결을 한 포트에서 모두 받는다.
const port = production ? PUBLIC_PORT : GAME_PORT;
const webDir = production ? join(import.meta.dirname, "..", "..", "dist") : undefined;
await createGameServer({ store, botKey, webDir }).listen(port, host);
console.log(`실시간 서버 실행 중: http://${host}:${port}`);
// scripts/public.mjs가 기다린다.
process.send?.("ready");
if (production && !voiceReady)
  console.log("음성·화상은 꺼져 있습니다. .env에 LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET을 적으면 켜집니다.");

if (!(await store.hasUsers())) {
  const { token } = await store.createSetupLink();
  const base = process.env.PUBLIC_URL ?? `http://localhost:${production ? PUBLIC_PORT : WEB_PORT}`;
  console.log(`\n아직 계정이 없습니다. 아래 주소를 열어 관리자 계정을 만드세요.\n${base}/#link=${token}\n`);
}
