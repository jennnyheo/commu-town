import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { type MyPlans, type NewPlan, PAST_DAYS, type Plan, type Status, STATUS_NAMES, STATUSES, TITLE_MAX } from "../shared/status";
import { Icon } from "./Icon";
import type { World } from "./network";
import { PlanList } from "./PlanList";
import { StatusTag } from "./StatusTag";
import { dateInput, minuteInput, planTimes } from "./planTime";
import { when } from "./when";

interface Props {
  room: World;
  /** 지금 내 상태. 일정이 시작되면 창을 열어 둔 동안에도 바뀐다. */
  status: string;
  online: boolean;
  onClose: () => void;
}

const HOUR = 3_600_000;

export function StatusDialog({ room, status, online, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mine, setMine] = useState<MyPlans | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [kind, setKind] = useState<Status>("meeting");
  const [title, setTitle] = useState("");
  const [open, setOpen] = useState(true);
  const [allDay, setAllDay] = useState(false);
  const [start, setStart] = useState(() => minuteInput(Date.now()));
  const [end, setEnd] = useState(() => minuteInput(Date.now() + HOUR));

  const load = useCallback(async () => {
    try {
      setMine(await room.request<any, MyPlans>("plans"));
    } catch {
      setError("일정을 불러오지 못했습니다. 창을 닫았다가 다시 열어 주세요.");
    }
  }, [room]);
  useEffect(() => dialog.current!.showModal(), []);
  useEffect(() => void load(), [load, status]);

  /** 됐으면 true */
  async function ask(type: string, body: object, failed: string) {
    setBusy(true);
    setError("");
    const { ok } = await room.request<any, { ok: boolean }>(type, body).catch(() => ({ ok: false }));
    if (ok) await load();
    else setError(failed);
    setBusy(false);
    return ok;
  }

  function wholeDay(on: boolean) {
    if (on === allDay) return;
    setAllDay(on);
    const today = dateInput(Date.now());
    setStart(on ? start.slice(0, 10) || today : minuteInput(Date.now()));
    setEnd(on ? end.slice(0, 10) || today : minuteInput(Date.now() + HOUR));
  }

  /** 끝이 시작보다 앞서지 않게 함께 민다. */
  function moveStart(value: string) {
    setStart(value);
    if (!value || value < end) return;
    setEnd(allDay ? value : minuteInput(new Date(value).getTime() + HOUR));
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    const times = planTimes(start, end, allDay);
    if (!times || times.endsAt <= times.startsAt) return setError("끝나는 때를 시작보다 뒤로 정해 주세요.");
    if (times.endsAt <= Date.now()) return setError("이미 지난 일정은 등록할 수 없습니다.");
    const plan: NewPlan = { status: kind, title, open, ...times };
    if (await ask("plan-add", plan, "일정을 등록하지 못했습니다. 날짜를 확인하고 다시 시도해 주세요."))
      setTitle("");
  }

  const active = mine?.plans.find((p) => p.id === mine.active);
  const coming = mine?.plans.filter((p) => !p.ended) ?? [];
  const past = mine?.plans.filter((p) => p.ended).reverse() ?? [];
  const name = (p: Plan) => p.title || STATUS_NAMES[p.status];
  const type = allDay ? "date" : "datetime-local";

  const remove = (p: Plan) => (
    <button
      type="button"
      aria-label={`${name(p)} 일정 삭제`}
      disabled={busy || !online}
      onClick={() => ask("plan-delete", { id: p.id }, "일정을 지우지 못했습니다. 다시 시도해 주세요.")}
    >
      삭제
    </button>
  );

  return (
    <dialog ref={dialog} className="admin status" aria-labelledby="status-title" onClose={onClose}>
      <header>
        <h2 id="status-title">내 상태</h2>
        <button type="button" className="plain" aria-label="닫기" onClick={() => dialog.current!.close()}>
          <Icon name="close" />
        </button>
      </header>

      <div className="choices" role="group" aria-label="상태 고르기">
        {[null, ...STATUSES].map((s) => (
          <button
            key={s ?? ""}
            type="button"
            aria-pressed={status === (s ?? "")}
            disabled={busy || !online}
            onClick={() => ask("status", { status: s }, "상태를 바꾸지 못했습니다. 다시 시도해 주세요.")}
          >
            <StatusTag status={s ?? ""} />
          </button>
        ))}
      </div>
      <p className="hint">
        {active
          ? `등록한 일정${active.title && ` "${active.title}"`}에 따라 ${when(active.endsAt)}까지 자동으로 표시합니다.`
          : "등록된 일정이 있으면 자동으로 변경됩니다."}
      </p>

      <section>
        <h3>일정 등록</h3>
        <form className="plan-form" onSubmit={add}>
          <label>
            상태
            <select
              value={kind}
              onChange={(e) => {
                const next = e.target.value as Status;
                setKind(next);
                if (next === "vacation") wholeDay(true);
              }}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_NAMES[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="wide">
            제목 (선택)
            <input value={title} maxLength={TITLE_MAX} autoComplete="off" onChange={(e) => setTitle(e.target.value)} />
          </label>
          <label>
            {allDay ? "첫날" : "시작"}
            <input type={type} required value={start} onChange={(e) => moveStart(e.target.value)} />
          </label>
          <label>
            {allDay ? "마지막 날" : "끝"}
            <input type={type} required min={start} value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>
          <label className="check">
            <input type="checkbox" checked={allDay} onChange={(e) => wholeDay(e.target.checked)} />
            하루 종일
          </label>
          <label className="check">
            <input type="checkbox" checked={open} onChange={(e) => setOpen(e.target.checked)} />
            다른 사람에게 공개
          </label>
          <button type="submit" className="primary" disabled={busy || !online}>
            등록
          </button>
        </form>
        <p className="notice" role="alert">
          {error}
        </p>
      </section>

      <section>
        <h3>내 일정</h3>
        <p className="hint">
          {mine && coming.length === 0
            ? "앞으로의 일정이 없습니다."
            : "비공개 일정은 나만 볼 수 있고, 다른 사람에게는 그 시간의 상태만 보입니다."}
        </p>
        <PlanList plans={coming}>
          {(p) => (
            <>
              <button
                type="button"
                aria-label={`${name(p)} 일정 ${p.open ? "비공개로" : "공개로"} 바꾸기`}
                title={p.open ? "비공개로 바꾸기" : "공개로 바꾸기"}
                disabled={busy || !online}
                onClick={() =>
                  ask("plan-open", { id: p.id, open: !p.open }, "공개 설정을 바꾸지 못했습니다. 다시 시도해 주세요.")
                }
              >
                {p.open ? "공개" : "비공개"}
              </button>
              {remove(p)}
            </>
          )}
        </PlanList>
      </section>

      {past.length > 0 && (
        <section className="past">
          <h3>지난 일정</h3>
          <p className="hint">최근 {PAST_DAYS}일 동안 끝난 일정입니다. 나만 볼 수 있습니다.</p>
          <PlanList plans={past}>{remove}</PlanList>
        </section>
      )}
    </dialog>
  );
}
