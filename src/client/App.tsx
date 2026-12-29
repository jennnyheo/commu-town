import { useCallback, useEffect, useState } from "react";
import type { Me, MeResponse } from "../shared/auth";
import { ApiError, api, messageOf } from "./api";
import { AuthScreen } from "./AuthScreen";
import { JoinScreen } from "./JoinScreen";
import { joinWorld, type World } from "./network";
import { WorldView } from "./WorldView";

/** 토큰이 서버 기록이나 방문 기록에 남지 않게, 주소의 # 뒤에서 읽고 바로 지운다. */
function takeLink(): string | null {
  const token = new URLSearchParams(location.hash.slice(1)).get("link");
  if (token) history.replaceState(null, "", location.pathname);
  return token;
}
const firstLink = takeLink();

export function App() {
  const [session, setSession] = useState<MeResponse | null>(null);
  const [link, setLink] = useState(firstLink);
  const [room, setRoom] = useState<World | null>(null);
  const [online, setOnline] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    try {
      setSession(await api<MeResponse>("GET", "/me"));
    } catch (error) {
      setNotice(messageOf(error));
      setSession((current) => current ?? { user: null, needsSetup: false });
    }
  }, []);
  useEffect(() => void refresh(), [refresh]);

  // 앱을 열어 둔 창에 초대 주소를 붙여 넣으면 새로고침 없이 # 부분만 바뀐다.
  useEffect(() => {
    const read = () => {
      const token = takeLink();
      if (token) setLink(token);
    };
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  useEffect(() => {
    if (!room) return;
    let reason = "";
    const drop = () => setOnline(false);
    const back = () => setOnline(true);
    const left = () => {
      setRoom(null);
      setNotice(reason || "서버와 연결이 끊겼습니다. 다시 입장해 주세요.");
      refresh();
    };
    const offRemoved = room.onMessage("removed", (text: string) => {
      reason = text;
    });
    room.onDrop(drop);
    room.onReconnect(back);
    room.onLeave(left);
    // 새로고침하거나 창을 닫으면 자리를 남기지 않고 바로 나간다.
    const quit = () => void room.leave();
    window.addEventListener("pagehide", quit);
    return () => {
      window.removeEventListener("pagehide", quit);
      offRemoved();
      room.onDrop.remove(drop);
      room.onReconnect.remove(back);
      room.onLeave.remove(left);
    };
  }, [room, refresh]);

  async function join(name: string, color: number) {
    setBusy(true);
    setNotice("");
    try {
      const user = await api<Me>("PATCH", "/me", { name, color });
      setSession({ user, needsSetup: false });
      setRoom(await joinWorld());
      setOnline(true);
    } catch (error) {
      console.error(error);
      setNotice(
        error instanceof ApiError
          ? error.message
          : "입장하지 못했습니다. 서버가 켜져 있는지 확인하고 다시 시도해 주세요.",
      );
      if (error instanceof ApiError && error.status === 401) await refresh();
    } finally {
      setBusy(false);
    }
  }

  function leave() {
    room?.onLeave.clear();
    room?.leave();
    setRoom(null);
    setNotice("");
  }

  async function logout() {
    setNotice("");
    try {
      await api("POST", "/logout");
      await refresh();
    } catch (error) {
      setNotice(messageOf(error));
    }
  }

  if (!session) return <main className="lobby" aria-busy="true" />;
  if (room && session.user)
    return <WorldView room={room} me={session.user} online={online} onLeave={leave} />;
  if (link || !session.user)
    return (
      <AuthScreen
        link={link}
        needsSetup={session.needsSetup}
        notice={notice}
        onLinkDone={(text) => {
          setLink(null);
          setNotice(text);
          refresh();
        }}
        onSignedIn={async () => {
          setNotice("");
          await refresh();
          setLink(null);
        }}
      />
    );
  return (
    <JoinScreen
      key={session.user.id}
      me={session.user}
      notice={notice}
      busy={busy}
      onJoin={join}
      onLogout={logout}
    />
  );
}
