import { Track } from "livekit-client";
import { useEffect, useRef } from "react";
import { Face } from "./Face";
import { Icon } from "./Icon";
import type { Member } from "./useMembers";
import { liveTrack, type Voice } from "./useVoice";

export function VideoTrackView({ track, mirror }: { track: Track; mirror: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current!;
    track.attach(el);
    return () => void track.detach(el);
  }, [track]);
  return <video ref={ref} className={mirror ? "mirror" : ""} autoPlay playsInline muted />;
}

export function AudioTrackPlayer({ track }: { track: Track }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const el = ref.current!;
    track.attach(el);
    return () => void track.detach(el);
  }, [track]);
  return <audio ref={ref} autoPlay />;
}

interface TileProps {
  member: Member;
  voice: Voice;
  isSelf: boolean;
}

function Tile({ member, voice, isSelf }: TileProps) {
  const participant = voice.participant(member.id);
  const video = liveTrack(participant, Track.Source.Camera);
  const audio = isSelf ? undefined : liveTrack(participant, Track.Source.Microphone);
  const micOn = participant?.isMicrophoneEnabled ?? false;

  return (
    <li className={participant?.isSpeaking && micOn ? "tile speaking" : "tile"}>
      {video ? (
        <VideoTrackView track={video} mirror={isSelf} />
      ) : (
        <Face color={member.color} />
      )}
      {audio && <AudioTrackPlayer track={audio} />}
      <span className="caption">
        <span className="tile-name">{isSelf ? "나" : member.name}</span>
        {!micOn && <span className="muted">마이크 꺼짐</span>}
      </span>
    </li>
  );
}

interface Props {
  voice: Voice;
  members: Member[];
  selfId: string;
}

/** 지금 대화할 수 있는 사람들. 혼자일 때는 내 카메라가 켜져 있을 때만 보인다. */
export function TalkStrip({ voice, members, selfId }: Props) {
  const others = members.filter((m) => m.id !== selfId && voice.peers.includes(m.id));
  const self = members.find((m) => m.id === selfId);
  if (!self || (others.length === 0 && !voice.cameraOn)) return null;

  return (
    <ul className="talk" aria-label="대화 중인 사람">
      {[self, ...others].map((m) => (
        <Tile key={m.id} member={m} voice={voice} isSelf={m.id === selfId} />
      ))}
    </ul>
  );
}

export function VoiceControls({ voice, online }: { voice: Voice; online: boolean }) {
  const disabled = !online || voice.busy !== null;
  return (
    <>
      <button
        type="button"
        className={voice.micOn ? "on" : ""}
        disabled={disabled}
        onClick={() => voice.toggle("mic")}
      >
        <Icon name="mic" off={!voice.micOn} />
        <span>{voice.micOn ? "마이크 끄기" : "마이크 켜기"}</span>
      </button>
      <button
        type="button"
        className={voice.cameraOn ? "on" : ""}
        disabled={disabled}
        onClick={() => voice.toggle("camera")}
      >
        <Icon name="camera" off={!voice.cameraOn} />
        <span>{voice.cameraOn ? "카메라 끄기" : "카메라 켜기"}</span>
      </button>
      <button
        type="button"
        className={voice.screenOn ? "on" : ""}
        disabled={disabled}
        onClick={() => voice.toggle("screen")}
      >
        <Icon name="screen" />
        <span>{voice.screenOn ? "공유 끝내기" : "화면 공유"}</span>
      </button>
    </>
  );
}

export function VoiceNotice({ voice }: { voice: Voice }) {
  return (
    <div className="voice-notice" role="status">
      {voice.error && <p>{voice.error}</p>}
      {voice.soundBlocked && (
        <button type="button" onClick={voice.unblockSound}>
          소리가 막혀 있습니다. 눌러서 켜기
        </button>
      )}
    </div>
  );
}
