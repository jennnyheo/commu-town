import { useEffect, useState } from "react";
import { Face } from "./Face";
import { Icon } from "./Icon";
import { type Answers, keepAnswers, shouldAsk } from "./meetingRules";
import type { Member } from "./useMembers";
import type { Voice } from "./useVoice";

/** 이만큼 혼자 있으면 선택 창으로 켠 카메라와 마이크를 끈다. 잠깐 멀어진 것은 봐준다. */
const END_AFTER = 5000;

interface Props {
  voice: Voice;
  /** 지금 대화할 수 있는 다른 사람들 */
  near: Member[];
  /** 회의실처럼 안에 있는 사람끼리만 대화하는 곳인지 */
  isPrivate: boolean;
  unread: Record<string, number>;
  onChat: (userId: string) => void;
  onAreaChat: () => void;
}

/** 사람을 만나면 화상으로 할지 채팅으로 할지 묻는다. */
export function Meeting({ voice, near, isPrivate, unread, onChat, onAreaChat }: Props) {
  const [answers, setAnswers] = useState<Answers>({});
  const nearIds = near.map((m) => m.userId).join();
  const inVideo = (m: Member) => voice.participant(m.id)?.isCameraEnabled ?? false;

  useEffect(() => {
    setAnswers((a) => keepAnswers(a, nearIds.split(","), Date.now()));
    if (nearIds) return;
    const timer = setTimeout(() => {
      // 화상을 끝냈으면 곧 다시 만나도 새로 고를 수 있게 한다.
      if (voice.endVideo()) setAnswers({});
    }, END_AFTER);
    return () => clearTimeout(timer);
  }, [nearIds]);

  const answer = () =>
    setAnswers((a) => ({
      ...a,
      ...Object.fromEntries(near.map((m) => [m.userId, { video: inVideo(m), leftAt: null }])),
    }));
  // 이미 화상 중이면 새로 온 사람과도 바로 이어지므로 묻지 않는다.
  useEffect(() => {
    if (voice.cameraOn) answer();
  }, [voice.cameraOn, nearIds]);

  const met = near.filter((m) => shouldAsk(answers[m.userId], inVideo(m)));
  if (voice.cameraOn || met.length === 0) return null;

  const caller = met.find(inVideo);
  const writer = met.find((m) => unread[m.userId]);
  const first = caller ?? writer ?? met[0];
  const others = met.length > 1 ? ` 외 ${met.length - 1}명` : "";
  const choose = (action: () => void) => () => {
    answer();
    action();
  };

  return (
    <section className="meeting" role="status" aria-label="만난 사람과 대화하기">
      <Face color={first.color} />
      <p>
        <strong>
          {first.name} 님{others}
        </strong>
        {caller
          ? "화상 대화를 시작했어요."
          : writer
            ? "읽지 않은 메시지가 있어요."
            : "가까이 있어요. 어떻게 이야기할까요?"}
      </p>
      <div>
        <button
          type="button"
          className="primary"
          disabled={voice.busy !== null}
          onClick={choose(voice.startVideo)}
        >
          <Icon name="camera" />
          {caller ? "화상 참여" : "화상으로"}
        </button>
        {isPrivate && met.length > 1 ? (
          <button type="button" onClick={choose(onAreaChat)}>
            <Icon name="chat" />
            함께 채팅
          </button>
        ) : (
          met.slice(0, 3).map((m) => (
            <button key={m.id} type="button" onClick={choose(() => onChat(m.userId))}>
              <Icon name="chat" />
              {met.length > 1 ? `${m.name} 님과 채팅` : "채팅으로"}
            </button>
          ))
        )}
        <button type="button" className="later" onClick={answer}>
          나중에
        </button>
      </div>
    </section>
  );
}
