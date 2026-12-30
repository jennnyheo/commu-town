import type { Room } from "@colyseus/sdk";
import { expect, test, vi } from "vitest";
import { period, planTimes } from "../src/client/planTime";
import type { WorldRoom } from "../src/server/WorldRoom";
import type { Person } from "../src/shared/direct";
import { cleanPlan, type MyPlans } from "../src/shared/status";
import { account, enter, join, me } from "./server";

const ask = (room: Room<WorldRoom>, type: string, body?: object) => room.request<any, any>(type, body);
const plansOf = (room: Room<WorldRoom>) => room.request<any, MyPlans>("plans");
const HOUR = 3_600_000;

test("직접 고른 상태는 모두에게 보이고, 나갔다 와도 남는다", async () => {
  const mine = await account("상태");
  const other = await join("구경");
  const room = await enter(mine.cookie);
  expect(await ask(room, "status", { status: "focus" })).toEqual({ ok: true });
  await vi.waitFor(() => expect(me(other, room).status).toBe("focus"));
  expect(await ask(room, "status", { status: "sleeping" })).toEqual({ ok: false });

  await ask(room, "status", { status: "vacation" });
  await room.leave();
  const people = await other.request<any, Person[]>("people");
  expect(people.find((p) => p.id === mine.user.id)?.status).toBe("vacation");
  const again = await enter(mine.cookie);
  expect(me(again).status).toBe("vacation");
  expect(await ask(again, "status", { status: null })).toEqual({ ok: true });
  await vi.waitFor(() => expect(me(other, again).status).toBe(""));
});

test("일정이 시작되고 끝나면 상태가 저절로 바뀐다", async () => {
  const room = await join("일정");
  await ask(room, "status", { status: "focus" });
  const now = Date.now();
  const plan = { status: "meeting", title: "주간 회의", open: false, startsAt: now + 1500, endsAt: now + 7000 };
  expect(await ask(room, "plan-add", plan)).toEqual({ ok: true });
  expect((await plansOf(room)).active).toBeNull();
  await vi.waitFor(() => expect(me(room).status).toBe("focus"));
  await vi.waitFor(() => expect(me(room).status).toBe("meeting"), { timeout: 7000 });
  const { plans, active } = await plansOf(room);
  expect(plans[0]).toEqual({ ...plan, id: active, ended: false });
  // 일정 중에 직접 고른 상태는 일정이 끝날 때까지만 쓰고, 끝나면 일정 전 상태로 돌아간다.
  await ask(room, "status", { status: "vacation" });
  await ask(room, "status", { status: "out" });
  await vi.waitFor(() => expect(me(room).status).toBe("out"));
  await vi.waitFor(() => expect(me(room).status).toBe("focus"), { timeout: 12000 });
  // 끝난 일정도 내 목록에는 남는다.
  expect((await plansOf(room)).plans).toEqual([{ ...plan, id: active, ended: true }]);
  // 지난 일정을 지워도 그대로고, 끝난 뒤에 고른 상태는 유지된다.
  await ask(room, "plan-delete", { id: active });
  const mine = async () =>
    (await room.request<any, Person[]>("people")).find((p) => p.id === me(room).userId)?.status;
  expect(await mine()).toBe("focus");
  await ask(room, "status", { status: "out" });
  expect(await mine()).toBe("out");
}, 20000);

test("일정 중에도 직접 바꿀 수 있고, 나중에 등록한 일정이 다시 앞선다", async () => {
  const room = await join("바꿈");
  const now = Date.now();
  const plan = { status: "meeting", title: "", open: true, startsAt: now - HOUR, endsAt: now + HOUR };
  await ask(room, "plan-add", plan);
  await vi.waitFor(() => expect(me(room).status).toBe("meeting"));
  await ask(room, "status", { status: null });
  await vi.waitFor(() => expect(me(room).status).toBe(""));
  expect((await plansOf(room)).active).toBeNull();
  await ask(room, "plan-add", { ...plan, status: "out" });
  await vi.waitFor(() => expect(me(room).status).toBe("out"));
  await ask(room, "plan-delete", { id: (await plansOf(room)).active });
  await vi.waitFor(() => expect(me(room).status).toBe(""));
  // 진행 중인 일정을 지워도 그동안 직접 고른 상태는 남는다.
  await ask(room, "status", { status: "focus" });
  for (const { id } of (await plansOf(room)).plans) await ask(room, "plan-delete", { id });
  await ask(room, "people");
  await new Promise((r) => setTimeout(r, 200));
  expect(me(room).status).toBe("focus");
});

test("비공개 일정은 남이 볼 수도 지울 수도 없고, 잘못된 일정은 거절한다", async () => {
  const [a, b] = [await join("주인"), await join("손님")];
  const now = Date.now();
  const plan = { status: "out", title: "비밀", open: false, startsAt: now, endsAt: now + HOUR };
  await ask(a, "plan-add", plan);
  const { plans } = await plansOf(a);
  expect((await plansOf(b)).plans).toEqual([]);
  expect(JSON.stringify(await ask(b, "people"))).not.toContain("비밀");
  const seen = () => ask(b, "plans-of", { id: me(a).userId });
  expect(await seen()).toEqual([]);
  expect(await ask(b, "plan-open", { id: plans[0].id, open: true })).toEqual({ ok: false });
  expect(await ask(a, "plan-open", { id: plans[0].id, open: true })).toEqual({ ok: true });
  expect(await seen()).toEqual([{ ...plan, id: plans[0].id, open: true, ended: false }]);
  expect(await ask(b, "plan-delete", { id: plans[0].id })).toEqual({ ok: false });
  expect((await plansOf(a)).plans).toHaveLength(1);
  for (const wrong of [null, { ...plan, status: "x" }, { ...plan, endsAt: now - 1 }, { ...plan, startsAt: "1" }])
    expect(cleanPlan(wrong, now)).toBeNull();
  expect(await ask(a, "plan-add", { ...plan, endsAt: plan.startsAt })).toEqual({ ok: false });
});

test("하루 종일 일정은 마지막 날 자정까지다", () => {
  const { startsAt, endsAt } = planTimes("2026-12-31", "2027-01-02", true)!;
  expect([startsAt, endsAt]).toEqual([new Date(2026, 11, 31).getTime(), new Date(2027, 0, 3).getTime()]);
  expect(period(startsAt, endsAt)).toMatch(/12월 31일.*~ 1월 2일/);
  expect(planTimes("", "2027-01-02", true)).toBeNull();
});
