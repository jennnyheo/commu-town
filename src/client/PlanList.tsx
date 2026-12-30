import type { ReactNode } from "react";
import type { Plan } from "../shared/status";
import { period } from "./planTime";
import { StatusTag } from "./StatusTag";

/** 일정 목록. children은 일정마다 오른쪽에 놓을 버튼이다. */
export function PlanList({ plans, children }: { plans: Plan[]; children?: (plan: Plan) => ReactNode }) {
  return (
    <ul className="plans">
      {plans.map((p) => (
        <li key={p.id}>
          <StatusTag status={p.status} />
          <span className="who">
            {p.title && <strong>{p.title}</strong>}
            <span>{period(p.startsAt, p.endsAt)}</span>
          </span>
          {children?.(p)}
        </li>
      ))}
    </ul>
  );
}
