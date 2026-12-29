import { type FormEvent, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { CHAT_MAX, type ChatMessage, type ChatScope, cleanChat } from "../shared/chat";
import { Face } from "./Face";
import type { ChatState } from "./useChat";
import { when } from "./when";

const SCOPES: ChatScope[] = ["all", "area"];

interface Props {
  chat: ChatState;
  input: RefObject<HTMLInputElement | null>;
  myId: string;
  area: string;
  /** 지금 있는 구역의 이름 */
  place: string;
  online: boolean;
  visible: boolean;
  scope: ChatScope;
  setScope: (scope: ChatScope) => void;
  canDelete: boolean;
}

export function Chat(props: Props) {
  const { chat, input, myId, area, place, online, visible, scope, setScope, canDelete } = props;
  const { messages, more, send, remove, loadOlder } = chat;
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [seen, setSeen] = useState<Record<ChatScope, number>>({ all: 0, area: 0 });
  const list = useRef<HTMLOListElement>(null);
  const pinned = useRef(true);
  /** 지난 글을 위에 붙이기 전의 높이. 보던 자리를 지키는 데 쓴다. */
  const heightBefore = useRef(0);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const inScope = (s: ChatScope) =>
    messages.filter((m) => m.scope === s && (s === "all" || m.area === area));
  const shown = inScope(scope);
  const lastId = (all: ChatMessage[]) => all.at(-1)?.id ?? 0;
  const lastShown = lastId(shown);
  const firstShown = shown[0]?.id ?? 0;
  const label = (s: ChatScope) => (s === "all" ? "전체" : place);

  useEffect(() => {
    if (visible) setSeen((prev) => ({ ...prev, [scope]: Math.max(prev[scope], lastShown) }));
  }, [scope, lastShown, visible]);

  // 맨 아래를 보고 있을 때만 새 메시지를 따라 내려간다.
  useLayoutEffect(() => {
    if (pinned.current && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [lastShown]);
  useLayoutEffect(() => {
    pinned.current = true;
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [scope, area, visible]);
  useLayoutEffect(() => {
    if (heightBefore.current && list.current)
      list.current.scrollTop += list.current.scrollHeight - heightBefore.current;
    heightBefore.current = 0;
  }, [firstShown]);

  async function showOlder() {
    setLoadingOlder(true);
    setError("");
    heightBefore.current = list.current?.scrollHeight ?? 0;
    try {
      await loadOlder(firstShown);
    } catch {
      heightBefore.current = 0;
      setError("지난 대화를 불러오지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setLoadingOlder(false);
    }
  }

  async function deleteMessage(m: ChatMessage) {
    if (!window.confirm(`${m.name} 님의 글을 지울까요? 되돌릴 수 없습니다.`)) return;
    setError("");
    const result = await remove(m.id).catch(() => ({ ok: false }));
    if (!result.ok) setError("글을 지우지 못했습니다. 다시 시도해 주세요.");
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const text = cleanChat(draft);
    if (!text) {
      input.current?.blur();
      return;
    }
    setDraft("");
    setError("");
    pinned.current = true;
    const restore = (message: string) => {
      setError(message);
      setDraft((current) => current || text);
    };
    try {
      const result = await send({ scope, text });
      if (!result.ok)
        restore(
          result.reason === "too-fast"
            ? "메시지를 너무 빨리 보내고 있습니다. 잠시 후 다시 보내 주세요."
            : "메시지를 보내지 못했습니다. 다시 시도해 주세요.",
        );
    } catch {
      restore("메시지를 보내지 못했습니다. 다시 시도해 주세요.");
    }
  }

  return (
    <section className="chat" aria-label="채팅">
      <div className="tabs" role="group" aria-label="채팅 범위">
        {SCOPES.map((s) => {
          const unread = s !== scope && lastId(inScope(s)) > seen[s];
          return (
            <button key={s} type="button" aria-pressed={s === scope} onClick={() => setScope(s)}>
              {label(s)}
              {unread && <span className="unread" role="img" aria-label="새 메시지" />}
            </button>
          );
        })}
      </div>

      <ol
        ref={list}
        aria-live="polite"
        onScroll={(e) => {
          const el = e.currentTarget;
          pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
      >
        {scope === "all" && more && (
          <li className="older">
            <button type="button" disabled={loadingOlder} onClick={showOlder}>
              지난 대화 더 보기
            </button>
          </li>
        )}
        {shown.length === 0 && (
          <li className="empty">
            {scope === "all"
              ? "아직 대화가 없습니다."
              : `여기서 쓴 글은 ${place}에 있는 사람에게만 보입니다.`}
          </li>
        )}
        {shown.map((m) => (
          <li key={m.id}>
            <Face color={m.color} />
            <p className="meta">
              <strong>{m.name}</strong>
              {m.userId === myId && " (나)"}
              <time dateTime={new Date(m.at).toISOString()}>{when(m.at)}</time>
              {canDelete && scope === "all" && (
                <button type="button" aria-label={`${m.name} 님의 글 지우기`} onClick={() => deleteMessage(m)}>
                  지우기
                </button>
              )}
            </p>
            <p className="text">{m.text}</p>
          </li>
        ))}
      </ol>

      <form onSubmit={submit}>
        <input
          ref={input}
          aria-label={`${label(scope)} 채팅 입력`}
          placeholder={scope === "all" ? "모두에게 보내기" : `${place}에 보내기`}
          autoComplete="off"
          maxLength={CHAT_MAX}
          disabled={!online}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && e.currentTarget.blur()}
        />
        <button type="submit" disabled={!online || !cleanChat(draft)}>
          보내기
        </button>
      </form>
      <p className="notice" role="alert">
        {error}
      </p>
    </section>
  );
}
