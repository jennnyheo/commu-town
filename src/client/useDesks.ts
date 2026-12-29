import { useEffect, useState } from "react";
import type { Decor } from "../shared/decor";
import type { World } from "./network";

export interface DeskInfo {
  userId: string;
  name: string;
  decor: Decor;
}

/** 구역 id별 자리 주인과 꾸민 내용 */
export function useDesks(room: World): Map<string, DeskInfo> {
  const [desks, setDesks] = useState(() => new Map<string, DeskInfo>());
  useEffect(() => {
    let previous = "";
    const refresh = () => {
      const rows: [string, string, string, string][] = [];
      room.state.desks.forEach((d, area) => rows.push([area, d.userId, d.name, d.decor]));
      const key = JSON.stringify(rows);
      if (key === previous) return;
      previous = key;
      setDesks(
        new Map(rows.map(([area, userId, name, decor]) => [area, { userId, name, decor: JSON.parse(decor) }])),
      );
    };
    refresh();
    room.onStateChange(refresh);
    return () => room.onStateChange.remove(refresh);
  }, [room]);
  return desks;
}
