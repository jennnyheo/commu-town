import { useCallback, useEffect, useRef, useState } from "react";
import {
  type MemberAccount,
  type NewLink,
  type PendingInvite,
  ROLES,
  type Role,
  roleName,
} from "../shared/auth";
import { api, messageOf } from "./api";
import { Face } from "./Face";
import { Icon } from "./Icon";

const dateTime = new Intl.DateTimeFormat("ko", {
  month: "long",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

interface Props {
  myId: string;
  onClose: () => void;
}
interface Data {
  members: MemberAccount[];
  invites: PendingInvite[];
}

export function AdminDialog({ myId, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<Data | null>(null);
  const [role, setRole] = useState<Role>("member");
  const [link, setLink] = useState<{ title: string; url: string; expiresAt: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  const run = useCallback(async (work?: () => Promise<unknown>) => {
    setError("");
    try {
      await work?.();
      setData(await api<Data>("GET", "/admin/members"));
    } catch (e) {
      setError(messageOf(e));
    }
  }, []);

  useEffect(() => {
    dialog.current!.showModal();
    run();
  }, [run]);

  const makeLink = (title: string, path: string, body?: object) =>
    run(async () => {
      const { token, expiresAt } = await api<NewLink>("POST", path, body);
      setLink({ title, url: `${location.origin}/#link=${token}`, expiresAt });
      setCopied(false);
    });

  async function copy() {
    try {
      await navigator.clipboard.writeText(link!.url);
      setCopied(true);
    } catch {
      setError("복사하지 못했습니다. 주소를 직접 선택해 복사해 주세요.");
    }
  }

  const update = (m: MemberAccount, patch: Partial<MemberAccount>) =>
    run(() => api("PATCH", `/admin/members/${m.id}`, patch));

  return (
    <dialog ref={dialog} className="admin" aria-labelledby="admin-title" onClose={onClose}>
      <header>
        <h2 id="admin-title">멤버 관리</h2>
        <button type="button" className="plain" aria-label="닫기" onClick={() => dialog.current!.close()}>
          <Icon name="close" />
        </button>
      </header>

      <section>
        <h3>초대하기</h3>
        <p className="hint">링크 하나로 한 명이 가입할 수 있고, 7일 뒤에 만료됩니다.</p>
        <div className="row">
          <select aria-label="초대할 역할" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {[...ROLES].reverse().map((r) => (
              <option key={r} value={r}>
                {roleName(r)}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="primary"
            onClick={() => makeLink(`${roleName(role)} 초대 링크`, "/admin/invites", { role })}
          >
            초대 링크 만들기
          </button>
        </div>
        {link && (
          <div className="new-link">
            <label>
              {link.title}
              <input readOnly value={link.url} onFocus={(e) => e.target.select()} />
            </label>
            <button type="button" onClick={copy}>
              {copied ? "복사했습니다" : "복사"}
            </button>
            <p className="hint">
              지금만 볼 수 있습니다. {dateTime.format(link.expiresAt)}까지 쓸 수 있습니다.
            </p>
          </div>
        )}
        {data && data.invites.length > 0 && (
          <ul className="invites" aria-label="아직 쓰지 않은 초대">
            {data.invites.map((i) => (
              <li key={i.id}>
                <span>
                  {roleName(i.role)} 초대, {dateTime.format(i.expiresAt)} 만료
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setLink(null);
                    run(() => api("DELETE", `/admin/invites/${i.id}`));
                  }}
                >
                  취소
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h3>멤버 {data?.members.length}</h3>
        <ul className="accounts">
          {data?.members.map((m) => (
            <li key={m.id} className={m.disabled ? "disabled" : ""}>
              <Face color={m.color} />
              <span className="who">
                <strong>{m.name}</strong>
                <span>{m.email}</span>
              </span>
              {m.id === myId ? (
                <span className="actions">
                  <span className="hint">{roleName(m.role)} (나)</span>
                  <button
                    type="button"
                    onClick={() => makeLink("내 비밀번호 재설정 링크", `/admin/members/${m.id}/reset`)}
                  >
                    비밀번호 재설정
                  </button>
                </span>
              ) : (
                <span className="actions">
                  <select
                    aria-label={`${m.name}의 역할`}
                    value={m.role}
                    onChange={(e) => update(m, { role: e.target.value as Role })}
                  >
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {roleName(r)}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      makeLink(`${m.name} 님의 비밀번호 재설정 링크`, `/admin/members/${m.id}/reset`)
                    }
                  >
                    비밀번호 재설정
                  </button>
                  <button
                    type="button"
                    className={m.disabled ? "" : "danger"}
                    onClick={() => update(m, { disabled: !m.disabled })}
                  >
                    {m.disabled ? "이용 재개" : "이용 중지"}
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>
      <p className="notice" role="alert">
        {error}
      </p>
    </dialog>
  );
}
