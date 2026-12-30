import type { LinkInfo, Me, MemberAccount, NewLink, PendingInvite, Role } from "../shared/auth";
import { CHAT_HISTORY, type ChatHistory, type ChatMessage } from "../shared/chat";
import type { DirectHistory, DirectMessage, Person } from "../shared/direct";
import { NAME_MAX, sameName } from "../shared/config";
import { MAX_PLANS, type MyPlans, type NewPlan, PAST_DAYS, type Plan, type Status } from "../shared/status";
import type { Db } from "./db";
import { hashToken, newToken } from "./secrets";

const SCHEMA = `
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  password_hash text not null,
  name text not null,
  color smallint not null,
  role text not null check (role in ('admin', 'member')),
  disabled boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists sessions (
  token_hash text primary key,
  user_id uuid not null references users on delete cascade,
  expires_at timestamptz not null
);
create index if not exists sessions_user on sessions (user_id);
-- 가입 초대와 비밀번호 재설정 링크. 쓰면 지워진다.
create table if not exists links (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  role text not null check (role in ('admin', 'member')),
  reset_user uuid references users on delete cascade,
  expires_at timestamptz not null
);
create sequence if not exists chat_id;
create table if not exists messages (
  id bigint primary key,
  user_id uuid references users on delete set null,
  name text not null,
  color smallint not null,
  area text not null,
  body text not null,
  at timestamptz not null
);
create table if not exists direct_messages (
  id bigint primary key,
  sender uuid not null references users on delete cascade,
  receiver uuid not null references users on delete cascade,
  body text not null,
  at timestamptz not null,
  read boolean not null default false
);
create index if not exists direct_pair on direct_messages (least(sender, receiver), greatest(sender, receiver), id);
create index if not exists direct_unread on direct_messages (receiver) where not read;
create table if not exists desks (
  area text primary key,
  user_id uuid not null unique references users on delete cascade,
  decor text not null
);
-- 직접 고른 상태와 고른 시각. 일정이 시작되면 일정이 앞서고, 그 뒤에 다시 고르면 고른 것이 앞선다.
-- 일정 중에 고른 상태는 그 일정 동안만 쓴다(status_temp). 끝나면 일정 전 상태(status_before)로 돌아간다.
alter table users add column if not exists status text;
alter table users add column if not exists status_at timestamptz;
alter table users add column if not exists status_before text;
alter table users add column if not exists status_temp boolean not null default false;
create table if not exists plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users on delete cascade,
  status text not null,
  title text not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  created_at timestamptz not null default now()
);
-- 공개 설정이 생기기 전의 일정은 본인만 보는 것으로 등록했다.
alter table plans add column if not exists open boolean not null default false;
create index if not exists plans_user on plans (user_id, ends_at);`;

export const UUID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i;
export const SESSION_DAYS = 30;
const INVITE_DAYS = 7;
const RESET_DAYS = 1;

const ME = "users.id, users.email, users.name, users.color, users.role";
/** 지금 상태를 정하는 일정을 users에 붙인다. 겹치면 나중에 시작한 것을 쓴다. */
const NOW_PLAN = `left join lateral (
  select p.id, p.status from plans p
  where p.user_id = users.id and p.starts_at <= now() and p.ends_at > now()
    and (status_at is null or greatest(p.starts_at, p.created_at) > status_at)
  order by greatest(p.starts_at, p.created_at) desc limit 1
) plan on true`;
const PLAN = `id, status, title, open, ends_at <= now() as ended,
  (extract(epoch from starts_at) * 1000)::float8 as "startsAt",
  (extract(epoch from ends_at) * 1000)::float8 as "endsAt"`;
const IN_PLAN =
  "exists (select 1 from plans p where p.user_id = users.id and p.starts_at <= now() and p.ends_at > now())";
const NOW_STATUS = "coalesce(plan.status, users.status, '')";
const days = (n: number) => new Date(Date.now() + n * 86_400_000);

export interface NewUser {
  email: string;
  passwordHash: string;
  name: string;
  color: number;
}
export interface DeskRow {
  area: string;
  userId: string;
  name: string;
  decor: string;
}
interface MessageRow {
  id: string | number;
  user_id: string | null;
  name: string;
  color: number;
  area: string;
  body: string;
  at: number;
}

export const isNameTaken = (error: unknown) =>
  isDuplicate(error) && (error as { constraint?: string }).constraint === "users_name";
export const isDuplicate = (error: unknown) => (error as { code?: string })?.code === "23505";

export type Store = Awaited<ReturnType<typeof createStore>>;

/** 이름이 겹치지 않게 한다. 전부터 겹쳐 있던 이름은 먼저 가입한 사람만 두고 뒤에 번호를 붙인다. */
async function makeNamesUnique(db: Db) {
  const users = await db.query<{ id: string; name: string }>(
    "select id, name from users order by created_at, id",
  );
  const used: string[] = [];
  const taken = (name: string) => used.some((u) => sameName(u, name));
  const later = users.filter(({ name }) => taken(name) || !used.push(name));
  for (const { id, name } of later) {
    let free = name;
    for (let n = 2; taken(free); n++)
      free = `${[...name].slice(0, NAME_MAX - 1 - String(n).length).join("")} ${n}`;
    used.push(free);
    await db.query("update users set name = $2 where id = $1", [id, free]);
    console.log(`이름이 겹쳐서 "${name}" 한 명을 "${free}"(으)로 바꿨습니다.`);
  }
  await db.exec("create unique index if not exists users_name on users (lower(name))");
}

export async function createStore(db: Db) {
  await db.exec(SCHEMA);
  await makeNamesUnique(db);
  await db.exec("delete from sessions where expires_at < now(); delete from links where expires_at < now()");

  const one = async <T>(sql: string, params: unknown[]) => (await db.query<T>(sql, params)).at(0);

  async function createLink(role: Role, resetUser: string | null, expiresAt: Date): Promise<NewLink> {
    const token = newToken();
    await db.query(
      "insert into links (token_hash, role, reset_user, expires_at) values ($1, $2, $3, $4)",
      [hashToken(token), role, resetUser, expiresAt],
    );
    return { token, expiresAt: expiresAt.getTime() };
  }

  /** 일정이 끝난 사람은 일정 중에 고른 상태를 버리고 일정 전 상태로 되돌린다. */
  const restore = () =>
    db.query(
      `update users set status = status_before, status_before = null, status_temp = false
       where status_temp and not ${IN_PLAN}`,
    );

  return {
    close: () => db.close(),

    hasUsers: async () => (await db.query("select 1 from users limit 1")).length > 0,

    /** 첫 관리자용 링크. 새로 만들면 앞서 만든 것은 쓸 수 없다. 계정이 없을 때만 부른다. */
    async createSetupLink() {
      await db.query("delete from links");
      return createLink("admin", null, days(INVITE_DAYS));
    },
    createInvite: (role: Role) => createLink(role, null, days(INVITE_DAYS)),
    createReset: (userId: string) => createLink("member", userId, days(RESET_DAYS)),

    async linkInfo(token: string): Promise<LinkInfo | undefined> {
      const row = await one<{ role: Role; reset_user: string | null }>(
        "select role, reset_user from links where token_hash = $1 and expires_at > now()",
        [hashToken(token)],
      );
      return row && (row.reset_user ? { kind: "reset" } : { kind: "invite", role: row.role });
    },
    invites: () =>
      db.query<PendingInvite>(
        `select id, role, (extract(epoch from expires_at) * 1000)::float8 as "expiresAt"
         from links where reset_user is null and expires_at > now() order by expires_at`,
      ),
    deleteInvite: (id: string) =>
      db.query("delete from links where id = $1 and reset_user is null", [id]),

    /**
     * 초대를 쓰고 계정을 만든다. 한 문장이라 초대 하나로 두 명이 가입할 수 없고,
     * 이메일이 겹쳐 실패하면 초대도 그대로 남는다.
     */
    signUp: (token: string, user: NewUser) =>
      one<Me>(
        `with used as (
           delete from links where token_hash = $1 and reset_user is null and expires_at > now()
           returning role
         )
         insert into users (email, password_hash, name, color, role)
         select $2::text, $3::text, $4::text, $5::smallint, role from used
         returning ${ME}`,
        [hashToken(token), user.email, user.passwordHash, user.name, user.color],
      ),

    /** 비밀번호를 바꾸고 모든 기기에서 로그아웃시킨다. */
    resetPassword: (token: string, passwordHash: string) =>
      one<{ id: string }>(
        `with used as (
           delete from links where token_hash = $1 and reset_user is not null and expires_at > now()
           returning reset_user
         ), gone as (
           delete from sessions using used where user_id = reset_user
         )
         update users set password_hash = $2 from used where users.id = reset_user
         returning users.id`,
        [hashToken(token), passwordHash],
      ),

    credentials: (email: string) =>
      one<{ id: string; password_hash: string; disabled: boolean }>(
        "select id, password_hash, disabled from users where email = $1",
        [email],
      ),

    async createSession(userId: string): Promise<string> {
      const token = newToken();
      await db.query("insert into sessions (token_hash, user_id, expires_at) values ($1, $2, $3)", [
        hashToken(token),
        userId,
        days(SESSION_DAYS),
      ]);
      return token;
    },
    deleteSession: (token: string) =>
      db.query("delete from sessions where token_hash = $1", [hashToken(token)]),
    sessionUser: (token: string) =>
      one<Me>(
        `select ${ME} from sessions join users on users.id = user_id
         where token_hash = $1 and expires_at > now() and not disabled`,
        [hashToken(token)],
      ),

    updateProfile: (userId: string, name: string, color: number) =>
      one<Me>(`update users set name = $2, color = $3 where id = $1 returning ${ME}`, [
        userId,
        name,
        color,
      ]),
    members: () =>
      db.query<MemberAccount>(`select ${ME}, disabled from users order by disabled, name, email`),
    async updateMember(userId: string, role: Role | null, disabled: boolean | null) {
      const user = await one<MemberAccount>(
        `update users set role = coalesce($2, role), disabled = coalesce($3, disabled)
         where id = $1 returning ${ME}, disabled`,
        [userId, role, disabled],
      );
      if (user?.disabled) await db.query("delete from sessions where user_id = $1", [userId]);
      return user;
    },

    async people() {
      await restore();
      return db.query<Person>(
        `select users.id, name, color, role, ${NOW_STATUS} as status
         from users ${NOW_PLAN} where not disabled order by name, users.id`,
      );
    },

    async statusOf(userId: string) {
      await restore();
      const row = await one<{ status: string }>(
        `select ${NOW_STATUS} as status from users ${NOW_PLAN} where users.id = $1`,
        [userId],
      );
      return row?.status ?? "";
    },
    /** null이면 상태를 지운다. 진행 중인 일정보다 앞선다. */
    async setStatus(userId: string, status: Status | null) {
      await restore();
      await db.query(
        `update users set status = $2, status_at = now(), status_temp = ${IN_PLAN},
           status_before = case when not ${IN_PLAN} then null when status_temp then status_before else status end
         where id = $1`,
        [userId, status],
      );
    },
    async plans(userId: string): Promise<MyPlans> {
      const plans = await db.query<Plan>(
        `select ${PLAN} from plans
         where user_id = $1 and ends_at > now() - interval '${PAST_DAYS} days' order by starts_at, id`,
        [userId],
      );
      const active = await one<{ id: string | null }>(
        `select plan.id from users ${NOW_PLAN} where users.id = $1`,
        [userId],
      );
      return { plans, active: active?.id ?? null };
    },
    /** 다른 사람에게 보여 줄 일정. 공개한 것 중 끝나지 않은 것만 */
    openPlans: (userId: string) =>
      db.query<Plan>(
        `select ${PLAN} from plans
         where user_id = $1 and open and ends_at > now()
           and exists (select 1 from users where users.id = $1 and not disabled)
         order by starts_at, id`,
        [userId],
      ),
    openPlan: async (userId: string, id: string, open: boolean) =>
      (
        await db.query("update plans set open = $3 where id = $1 and user_id = $2 returning id", [
          id,
          userId,
          open,
        ])
      ).length > 0,
    /** 등록해 둔 일정이 너무 많으면 false. */
    addPlan: async (userId: string, plan: NewPlan) =>
      (
        await db.query(
          `insert into plans (user_id, status, title, starts_at, ends_at, open)
           select $1::uuid, $2::text, $3::text, $4::timestamptz, $5::timestamptz, $6::boolean
           where (select count(*) from plans where user_id = $1::uuid and ends_at > now()) < ${MAX_PLANS}
           returning id`,
          [userId, plan.status, plan.title, new Date(plan.startsAt), new Date(plan.endsAt), plan.open],
        )
      ).length > 0,
    async deletePlan(userId: string, id: string) {
      await restore();
      const gone = await db.query("delete from plans where id = $1 and user_id = $2 returning id", [id, userId]);
      // 진행 중인 일정을 지우면, 그동안 직접 고른 상태는 그대로 둔다.
      await db.query(
        `update users set status_before = null, status_temp = false
         where id = $1 and status_temp and not ${IN_PLAN}`,
        [userId],
      );
      return gone.length > 0;
    },

    /** 이용이 중지된 사람의 자리는 빈자리로 본다. */
    desks: () =>
      db.query<DeskRow>(
        `select area, user_id as "userId", name, decor from desks join users on users.id = user_id
         where not disabled`,
      ),
    /** 빈자리를 갖거나, 이미 자리가 있으면 꾸민 그대로 옮긴다. 남의 자리면 false. */
    async takeDesk(userId: string, area: string, decor: string): Promise<boolean> {
      await db.query(
        "delete from desks using users where users.id = user_id and disabled and area = $1",
        [area],
      );
      try {
        await db.query(
          `insert into desks (area, user_id, decor) values ($1, $2, $3)
           on conflict (user_id) do update set area = excluded.area`,
          [area, userId, decor],
        );
        return true;
      } catch (error) {
        if (isDuplicate(error)) return false;
        throw error;
      }
    },
    saveDesk: async (userId: string, decor: string) =>
      (await db.query("update desks set decor = $2 where user_id = $1 returning area", [userId, decor]))
        .length > 0,
    leaveDesk: (userId: string) => db.query("delete from desks where user_id = $1", [userId]),

    /** 받는 사람이 없거나 이용이 중지되었으면 false. */
    saveDirect: async (m: DirectMessage) =>
      (
        await db.query(
          `insert into direct_messages (id, sender, receiver, body, at)
           select $1::bigint, $2::uuid, id, $4::text, $5::timestamptz
           from users where id = $3::uuid and not disabled returning id`,
          [m.id, m.from, m.to, m.text, new Date(m.at)],
        )
      ).length > 0,
    async directHistory(me: string, other: string, before: number | null): Promise<DirectHistory> {
      const rows = await db.query<DirectMessage>(
        `select id, sender as "from", receiver as "to", body as text,
           (extract(epoch from at) * 1000)::float8 as at
         from direct_messages
         where least(sender, receiver) = least($1::uuid, $2::uuid)
           and greatest(sender, receiver) = greatest($1::uuid, $2::uuid)
           and ($3::bigint is null or id < $3::bigint)
         order by id desc limit $4`,
        [me, other, before, CHAT_HISTORY + 1],
      );
      return {
        more: rows.length > CHAT_HISTORY,
        messages: rows
          .slice(0, CHAT_HISTORY)
          .reverse()
          .map((m) => ({ ...m, id: Number(m.id), at: Math.round(m.at) })),
      };
    },
    readDirect: (me: string, other: string) =>
      db.query(
        "update direct_messages set read = true where receiver = $1 and sender = $2 and not read",
        [me, other],
      ),
    /** 보낸 사람별 읽지 않은 수 */
    async unreadDirect(me: string): Promise<Record<string, number>> {
      const rows = await db.query<{ sender: string; count: number }>(
        `select sender, count(*)::int as count from direct_messages
         where receiver = $1 and not read group by sender`,
        [me],
      );
      return Object.fromEntries(rows.map((r) => [r.sender, r.count]));
    },

    /** 저장하지 않는 구역 채팅도 순서를 맞추려고 같은 번호를 쓴다. */
    nextChatId: async () =>
      Number((await one<{ id: string | number }>("select nextval('chat_id') as id", []))!.id),
    saveMessage: (m: ChatMessage) =>
      db.query(
        `insert into messages (id, user_id, name, color, area, body, at)
         values ($1, $2, $3, $4, $5, $6, $7)`,
        [m.id, m.userId, m.name, m.color, m.area, m.text, new Date(m.at)],
      ),
    deleteMessage: async (id: number) =>
      (await db.query("delete from messages where id = $1 returning id", [id])).length > 0,
    /** before보다 앞선 전체 채팅을 오래된 순서로 돌려준다. */
    async history(before: number | null): Promise<ChatHistory> {
      const rows = await db.query<MessageRow>(
        `select id, user_id, name, color, area, body, (extract(epoch from at) * 1000)::float8 as at
         from messages where $1::bigint is null or id < $1::bigint
         order by id desc limit $2`,
        [before, CHAT_HISTORY + 1],
      );
      return {
        more: rows.length > CHAT_HISTORY,
        messages: rows
          .slice(0, CHAT_HISTORY)
          .reverse()
          .map((r) => ({
            id: Number(r.id),
            from: "",
            userId: r.user_id,
            name: r.name,
            color: r.color,
            scope: "all",
            area: r.area,
            text: r.body,
            at: Math.round(r.at),
          })),
      };
    },
  };
}
