import { useCallback, useEffect, useState } from "react";
import type { ChatHistory, ChatMessage, ChatRequest, ChatResult } from "../shared/chat";
import type { World } from "./network";

function merge(current: ChatMessage[], incoming: ChatMessage[]): ChatMessage[] {
  const byId = new Map([...current, ...incoming].map((m) => [m.id, m]));
  return [...byId.values()].sort((a, b) => a.id - b.id);
}

export type ChatState = ReturnType<typeof useChat>;

export function useChat(room: World) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [more, setMore] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    const loadRecent = () =>
      room
        .request<any, ChatHistory>("chat-history")
        .then((page) => {
          if (!active) return;
          // 끊긴 동안 지워진 글이 남거나 중간이 비지 않도록, 저장되는 전체 채팅은 새로 받은 것으로 바꾼다.
          const newest = page.messages.at(-1)?.id ?? 0;
          setMessages((all) =>
            merge(
              all.filter((m) => m.scope === "area" || m.id > newest),
              page.messages,
            ),
          );
          setMore(page.more);
          setLoaded(true);
        })
        .catch((error) => console.error("채팅 기록을 불러오지 못했습니다.", error));

    const off = room.onMessage("chat", (m: ChatMessage) => setMessages((all) => merge(all, [m])));
    const offDeleted = room.onMessage("chat-deleted", (id: number) =>
      setMessages((all) => all.filter((m) => m.id !== id)),
    );
    loadRecent();
    room.onReconnect(loadRecent);
    return () => {
      active = false;
      off();
      offDeleted();
      room.onReconnect.remove(loadRecent);
    };
  }, [room]);

  const send = useCallback(
    (request: ChatRequest) => room.request<any, ChatResult>("chat", request),
    [room],
  );
  const remove = useCallback(
    (id: number) => room.request<any, { ok: boolean }>("chat-delete", { id }),
    [room],
  );
  const loadOlder = useCallback(
    async (before: number) => {
      const page = await room.request<any, ChatHistory>("chat-history", { before });
      setMessages((all) => merge(all, page.messages));
      setMore(page.more);
    },
    [room],
  );
  return { messages, more, loaded, send, remove, loadOlder };
}
