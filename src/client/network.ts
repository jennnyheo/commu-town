import { Client, type Room } from "@colyseus/sdk";
import type { WorldRoom } from "../server/WorldRoom";
import { ROOM_NAME } from "../shared/config";

export type World = Room<WorldRoom>;

export async function joinWorld(): Promise<World> {
  // 개발할 때는 Vite가 /realtime을 실시간 서버로 넘기고, 배포하면 같은 서버가 바로 받는다.
  const client = new Client(import.meta.env.DEV ? `${location.origin}/realtime` : location.origin);
  const room = await client.joinOrCreate<WorldRoom>(ROOM_NAME);
  room.reconnection.minUptime = 0;
  // 서버가 자리를 비워 두는 동안 자주 다시 시도한다.
  room.reconnection.maxDelay = 2000;
  if (!room.state.players?.get(room.sessionId))
    await new Promise<void>((resolve) => room.onStateChange.once(() => resolve()));
  return room;
}
