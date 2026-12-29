import type { LinkInfo, Me, MemberAccount, NewLink, PendingInvite, Role } from "../shared/auth";
import { CHAT_HISTORY, type ChatHistory, type ChatMessage } from "../shared/chat";
import type { DirectHistory, DirectMessage, Person } from "../shared/direct";
import { NAME_MAX, sameName } from "../shared/config";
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
);`;

export const UUID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i;
export const SESSION_DAYS = 30;
const INVITE_DAYS = 7;
const RESET_DAYS = 1;

const ME = "users.id, users.email, users.name, users.color, users.role";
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

    people: () =>
      db.query<Person>("select id, name, color, role from users where not disabled order by name, id"),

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
