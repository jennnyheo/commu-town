import { Server } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { ROOM_NAME } from "../shared/config";
import { mountApi } from "./api";
import type { Store } from "./store";
import { mountWeb } from "./web";
import { WorldRoom } from "./WorldRoom";

interface Options {
  store: Store;
  /** 이 값을 아는 봇은 로그인 없이 들어온다. 없으면 봇을 받지 않는다. */
  botKey?: string;
  /** 화면 파일이 있는 폴더. 배포할 때만 쓴다. */
  webDir?: string;
  gracefullyShutdown?: boolean;
}

export function createGameServer({ store, botKey, webDir, ...options }: Options) {
  WorldRoom.store = store;
  WorldRoom.botKey = botKey;
  const server = new Server({
    greet: false,
    transport: new WebSocketTransport({ maxPayload: 4 * 1024 }),
    express: (app) => {
      mountApi(app, store);
      if (webDir) mountWeb(app, webDir);
    },
    ...options,
  });
  server.define(ROOM_NAME, WorldRoom);
  server.onShutdown(() => store.close());
  return server;
}
