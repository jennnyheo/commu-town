import { useCallback, useEffect, useRef, useState } from "react";
import type { ChatResult } from "../shared/chat";
import type { DirectHistory, DirectMessage } from "../shared/direct";
import type { World } from "./network";

interface Conversation {
  with: string;
  messages: DirectMessage[];
  more: boolean;
}
export type Direct = ReturnType<typeof useDirect>;

function merge(a: DirectMessage[], b: DirectMessage[]) {
  const byId = new Map([...a, ...b].map((m) => [m.id, m]));
  return [...byId.values()].sort((x, y) => x.id - y.id);
}

/** 1:1 메시지. open은 지금 화면에 보이는 대화 상대다. */
export function useDirect(room: World, myId: string, open: string | null) {
  const [unread, setUnread] = useState<Record<string, number>>({});
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const current = useRef(open);
  current.current = open;

  const markRead = useCallback(
    (other: string) => {
      setUnread(({ [other]: _, ...rest }) => rest);
      room.request("direct-read", { with: other }).catch(() => {});
    },
    [room],
  );

  useEffect(() => {
    let active = true;
    const load = () =>
      room
        .request<any, Record<string, number>>("direct-unread")
        .then((counts) => active && setUnread(counts))
        .catch((error) => console.error("읽지 않은 메시지를 확인하지 못했습니다.", error));
    const off = room.onMessage("direct", (m: DirectMessage) => {
      const other = m.from === myId ? m.to : m.from;
      setConversation((c) => (c?.with === other ? { ...c, messages: merge(c.messages, [m]) } : c));
      if (m.from === myId) return;
      if (current.current === other) markRead(other);
      else setUnread((counts) => ({ ...counts, [other]: (counts[other] ?? 0) + 1 }));
    });
    load();
    room.onReconnect(load);
    return () => {
      active = false;
      off();
      room.onReconnect.remove(load);
    };
  }, [room, myId, markRead]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const load = () =>
      room
        .request<any, DirectHistory>("direct-history", { with: open })
        .then((page) => {
          if (!active) return;
          setConversation((c) => ({
            with: open,
            messages: merge(c?.with === open ? c.messages : [], page.messages),
            more: page.more,
          }));
          markRead(open);
        })
        .catch((error) => console.error("메시지를 불러오지 못했습니다.", error));
    // 불러오는 사이에 온 메시지도 담을 수 있게 먼저 비어 있는 대화를 연다.
    setConversation((c) => (c?.with === open ? c : { with: open, messages: [], more: false }));
    load();
    room.onReconnect(load);
    return () => {
      active = false;
      room.onReconnect.remove(load);
    };
  }, [room, open, markRead]);

  const send = useCallback(
    (to: string, text: string) => room.request<any, ChatResult>("direct", { with: to, text }),
    [room],
  );
  const loadOlder = useCallback(
    async (other: string, before: number) => {
      const page = await room.request<any, DirectHistory>("direct-history", { with: other, before });
      setConversation((c) =>
        c?.with === other ? { ...c, messages: merge(c.messages, page.messages), more: page.more } : c,
      );
    },
    [room],
  );
  return { unread, conversation, send, loadOlder };
}
