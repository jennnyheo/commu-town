import { type FormEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { CHAT_MAX, cleanChat } from "../shared/chat";
import type { Person } from "../shared/direct";
import { Face } from "./Face";
import { Icon } from "./Icon";
import { StatusTag } from "./StatusTag";
import type { Direct } from "./useDirect";
import { when } from "./when";

interface Props {
  person: Person;
  active: boolean;
  direct: Direct;
  myId: string;
  online: boolean;
  onBack: () => void;
}

export function DirectChat({ person, active, direct, myId, online, onBack }: Props) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const list = useRef<HTMLOListElement>(null);
  const input = useRef<HTMLInputElement>(null);
  /** 지난 글을 위에 붙이기 전의 높이 */
  const heightBefore = useRef(0);
  const conversation = direct.conversation?.with === person.id ? direct.conversation : null;
  const messages = conversation?.messages ?? [];
  const last = messages.at(-1)?.id;
  const first = messages[0]?.id;

  useEffect(() => input.current?.focus(), []);
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [last]);
  useLayoutEffect(() => {
    if (heightBefore.current && list.current)
      list.current.scrollTop += list.current.scrollHeight - heightBefore.current;
    heightBefore.current = 0;
  }, [first]);

  async function older() {
    setLoading(true);
    setError("");
    heightBefore.current = list.current?.scrollHeight ?? 0;
    try {
      await direct.loadOlder(person.id, first!);
    } catch {
      heightBefore.current = 0;
      setError("지난 대화를 불러오지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setLoading(false);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const text = cleanChat(draft);
    if (!text) return input.current?.blur();
    setDraft("");
    setError("");
    const result = await direct.send(person.id, text).catch(() => ({ ok: false, reason: "failed" }) as const);
    if (result.ok) return;
    setError(
      result.reason === "too-fast"
        ? "메시지를 너무 빨리 보내고 있습니다. 잠시 후 다시 보내 주세요."
        : "메시지를 보내지 못했습니다. 다시 시도해 주세요.",
    );
    setDraft((now) => now || text);
  }

  return (
    <section className="chat" aria-label={`${person.name} 님과의 대화`}>
      <header className="direct-head">
        <button type="button" aria-label="사람 목록으로" onClick={onBack}>
          <Icon name="back" />
        </button>
        <Face color={person.color} />
        <span>
          <strong>{person.name}</strong>
          <small>
            {person.status && (active || person.status !== "focus") && <StatusTag status={person.status} />}
            {active ? "온라인" : "오프라인"}
          </small>
        </span>
      </header>
      <ol ref={list} aria-live="polite">
        {conversation?.more && (
          <li className="older">
            <button type="button" disabled={loading} onClick={older}>
              지난 대화 더 보기
            </button>
          </li>
        )}
        {messages.length === 0 && (
          <li className="empty">
            둘만 볼 수 있는 대화입니다.
            {!active && " 지금 보내면 다음에 접속할 때 봅니다."}
          </li>
        )}
        {messages.map((m) => (
          <li key={m.id} className={m.from === myId ? "said mine" : "said"}>
            <p className="text">{m.text}</p>
            <time dateTime={new Date(m.at).toISOString()}>{when(m.at)}</time>
          </li>
        ))}
      </ol>
      <form onSubmit={submit}>
        <input
          ref={input}
          aria-label={`${person.name} 님에게 메시지 쓰기`}
          placeholder={`${person.name} 님에게 보내기`}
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
