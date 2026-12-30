import { useEffect, useRef, useState } from "react";
import type { Person } from "../shared/direct";
import type { Plan } from "../shared/status";
import { Icon } from "./Icon";
import type { World } from "./network";
import { PlanList } from "./PlanList";

interface Props {
  room: World;
  person: Person;
  onClose: () => void;
}

/** 다른 사람이 공개한 일정 */
export function PersonPlans({ room, person, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => dialog.current!.showModal(), []);
  // 상태가 바뀌면 일정이 시작되거나 끝났을 수 있다.
  useEffect(() => {
    let active = true;
    room
      .request<any, Plan[]>("plans-of", { id: person.id })
      .then((all) => {
        if (!active) return;
        setPlans(all);
        setFailed(false);
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [room, person.id, person.status]);

  return (
    <dialog ref={dialog} className="admin status" aria-labelledby="person-plans" onClose={onClose}>
      <header>
        <h2 id="person-plans">{person.name} 님의 일정</h2>
        <button type="button" className="plain" aria-label="닫기" onClick={() => dialog.current!.close()}>
          <Icon name="close" />
        </button>
      </header>
      {failed && (
        <p className="notice" role="alert">
          일정을 불러오지 못했습니다. 창을 닫았다가 다시 열어 주세요.
        </p>
      )}
      {plans?.length === 0 && <p className="hint">공개한 일정이 없습니다.</p>}
      {plans && <PlanList plans={plans} />}
    </dialog>
  );
}
