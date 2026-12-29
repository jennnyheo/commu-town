import { Track } from "livekit-client";
import { useState } from "react";
import { AudioTrackPlayer, VideoTrackView } from "./Talk";
import type { Member } from "./useMembers";
import { liveTrack, type Voice } from "./useVoice";

interface Props {
  voice: Voice;
  members: Member[];
  selfId: string;
}

/** 나와 대화 상대가 공유하는 화면. 하나를 크게 볼 수 있다. */
export function ScreenShares({ voice, members, selfId }: Props) {
  const [large, setLarge] = useState<string | null>(null);
  const shares = members
    .filter((m) => m.id === selfId || voice.peers.includes(m.id))
    .flatMap((member) => {
      const participant = voice.participant(member.id);
      const track = liveTrack(participant, Track.Source.ScreenShare);
      const audio = liveTrack(participant, Track.Source.ScreenShareAudio);
      return track ? [{ member, track, audio }] : [];
    });
  if (shares.length === 0) return null;

  return (
    <ul className="screens" aria-label="공유 중인 화면">
      {shares.map(({ member, track, audio }) => {
        const isSelf = member.id === selfId;
        const isLarge = large === member.id;
        return (
          <li key={member.id} className={isLarge ? "large" : ""}>
            <VideoTrackView track={track} mirror={false} />
            {audio && !isSelf && <AudioTrackPlayer track={audio} />}
            <div>
              <span>{isSelf ? "내 화면을 공유하는 중" : `${member.name} 님의 화면`}</span>
              <button type="button" onClick={() => setLarge(isLarge ? null : member.id)}>
                {isLarge ? "작게 보기" : "크게 보기"}
              </button>
              {isSelf && (
                <button type="button" onClick={() => voice.toggle("screen")}>
                  공유 끝내기
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
