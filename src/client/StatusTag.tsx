import { isStatus, ONLINE_COLOR, STATUS_COLORS, STATUS_NAMES } from "../shared/status";
import { hex } from "./color";

/** 상태의 색 점과 이름. 상태가 없으면 online이라고 적는다. */
export function StatusTag({ status, online = "온라인" }: { status: string; online?: string }) {
  const known = isStatus(status);
  return (
    <span className="status-tag">
      <i style={{ background: hex(known ? STATUS_COLORS[status] : ONLINE_COLOR) }} />
      {known ? STATUS_NAMES[status] : online}
    </span>
  );
}
