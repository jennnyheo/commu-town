import { type FormEvent, useState } from "react";
import type { Me } from "../shared/auth";
import { cleanName, NAME_MAX } from "../shared/config";
import { ColorPicker } from "./ColorPicker";

interface Props {
  me: Me;
  notice: string;
  busy: boolean;
  onJoin: (name: string, color: number) => void;
  onLogout: () => void;
}

export function JoinScreen({ me, notice, busy, onJoin, onLogout }: Props) {
  const [profile, setProfile] = useState({ name: me.name, color: me.color });
  const name = cleanName(profile.name);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (name && !busy) onJoin(name, profile.color);
  }

  return (
    <main className="lobby">
      <form className="card" onSubmit={submit}>
        <p className="brand">메타버스 오피스</p>
        <h1>{me.name} 님, 어서 오세요</h1>
        <label>
          이름
          <input
            autoComplete="nickname"
            maxLength={NAME_MAX}
            value={profile.name}
            onChange={(e) => setProfile({ ...profile, name: e.target.value })}
          />
        </label>
        <ColorPicker
          value={profile.color}
          onChange={(color) => setProfile({ ...profile, color })}
        />
        <button type="submit" className="primary" autoFocus disabled={!name || busy}>
          {busy ? "입장하는 중" : "입장하기"}
        </button>
        <button type="button" className="link" onClick={onLogout}>
          로그아웃 ({me.email})
        </button>
        <p className="notice" role="alert">
          {notice}
        </p>
      </form>
    </main>
  );
}
