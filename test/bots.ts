// 혼자서도 여러 명이 접속한 모습을 볼 수 있게 하는 봇.
// 사용법: npm run bots -- 5   (인원, 기본 3명. Ctrl+C로 종료)
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "@colyseus/sdk";
import { DATA_DIR } from "../src/server/db";
import { GAME_PORT } from "../src/server/ports";
import type { WorldRoom } from "../src/server/WorldRoom";
import { type Direction, ROOM_NAME, SPEED, SYNC_INTERVAL } from "../src/shared/config";
import type { DirectMessage } from "../src/shared/direct";
import { moveWithCollision } from "../src/shared/map";

const count = Number(process.argv[2] ?? 3);
const url = process.env.SERVER_URL ?? `http://127.0.0.1:${GAME_PORT}`;
// 실행 중인 개발 서버가 만들어 둔 키. 봇은 이것으로 로그인을 대신한다.
const botKey = readFileSync(join(DATA_DIR, "bot-key"), "utf8");
const headings: [number, number, Direction][] = [
  [0, 1, "down"],
  [0, -1, "up"],
  [-1, 0, "left"],
  [1, 0, "right"],
];

for (let i = 0; i < count; i++) {
  const room = await new Client(url).joinOrCreate<WorldRoom>(ROOM_NAME, {
    name: `봇 ${i + 1}`,
    color: i + 1,
    botKey,
  });
  for (const type of ["peers", "chat", "chat-deleted", "removed", "people-changed"]) room.onMessage(type, () => {});
  room.onMessage("direct", (m: DirectMessage) => {
    if (m.from === room.state.players.get(room.sessionId)?.userId) return;
    setTimeout(() => {
      room.request("direct", { with: m.from, text: `"${m.text}" 잘 받았어요. (봇의 자동 답장)` }).catch(() => {});
    }, 800);
  });
  let pos = { x: 0, y: 0 };
  let heading = headings[i % 4];
  let steps = 0;
  room.onMessage("correct", (p: { x: number; y: number }) => {
    console.log(`봇 ${i + 1}: 위치 교정됨`);
    pos = p;
  });
  const start = () => {
    const me = room.state.players.get(room.sessionId)!;
    pos = { x: me.x, y: me.y };
    setInterval(() => {
      if (steps-- <= 0) {
        heading = headings[Math.floor(Math.random() * 4)];
        steps = 10 + Math.random() * 30;
      }
      const d = (SPEED * SYNC_INTERVAL) / 1000;
      pos = moveWithCollision(pos.x, pos.y, heading[0] * d, heading[1] * d);
      room.send("move", { ...pos, dir: heading[2] });
    }, SYNC_INTERVAL);
  };
  if (room.state.players?.get(room.sessionId)) start();
  else room.onStateChange.once(start);
}
console.log(`봇 ${count}명 접속`);
