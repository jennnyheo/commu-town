import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { Me } from "../shared/auth";
import type { ChatScope } from "../shared/chat";
import { AREAS, areaName, OFFICES, TILE } from "../shared/map";
import { AdminDialog } from "./AdminDialog";
import { Chat } from "./Chat";
import { Face } from "./Face";
import { GameView } from "./GameView";
import { DeskDialog } from "./DeskDialog";
import { DirectChat } from "./DirectChat";
import { Icon, type IconName } from "./Icon";
import { MapControl } from "./mapControl";
import { Meeting } from "./Meeting";
import type { World } from "./network";
import { PersonPlans } from "./PersonPlans";
import { Roster } from "./Roster";
import { ScreenShares } from "./ScreenShare";
import { StatusDialog } from "./StatusDialog";
import { StatusTag } from "./StatusTag";
import { TalkStrip, VoiceControls, VoiceNotice } from "./Talk";
import { useChat } from "./useChat";
import { useDesks } from "./useDesks";
import { useDirect } from "./useDirect";
import { useMembers } from "./useMembers";
import { usePeople } from "./usePeople";
import { useVoice } from "./useVoice";

type Panel = "chat" | "people";
const PANELS: { id: Panel; label: string; icon: IconName }[] = [
  { id: "chat", label: "채팅", icon: "chat" },
  { id: "people", label: "사람", icon: "people" },
];
const NARROW = "(max-width: 700px)";

interface Props {
  room: World;
  me: Me;
  online: boolean;
  onLeave: () => void;
}

export function WorldView({ room, me, online, onLeave }: Props) {
  const members = useMembers(room);
  // 한 사람이 창을 여러 개 열면 목록에는 한 번만 보인다. 나와 연결된 접속이 앞에 온다.
  const present = members.filter((m, i) => members.findIndex((o) => o.userId === m.userId) === i);
  const voice = useVoice(
    room,
    members.filter((m) => m.live).map((m) => m.id),
  );
  const chat = useChat(room);
  const [panel, setPanel] = useState<Panel | null>(() => (matchMedia(NARROW).matches ? null : "chat"));
  const [managing, setManaging] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const people = usePeople(room);
  /** 일정을 보고 있는 사람 */
  const [plansOf, setPlansOf] = useState<string | null>(null);
  const planner = people.find((p) => p.id === plansOf);
  const [decorating, setDecorating] = useState(false);
  const [control] = useState(() => new MapControl());
  const desks = useDesks(room);
  /** 메시지를 주고받는 상대. 목록을 보고 있으면 null. */
  const [talkingTo, setTalkingTo] = useState<string | null>(null);
  // 봇은 가입한 사람이 아니라서 접속자 목록에서 찾는다.
  const bot = members.find((m) => m.userId === talkingTo);
  const partner =
    people.find((p) => p.id === talkingTo) ?? (bot && { ...bot, id: bot.userId });
  const direct = useDirect(room, me.id, panel === "people" && partner ? partner.id : null);
  const newDirect = [...people.map((p) => p.id), ...members.map((m) => m.userId)].some((id) => direct.unread[id]);
  const placeName = (id: string) => {
    const owner = desks.get(id)?.name;
    return owner ? `${owner}의 자리` : areaName(id);
  };
  const [chatScope, setChatScope] = useState<ChatScope>("all");
  const chatInput = useRef<HTMLInputElement>(null);
  const self = members.find((m) => m.id === room.sessionId);
  const area = self?.area ?? "";
  const isAdmin = self?.role === "admin";
  // 다른 창에 있는 나는 만난 사람이 아니다.
  const near = members.filter(
    (m, i) =>
      voice.peers.includes(m.id) &&
      m.userId !== me.id &&
      members.findIndex((o) => o.userId === m.userId && voice.peers.includes(o.id)) === i,
  );
  const here = AREAS.find((a) => a.id === area);

  // 채팅 창을 닫아 둔 동안 온 글이 있는지
  const last = chat.messages.at(-1)?.id ?? 0;
  const [seen, setSeen] = useState(0);
  const loaded = chat.loaded;
  useEffect(() => {
    if (panel === "chat" || !loaded) setSeen(last);
  }, [panel, last, loaded]);

  // 관리자에서 내려오면 열어 둔 관리 창을 닫는다.
  useEffect(() => {
    if (!isAdmin) setManaging(false);
  }, [isAdmin]);

  // 맵을 돌아다니다가 Enter를 누르면 바로 채팅을 쓴다.
  useEffect(() => {
    const open = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || e.target !== document.body) return;
      e.preventDefault();
      flushSync(() => setPanel("chat"));
      chatInput.current?.focus();
    };
    window.addEventListener("keydown", open);
    return () => window.removeEventListener("keydown", open);
  }, []);

  return (
    <div className="world">
      <div className="stage">
        <GameView room={room} control={control} />
        <p className="place" role="status" aria-label="현재 위치">
          {placeName(area)}
          {here?.private && <small>안에 있는 사람끼리만 들려요</small>}
        </p>
        <ScreenShares voice={voice} members={members} selfId={room.sessionId} />
        <TalkStrip voice={voice} members={members} selfId={room.sessionId} />
        <VoiceNotice voice={voice} />
        <Meeting
          voice={voice}
          near={near}
          isPrivate={here?.private ?? false}
          unread={direct.unread}
          onChat={(userId) => {
            setTalkingTo(userId);
            setPanel("people");
          }}
          onAreaChat={() => {
            setChatScope("area");
            flushSync(() => setPanel("chat"));
            chatInput.current?.focus();
          }}
        />
        <div className="zoom" role="group" aria-label="맵 크기">
          <button type="button" aria-label="확대" onClick={() => control.zoom(1)}>
            +
          </button>
          <button type="button" aria-label="축소" onClick={() => control.zoom(-1)}>
            −
          </button>
        </div>
        {!online && (
          <div className="banner" role="status">
            연결이 끊겼습니다. 다시 연결하는 중입니다.
          </div>
        )}
      </div>

      <aside className="side" hidden={!panel}>
        <div className="side-body" hidden={panel !== "people"}>
          {partner ? (
            <DirectChat
              key={partner.id}
              person={partner}
              active={members.some((m) => m.userId === partner.id && m.connected)}
              direct={direct}
              myId={me.id}
              online={online}
              onBack={() => setTalkingTo(null)}
            />
          ) : (
            <Roster
              members={present}
              people={people}
              selfId={room.sessionId}
              online={online}
              unread={direct.unread}
              placeName={placeName}
              onChat={setTalkingTo}
              onPlans={setPlansOf}
              onKick={isAdmin ? (userId) => {
                      for (const m of members) if (m.userId === userId) room.send("kick", { id: m.id });
                    } : undefined}
            />
          )}
        </div>
        <div className="side-body" hidden={panel !== "chat"}>
          <Chat
            chat={chat}
            input={chatInput}
            myId={me.id}
            area={area}
            place={placeName(area)}
            online={online}
            visible={panel === "chat"}
            scope={chatScope}
            setScope={setChatScope}
            canDelete={isAdmin}
          />
        </div>
      </aside>

      <footer className="bar">
        <button type="button" className="myself" title="내 상태 바꾸기" onClick={() => setChoosing(true)}>
          <Face color={me.color} />
          <span>
            <strong>{self?.name ?? me.name}</strong>
            <small>{online ? <StatusTag status={self?.status ?? ""} /> : "연결 끊김"}</small>
          </span>
        </button>
        <div className="tools">
          <VoiceControls voice={voice} online={online} />
          <span className="keys">맵을 누르거나 WASD로 이동</span>
        </div>
        <div className="tools">
          <button type="button" onClick={() => setDecorating(true)}>
            <Icon name="desk" />
            <span>내 자리</span>
          </button>
          {PANELS.map(({ id, label, icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={panel === id}
              onClick={() => setPanel(panel === id ? null : id)}
            >
              <Icon name={icon} />
              <span>{label}</span>
              {id === "people" && (
                <span className="count">{present.filter((m) => m.connected).length}</span>
              )}
              {id === "people" && newDirect && (
                <span className="unread" role="img" aria-label="새 메시지" />
              )}
              {id === "chat" && panel !== "chat" && last > seen && (
                <span className="unread" role="img" aria-label="새 메시지" />
              )}
            </button>
          ))}
          {isAdmin && (
            <button type="button" onClick={() => setManaging(true)}>
              <Icon name="key" />
              <span>관리</span>
            </button>
          )}
          <button type="button" className="leave" onClick={onLeave}>
            <Icon name="exit" />
            <span>나가기</span>
          </button>
        </div>
      </footer>
      {choosing && (
        <StatusDialog
          room={room}
          status={self?.status ?? ""}
          online={online}
          onClose={() => setChoosing(false)}
        />
      )}
      {planner && <PersonPlans room={room} person={planner} onClose={() => setPlansOf(null)} />}
      {decorating && (
        <DeskDialog
          room={room}
          desks={desks}
          myId={me.id}
          onGo={(id) => {
            const office = OFFICES.find((o) => o.id === id)!;
            control.walkTo((office.x + 2.5) * TILE, (office.y + 3.7) * TILE);
          }}
          onClose={() => setDecorating(false)}
        />
      )}
      {managing && <AdminDialog myId={me.id} onClose={() => setManaging(false)} />}
    </div>
  );
}
