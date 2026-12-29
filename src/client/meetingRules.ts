/** 헤어지고 이만큼 지나 다시 만나면 새로 묻는다 (ms). */
export const ASK_AGAIN = 60_000;

export interface Answer {
  /** 답할 때 상대가 이미 화상 중이었는지 */
  video: boolean;
  /** 헤어진 시각. 함께 있으면 null */
  leftAt: number | null;
}
export type Answers = Record<string, Answer>;

/** 가까이 있는 사람이 바뀌었을 때 지난 답을 정리한다. 바뀐 것이 없으면 그대로 돌려준다. */
export function keepAnswers(answers: Answers, near: string[], now: number): Answers {
  let changed = false;
  const next: Answers = {};
  for (const [id, answer] of Object.entries(answers)) {
    const together = near.includes(id);
    if (together === (answer.leftAt === null)) {
      next[id] = answer;
      continue;
    }
    changed = true;
    if (!together) next[id] = { ...answer, leftAt: now };
    else if (now - answer.leftAt! < ASK_AGAIN) next[id] = { ...answer, leftAt: null };
  }
  return changed ? next : answers;
}

/** 물어봐야 하는지. 나중에 하기로 했어도 상대가 화상을 시작하면 다시 묻는다. */
export const shouldAsk = (answer: Answer | undefined, video: boolean) =>
  !answer || (video && !answer.video);
