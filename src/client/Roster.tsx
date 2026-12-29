import type { Person } from "../shared/direct";
import { Face } from "./Face";
import type { Member } from "./useMembers";

interface Props {
  /** 한 사람이 창을 여러 개 열어도 한 번만 들어 있다. */
  members: Member[];
  people: Person[];
  selfId: string;
  online: boolean;
  unread: Record<string, number>;
  /** 구역 id를 보여 줄 이름으로 바꾼다. */
  placeName: (area: string) => string;
  onChat: (userId: string) => void;
  /** 관리자에게만 있다. */
  onKick?: (userId: string) => void;
}

export function Roster(props: Props) {
  const { members, people, selfId, online, unread, placeName, onChat, onKick } = props;
  const isOnline = (m: Member) => (m.id === selfId ? online : m.connected);
  const here = new Set(members.map((m) => m.userId));
  const away = people.filter((p) => !here.has(p.id));
  const myUserId = members.find((m) => m.id === selfId)?.userId;

  const messageButton = (id: string, name: string) => {
    const count = unread[id] ?? 0;
    return (
      <button
        type="button"
        className={count ? "new" : ""}
        aria-label={`${name} 님과 채팅하기${count ? `, 새 메시지 ${count}개` : ""}`}
        onClick={() => onChat(id)}
      >
        채팅하기{count > 0 && ` ${count}`}
      </button>
    );
  };

  return (
    <section className="roster">
      <h2>
        온라인 <span>{members.filter(isOnline).length}</span>
      </h2>
      <ul>
        {members.map((m) => (
          <li key={m.id} className={isOnline(m) ? "" : "dropped"}>
            <Face color={m.color} />
            <span className="who">
              <strong>
                {m.name}
                {m.id === selfId && " (나)"}
              </strong>
              <small>
                <span className="status">{isOnline(m) ? placeName(m.area) : "연결 끊김"}</span>
                {m.role === "admin" && " · 관리자"}
              </small>
            </span>
            {m.userId !== myUserId && messageButton(m.userId, m.name)}
            {onKick && m.id !== selfId && (
              <button type="button" aria-label={`${m.name} 내보내기`} onClick={() => onKick(m.userId)}>
                내보내기
              </button>
            )}
          </li>
        ))}
      </ul>

      <h2>
        오프라인 <span className="none">{away.length}</span>
      </h2>
      <p className="hint">
        {away.length === 0
          ? "가입한 사람이 모두 접속해 있습니다."
          : "가입했지만 지금 접속하지 않은 사람입니다."}
      </p>
      <ul>
        {away.map((p) => (
          <li key={p.id} className="dropped">
            <Face color={p.color} />
            <span className="who">
              <strong>{p.name}</strong>
              <small>오프라인{p.role === "admin" && " · 관리자"}</small>
            </span>
            {messageButton(p.id, p.name)}
          </li>
        ))}
      </ul>
    </section>
  );
}
