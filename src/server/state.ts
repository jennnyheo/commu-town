import { schema, type SchemaType, t } from "@colyseus/schema";

export const Player = schema(
  {
    name: t.string(),
    color: t.uint8(),
    x: t.float32(),
    y: t.float32(),
    dir: t.string(),
    area: t.string(),
    connected: t.boolean(),
    role: t.string(),
    /** 마이크, 카메라, 화면 공유 중 하나라도 켰는지 */
    live: t.boolean(),
    /** Status. 없으면 빈 문자열 */
    status: t.string(),
    /** 계정 id. 봇은 접속할 때마다 새로 받는 임시 id */
    userId: t.string(),
  },
  "Player",
);
export type Player = SchemaType<typeof Player>;

/** 주인이 있는 개인 사무실. decor는 Decor를 JSON으로 쓴 것이다. */
export const Desk = schema(
  { userId: t.string(), name: t.string(), decor: t.string() },
  "Desk",
);
export type Desk = SchemaType<typeof Desk>;

export const WorldState = schema({ players: t.map(Player), desks: t.map(Desk) }, "WorldState");
export type WorldState = SchemaType<typeof WorldState>;
