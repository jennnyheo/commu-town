import { useEffect, useState } from "react";
import type { Person } from "../shared/direct";
import type { World } from "./network";

/** 가입한 모든 사람. 접속하지 않은 사람도 있다. */
export function usePeople(room: World): Person[] {
  const [people, setPeople] = useState<Person[]>([]);
  useEffect(() => {
    let active = true;
    const load = () =>
      room
        .request<any, Person[]>("people")
        .then((all) => active && setPeople(all))
        .catch((error) => console.error("사람 목록을 불러오지 못했습니다.", error));
    const off = room.onMessage("people-changed", load);
    load();
    room.onReconnect(load);
    return () => {
      active = false;
      off();
      room.onReconnect.remove(load);
    };
  }, [room]);
  return people;
}
