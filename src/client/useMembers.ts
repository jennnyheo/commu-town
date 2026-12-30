import { useEffect, useState } from "react";
import type { World } from "./network";

export interface Member {
  id: string;
  name: string;
  color: number;
  area: string;
  connected: boolean;
  role: string;
  /** 마이크, 카메라, 화면 공유 중 하나라도 켰는지 */
  live: boolean;
  /** Status. 없으면 빈 문자열 */
  status: string;
  /** 계정 id. 봇은 임시 id를 쓴다. */
  userId: string;
}

function readMembers(room: World): Member[] {
  const members: Member[] = [];
  room.state.players.forEach((p, id) => {
    const { name, color, area, connected, role, live, status, userId } = p;
    members.push({ id, name, color, area, connected, role, live, status, userId });
  });
  const rank = (m: Member) => (m.id === room.sessionId ? 0 : m.connected ? 1 : 2);
  return members.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, "ko"));
}

/** 접속자 목록. 나는 항상 맨 앞에 온다. */
export function useMembers(room: World): Member[] {
  const [members, setMembers] = useState(() => readMembers(room));

  useEffect(() => {
    let previous = "";
    const refresh = () => {
      const next = readMembers(room);
      // 위치만 바뀐 갱신에서는 다시 그리지 않는다.
      const key = JSON.stringify(next);
      if (key === previous) return;
      previous = key;
      setMembers(next);
    };
    refresh();
    room.onStateChange(refresh);
    return () => room.onStateChange.remove(refresh);
  }, [room]);

  return members;
}
