const two = (n: number) => String(n).padStart(2, "0");
const day = new Intl.DateTimeFormat("ko", { month: "long", day: "numeric", weekday: "short" });
const time = new Intl.DateTimeFormat("ko", { hour: "numeric", minute: "2-digit" });

/** 이 컴퓨터의 시간대로 날짜·시각 입력 칸에 넣을 값 */
export function dateInput(at: number) {
  const d = new Date(at);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}
export function minuteInput(at: number) {
  const d = new Date(at);
  return `${dateInput(at)}T${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** 입력한 값을 시각으로 바꾼다. 하루 종일이면 마지막 날이 끝날 때까지다. 비어 있으면 null. */
export function planTimes(start: string, end: string, allDay: boolean) {
  const from = new Date(allDay ? `${start}T00:00` : start);
  const to = new Date(allDay ? `${end}T00:00` : end);
  if (allDay) to.setDate(to.getDate() + 1);
  const times = { startsAt: from.getTime(), endsAt: to.getTime() };
  return Number.isNaN(times.startsAt) || Number.isNaN(times.endsAt) ? null : times;
}

const midnight = (at: number) => new Date(at).toTimeString().startsWith("00:00:00");

/** 일정의 기간. 자정에서 자정까지면 날짜만 적는다. */
export function period(startsAt: number, endsAt: number) {
  const whole = midnight(startsAt) && midnight(endsAt);
  const [first, last] = [day.format(startsAt), day.format(whole ? endsAt - 1 : endsAt)];
  if (whole) return first === last ? `${first} 하루 종일` : `${first} ~ ${last}`;
  const from = `${first} ${time.format(startsAt)}`;
  return `${from} ~ ${first === last ? "" : `${last} `}${time.format(endsAt)}`;
}
