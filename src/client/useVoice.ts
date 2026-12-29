import {
  type LocalParticipant,
  type LocalTrack,
  type Participant,
  Room as MediaRoom,
  RoomEvent,
  Track,
} from "livekit-client";
import { useEffect, useReducer, useRef, useState } from "react";
import type { VoiceGrant } from "../shared/talk";
import type { World } from "./network";

const RETRY_MS = 5000;
/** 쓰는 사람이 없어지면 이만큼 뒤에 연결을 끊는다. */
const IDLE_MS = 10_000;
/** 장치를 켤 때 연결을 기다리는 시간 */
const OPEN_MS = 10_000;

export type Device = "mic" | "camera" | "screen";
export interface Voice {
  /** 지금 대화할 수 있는 사람의 id */
  peers: string[];
  micOn: boolean;
  cameraOn: boolean;
  screenOn: boolean;
  busy: Device | null;
  error: string;
  /** 브라우저가 소리 재생을 막아 사용자의 클릭이 필요한 상태 */
  soundBlocked: boolean;
  participant: (id: string) => Participant | undefined;
  toggle: (device: Device) => void;
  /** 만난 사람과 화상을 시작한다. 카메라와 마이크를 함께 켠다. */
  startVideo: () => void;
  /** startVideo로 켠 것만 끈다. 직접 켠 것은 그대로 둔다. 끈 것이 있으면 true. */
  endVideo: () => boolean;
  unblockSound: () => void;
}

function deviceError(device: Device, error: unknown): string {
  if (device === "screen") {
    if (!navigator.mediaDevices?.getDisplayMedia)
      return "이 브라우저에서는 화면을 공유할 수 없습니다. 컴퓨터에서 https 주소나 localhost로 접속해 주세요.";
    // 고르는 창에서 취소한 것은 오류가 아니다. macOS가 막은 경우도 같은 이름으로 온다.
    if ((error as Error)?.name === "NotAllowedError")
      return /system/i.test((error as Error).message)
        ? "macOS가 화면 공유를 막고 있습니다. 시스템 설정의 화면 기록에서 브라우저를 허용해 주세요."
        : "";
    return "화면을 공유하지 못했습니다. 다시 시도해 주세요.";
  }
  const what = device === "mic" ? "마이크" : "카메라";
  if (!navigator.mediaDevices) return `${what}는 https 주소나 localhost에서만 쓸 수 있습니다.`;
  switch ((error as Error)?.name) {
    case "NotAllowedError":
      return `${what} 사용이 차단되어 있습니다. 주소창의 권한 설정에서 허용해 주세요.`;
    case "NotFoundError":
      return `${what}를 찾지 못했습니다. 연결되어 있는지 확인해 주세요.`;
    case "NotReadableError":
      return `다른 프로그램이 ${what}를 쓰고 있습니다. 종료한 뒤 다시 켜 주세요.`;
    default:
      return `${what}를 켜지 못했습니다. 다시 시도해 주세요.`;
  }
}

/**
 * 음성·화상 서버는 연결된 시간만큼 비용이 들어서, 나나 대화 상대가 장치를 켰을 때만 연결한다.
 * live는 장치를 켠 사람의 id다.
 */
export function useVoice(world: World, live: string[]): Voice {
  /** 연결할 필요가 있는지 알린다. */
  const setWanted = useRef<(wanted: boolean) => void>(() => {});
  /** 연결될 때까지 기다린다. */
  const open = useRef<() => Promise<void>>(async () => {});
  const media = useRef<MediaRoom | null>(null);
  /** startVideo로 켠 장치 */
  const started = useRef(new Set<Device>());
  const [peers, setPeers] = useState<string[]>([]);
  const [busy, setBusy] = useState<Device | null>(null);
  const [error, setError] = useState("");
  const [, refresh] = useReducer((n: number) => n + 1, 0);

  useEffect(() => {
    const room = new MediaRoom({ adaptiveStream: true, dynacast: true });
    media.current = room;
    let closed = false;
    let wanted = false;
    let connecting: Promise<void> | null = null;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let idle: ReturnType<typeof setTimeout> | undefined;
    let allowed = new Set<string>();

    // 내 소리와 영상은 대화 상대만 받을 수 있게 서버에 알리고, 나도 상대 것만 받는다.
    const applyPeers = () => {
      if (room.state !== "connected") return;
      room.localParticipant.setTrackSubscriptionPermissions(
        false,
        [...allowed].map((participantIdentity) => ({ participantIdentity, allowAll: true })),
      );
      for (const p of room.remoteParticipants.values())
        for (const pub of p.trackPublications.values()) pub.setSubscribed(allowed.has(p.identity));
    };
    const updatePeers = (ids: string[]) => {
      if (closed) return;
      allowed = new Set(ids);
      setPeers(ids);
      applyPeers();
    };
    const loadPeers = () =>
      world
        .request<any, string[]>("peers")
        .then(updatePeers)
        .catch((e) => console.error("대화 상대를 불러오지 못했습니다.", e));

    const connectOnce = async () => {
      const grant = await world.request<any, VoiceGrant>("voice-token");
      if (closed) return;
      if (!grant.ok) throw new Error("음성·화상 서버가 설정되지 않았습니다.");
      await room.connect(grant.url ?? `${location.origin}/livekit`, grant.token, {
        autoSubscribe: false,
      });
      if (closed) return void room.disconnect();
      applyPeers();
      refresh();
    };
    const connect = () => {
      if (room.state !== "disconnected") return connecting ?? Promise.resolve();
      connecting ??= connectOnce().finally(() => {
        connecting = null;
      });
      return connecting;
    };
    const keepConnected = () =>
      connect().catch((e) => {
        if (closed) return;
        console.warn("음성·화상 서버에 연결하지 못했습니다. 다시 시도합니다.", e);
        scheduleRetry();
      });
    const scheduleRetry = () => {
      clearTimeout(retry);
      if (!closed && wanted) retry = setTimeout(keepConnected, RETRY_MS);
    };
    setWanted.current = (next) => {
      if (next === wanted) return;
      wanted = next;
      clearTimeout(idle);
      clearTimeout(retry);
      if (wanted) keepConnected();
      else idle = setTimeout(() => room.disconnect(), IDLE_MS);
    };
    open.current = async () => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      const late = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("연결 시간이 지났습니다.")), OPEN_MS);
      });
      await Promise.race([connect(), late]).finally(() => clearTimeout(timer));
    };

    room
      .on(RoomEvent.TrackPublished, applyPeers)
      .on(RoomEvent.Reconnected, applyPeers)
      .on(RoomEvent.Disconnected, () => {
        if (room.state === "disconnected") scheduleRetry();
      });
    for (const event of [
      RoomEvent.ConnectionStateChanged,
      RoomEvent.ParticipantConnected,
      RoomEvent.ParticipantDisconnected,
      RoomEvent.TrackSubscribed,
      RoomEvent.TrackUnsubscribed,
      RoomEvent.TrackMuted,
      RoomEvent.TrackUnmuted,
      RoomEvent.LocalTrackPublished,
      RoomEvent.LocalTrackUnpublished,
      RoomEvent.ActiveSpeakersChanged,
      RoomEvent.AudioPlaybackStatusChanged,
    ] as const)
      room.on(event, refresh);

    const offPeers = world.onMessage("peers", updatePeers);
    const dropped = () => updatePeers([]);
    world.onDrop(dropped);
    world.onReconnect(loadPeers);
    loadPeers();

    return () => {
      closed = true;
      clearTimeout(retry);
      clearTimeout(idle);
      offPeers();
      world.onDrop.remove(dropped);
      world.onReconnect.remove(loadPeers);
      room.removeAllListeners();
      room.disconnect();
      media.current = null;
    };
  }, [world]);

  const local: LocalParticipant | undefined = media.current?.localParticipant;

  const using = Boolean(
    local?.isMicrophoneEnabled || local?.isCameraEnabled || local?.isScreenShareEnabled,
  );
  const wanted = using || busy !== null || peers.some((id) => live.includes(id));
  useEffect(() => setWanted.current(wanted), [world, wanted]);
  useEffect(() => world.send("live", using), [world, using]);

  /** 연결하고 나서 장치를 켠다. 켜지 못한 이유를 돌려준다. */
  async function withConnection(turnOn: (local: LocalParticipant) => Promise<string[]>) {
    if (!local) return;
    setError("");
    try {
      await open.current();
    } catch (e) {
      console.warn(e);
      setError("음성·화상 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.");
      setBusy(null);
      return;
    }
    setError((await turnOn(local)).join(" "));
    setBusy(null);
  }

  function startVideo() {
    if (busy) return;
    setBusy("camera");
    // 카메라가 없어도 목소리로는 이야기할 수 있게 하나씩 켠다.
    return withConnection(async (p) => {
      const problems: string[] = [];
      if (!p.isCameraEnabled)
        await p.setCameraEnabled(true).then(
          () => started.current.add("camera"),
          (e) => problems.push(deviceError("camera", e)),
        );
      if (!p.isMicrophoneEnabled)
        await p.setMicrophoneEnabled(true).then(
          () => started.current.add("mic"),
          (e) => problems.push(deviceError("mic", e)),
        );
      return problems;
    });
  }

  function endVideo() {
    const ended = started.current.size > 0;
    const p = media.current?.localParticipant;
    if (started.current.has("camera")) p?.setCameraEnabled(false).catch(console.warn);
    if (started.current.has("mic")) p?.setMicrophoneEnabled(false).catch(console.warn);
    started.current.clear();
    return ended;
  }

  async function toggle(device: Device) {
    if (!local || busy) return;
    started.current.delete(device);
    setBusy(device);
    let screen: LocalTrack[] = [];
    if (device === "screen" && !local.isScreenShareEnabled) {
      // Safari는 버튼을 누른 직후에만 고르는 창을 띄우므로 연결보다 먼저 묻는다.
      try {
        screen = await local.createScreenTracks({ audio: true });
      } catch (e) {
        console.warn(e);
        setError(deviceError(device, e));
        setBusy(null);
        return;
      }
    }
    await withConnection(async (p) => {
      try {
        if (device === "mic") await p.setMicrophoneEnabled(!p.isMicrophoneEnabled);
        else if (device === "camera") await p.setCameraEnabled(!p.isCameraEnabled);
        else if (screen.length === 0) await p.setScreenShareEnabled(false);
        else for (const track of screen) await p.publishTrack(track);
        return [];
      } catch (e) {
        console.warn(e);
        for (const track of screen) track.stop();
        return [deviceError(device, e)];
      }
    });
    if (media.current?.state !== "connected") for (const track of screen) track.stop();
  }

  return {
    peers,
    micOn: local?.isMicrophoneEnabled ?? false,
    cameraOn: local?.isCameraEnabled ?? false,
    screenOn: local?.isScreenShareEnabled ?? false,
    busy,
    error,
    soundBlocked: media.current ? !media.current.canPlaybackAudio : false,
    participant: (id) =>
      id === world.sessionId ? local : media.current?.remoteParticipants.get(id),
    toggle,
    startVideo,
    endVideo,
    unblockSound: () => void media.current?.startAudio(),
  };
}

/** 켜져 있고 받을 수 있는 트랙만 돌려준다. */
export function liveTrack(p: Participant | undefined, source: Track.Source) {
  const pub = p?.getTrackPublication(source);
  return pub && !pub.isMuted ? pub.track : undefined;
}
