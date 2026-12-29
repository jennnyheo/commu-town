const time = new Intl.DateTimeFormat("ko", { hour: "numeric", minute: "2-digit" });
const dateTime = new Intl.DateTimeFormat("ko", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});
/** 오늘이면 시각만, 아니면 날짜까지 */
export const when = (at: number) =>
  (new Date(at).toDateString() === new Date().toDateString() ? time : dateTime).format(at);
