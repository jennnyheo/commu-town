import { type FormEvent, useEffect, useState } from "react";
import { EMAIL_MAX, type LinkInfo, PASSWORD_MAX, PASSWORD_MIN } from "../shared/auth";
import { cleanName, NAME_MAX } from "../shared/config";
import { api, messageOf } from "./api";
import { ColorPicker } from "./ColorPicker";

interface Props {
  /** 초대나 비밀번호 재설정 링크로 들어왔을 때의 토큰 */
  link: string | null;
  needsSetup: boolean;
  notice: string;
  /** 링크를 다 썼거나 쓸 수 없을 때 */
  onLinkDone: (notice: string) => void;
  onSignedIn: () => Promise<void>;
}

export function AuthScreen({ link, needsSetup, notice, onLinkDone, onSignedIn }: Props) {
  const [info, setInfo] = useState<LinkInfo | null>(null);
  const [form, setForm] = useState({ email: "", password: "", name: "", color: 0 });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!link) return setInfo(null);
    let active = true;
    api<LinkInfo>("POST", "/link", { token: link }).then(
      (found) => active && setInfo(found),
      (e) => active && onLinkDone(messageOf(e)),
    );
    return () => {
      active = false;
    };
  }, [link]);

  if (link && !info) return <main className="lobby" aria-busy="true" />;

  const mode = info?.kind ?? "login";
  const change = (patch: Partial<typeof form>) => setForm({ ...form, ...patch });

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (mode === "reset") {
        await api("POST", "/reset", { token: link, password: form.password });
        onLinkDone("비밀번호를 바꿨습니다. 새 비밀번호로 로그인해 주세요.");
        change({ password: "" });
      } else {
        if (mode === "invite") await api("POST", "/signup", { ...form, token: link });
        else await api("POST", "/login", { email: form.email, password: form.password });
        await onSignedIn();
      }
    } catch (e) {
      setError(messageOf(e));
    } finally {
      setBusy(false);
    }
  }

  const title = { login: "로그인", invite: "가입하기", reset: "비밀번호 바꾸기" }[mode];
  return (
    <main className="lobby">
      <form className="card" onSubmit={submit}>
        <p className="brand">메타버스 오피스</p>
        <h1>{title}</h1>
        {mode === "login" && needsSetup && (
          <p className="hint">
            아직 계정이 없습니다. 서버를 실행한 터미널에 나온 주소를 열어 관리자 계정을 만드세요.
          </p>
        )}
        {info?.kind === "invite" && info.role === "admin" && (
          <p className="hint">관리자 계정을 만듭니다.</p>
        )}
        {mode !== "reset" && (
          <label>
            이메일
            <input
              type="email"
              autoComplete="username"
              required
              autoFocus
              maxLength={EMAIL_MAX}
              value={form.email}
              onChange={(e) => change({ email: e.target.value })}
            />
          </label>
        )}
        <label>
          {mode === "reset" ? "새 비밀번호" : "비밀번호"}
          <input
            type="password"
            autoComplete={mode === "login" ? "current-password" : "new-password"}
            required
            minLength={PASSWORD_MIN}
            maxLength={PASSWORD_MAX}
            placeholder={mode === "login" ? "" : `${PASSWORD_MIN}자 이상`}
            value={form.password}
            onChange={(e) => change({ password: e.target.value })}
          />
        </label>
        {mode === "invite" && (
          <>
            <label>
              이름
              <input
                autoComplete="nickname"
                required
                maxLength={NAME_MAX}
                value={form.name}
                onChange={(e) => change({ name: e.target.value })}
              />
            </label>
            <ColorPicker value={form.color} onChange={(color) => change({ color })} />
          </>
        )}
        <button
          type="submit"
          className="primary"
          disabled={busy || (mode === "invite" && !cleanName(form.name))}
        >
          {busy ? "확인하는 중" : title}
        </button>
        {mode !== "login" && (
          <button type="button" className="link" onClick={() => onLinkDone("")}>
            로그인 화면으로
          </button>
        )}
        <p className="notice" role="alert">
          {error || notice}
        </p>
      </form>
    </main>
  );
}
