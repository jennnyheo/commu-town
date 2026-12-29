import express, { type Application, type NextFunction, type Request, type Response } from "express";
import {
  cleanEmail,
  cleanProfile,
  type LinkInfo,
  type Me,
  type MeResponse,
  ROLES,
  type Role,
  validPassword,
} from "../shared/auth";
import { checkPassword, hashPassword } from "./secrets";
import { CLEAR_COOKIE, sameOrigin, sessionCookie, sessionToken, userFromCookie } from "./session";
import { isDuplicate, isNameTaken, type Store, UUID } from "./store";
import { WorldRoom } from "./WorldRoom";

const MAX_FAILURES = 10;
const LOCK_MS = 15 * 60_000;

class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const BAD_LINK = "링크가 만료되었거나 이미 사용되었습니다. 관리자에게 새 링크를 요청해 주세요.";
const NAME_TAKEN = "이미 다른 사람이 쓰는 이름입니다. 다른 이름을 입력해 주세요.";
const BAD_PASSWORD = "비밀번호는 8자 이상이어야 합니다.";

/** 같은 이메일로 계속 틀리면 잠시 막는다. */
class LoginLimit {
  private failures = new Map<string, { count: number; until: number }>();

  check(email: string) {
    const entry = this.failures.get(email);
    if (entry && entry.until > Date.now() && entry.count >= MAX_FAILURES)
      throw new ApiError(429, "로그인에 여러 번 실패했습니다. 15분 뒤에 다시 시도해 주세요.");
  }
  fail(email: string) {
    const now = Date.now();
    for (const [key, entry] of this.failures) if (entry.until <= now) this.failures.delete(key);
    const count = (this.failures.get(email)?.count ?? 0) + 1;
    this.failures.set(email, { count, until: now + LOCK_MS });
  }
  clear(email: string) {
    this.failures.delete(email);
  }
}

export function mountApi(app: Application, store: Store) {
  const limit = new LoginLimit();
  const api = express.Router();
  app.use("/api", api);

  api.use((req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    if (!sameOrigin(req.headers.origin, req.headers.host)) throw new ApiError(403, "허용되지 않은 요청입니다.");
    next();
  });
  api.use(express.json({ limit: "10kb" }));

  const body = (req: Request) => (req.body ?? {}) as Record<string, unknown>;
  const token = (req: Request) => {
    const value = body(req).token;
    return typeof value === "string" ? value : "";
  };
  const requireUser = async (req: Request): Promise<Me> => {
    const user = await userFromCookie(store, req.headers.cookie);
    if (!user) throw new ApiError(401, "다시 로그인해 주세요.");
    return user;
  };
  const requireAdmin = async (req: Request): Promise<Me> => {
    const user = await requireUser(req);
    if (user.role !== "admin") throw new ApiError(403, "관리자만 할 수 있습니다.");
    return user;
  };
  const idParam = (req: Request) => {
    const id = String(req.params.id);
    if (!UUID.test(id)) throw new ApiError(404, "찾을 수 없습니다.");
    return id;
  };
  const signIn = async (res: Response, userId: string) =>
    res.setHeader("Set-Cookie", sessionCookie(await store.createSession(userId)));

  api.get("/me", async (req, res) => {
    const user = (await userFromCookie(store, req.headers.cookie)) ?? null;
    const needsSetup = !user && !(await store.hasUsers());
    res.json({ user, needsSetup } satisfies MeResponse);
  });

  api.patch("/me", async (req, res) => {
    const user = await requireUser(req);
    const profile = cleanProfile(body(req).name, body(req).color);
    if (!profile) throw new ApiError(400, "이름을 입력해 주세요.");
    if (WorldRoom.botNamed(profile.name)) throw new ApiError(409, NAME_TAKEN);
    const updated = await store
      .updateProfile(user.id, profile.name, profile.color)
      .catch((error) => {
        throw isNameTaken(error) ? new ApiError(409, NAME_TAKEN) : error;
      });
    WorldRoom.setProfile(user.id, profile.name, profile.color);
    await WorldRoom.refresh();
    res.json(updated);
  });

  api.post("/login", async (req, res) => {
    const email = cleanEmail(body(req).email);
    const { password } = body(req);
    const wrong = new ApiError(401, "이메일이나 비밀번호가 맞지 않습니다.");
    if (!email || !validPassword(password)) throw wrong;
    limit.check(email);
    // 한꺼번에 여러 번 보내도 모두 세도록, 확인하기 전에 먼저 센다. 맞으면 지운다.
    limit.fail(email);
    const found = await store.credentials(email);
    const ok = await checkPassword(password, found?.password_hash);
    if (!ok || !found) throw wrong;
    if (found.disabled) throw new ApiError(403, "이용이 중지된 계정입니다. 관리자에게 문의해 주세요.");
    limit.clear(email);
    await signIn(res, found.id);
    res.json({ ok: true });
  });

  api.post("/logout", async (req, res) => {
    const current = sessionToken(req.headers.cookie);
    if (current) await store.deleteSession(current);
    res.setHeader("Set-Cookie", CLEAR_COOKIE);
    res.json({ ok: true });
  });

  api.post("/link", async (req, res) => {
    const info = await store.linkInfo(token(req));
    if (!info) throw new ApiError(404, BAD_LINK);
    res.json(info satisfies LinkInfo);
  });

  api.post("/signup", async (req, res) => {
    const { password } = body(req);
    const email = cleanEmail(body(req).email);
    const profile = cleanProfile(body(req).name, body(req).color);
    if (!email) throw new ApiError(400, "이메일 주소를 확인해 주세요.");
    if (!profile) throw new ApiError(400, "이름을 입력해 주세요.");
    if (!validPassword(password)) throw new ApiError(400, BAD_PASSWORD);
    if (!(await store.linkInfo(token(req)))) throw new ApiError(404, BAD_LINK);
    if (WorldRoom.botNamed(profile.name)) throw new ApiError(409, NAME_TAKEN);
    const passwordHash = await hashPassword(password);
    const user = await store.signUp(token(req), { email, passwordHash, ...profile }).catch((error) => {
      if (isNameTaken(error)) throw new ApiError(409, NAME_TAKEN);
      if (isDuplicate(error)) throw new ApiError(409, "이미 가입한 이메일입니다. 로그인해 주세요.");
      throw error;
    });
    if (!user) throw new ApiError(404, BAD_LINK);
    await WorldRoom.refresh();
    await signIn(res, user.id);
    res.json({ ok: true });
  });

  api.post("/reset", async (req, res) => {
    const { password } = body(req);
    if (!validPassword(password)) throw new ApiError(400, BAD_PASSWORD);
    if (!(await store.linkInfo(token(req)))) throw new ApiError(404, BAD_LINK);
    const user = await store.resetPassword(token(req), await hashPassword(password));
    if (!user) throw new ApiError(404, BAD_LINK);
    WorldRoom.removeUser(user.id, "비밀번호가 바뀌어 접속을 끊었습니다. 다시 로그인해 주세요.");
    res.json({ ok: true });
  });

  api.get("/admin/members", async (req, res) => {
    await requireAdmin(req);
    res.json({ members: await store.members(), invites: await store.invites() });
  });

  api.post("/admin/invites", async (req, res) => {
    await requireAdmin(req);
    const role = body(req).role as Role;
    if (!ROLES.includes(role)) throw new ApiError(400, "역할을 골라 주세요.");
    res.json(await store.createInvite(role));
  });

  api.delete("/admin/invites/:id", async (req, res) => {
    await requireAdmin(req);
    await store.deleteInvite(idParam(req));
    res.json({ ok: true });
  });

  api.post("/admin/members/:id/reset", async (req, res) => {
    await requireAdmin(req);
    const id = idParam(req);
    if (!(await store.members()).some((m) => m.id === id)) throw new ApiError(404, "찾을 수 없습니다.");
    res.json(await store.createReset(id));
  });

  api.patch("/admin/members/:id", async (req, res) => {
    const admin = await requireAdmin(req);
    const id = idParam(req);
    // 자기 자신을 바꿀 수 없으므로 관리자가 한 명도 없게 되는 일이 없다.
    if (id === admin.id) throw new ApiError(400, "내 역할이나 이용 상태는 바꿀 수 없습니다.");
    const { role = null, disabled = null } = body(req);
    if (role !== null && !ROLES.includes(role as Role)) throw new ApiError(400, "역할을 골라 주세요.");
    if (disabled !== null && typeof disabled !== "boolean") throw new ApiError(400, "잘못된 요청입니다.");
    const member = await store.updateMember(id, role as Role | null, disabled);
    if (!member) throw new ApiError(404, "찾을 수 없습니다.");
    if (member.disabled) WorldRoom.removeUser(id, "관리자가 계정 이용을 중지했습니다.");
    else WorldRoom.setRole(id, member.role);
    await WorldRoom.refresh();
    res.json(member);
  });

  api.use((_req, _res) => {
    throw new ApiError(404, "찾을 수 없습니다.");
  });
  api.use((error: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
    const status = error.status ?? 500;
    if (status >= 500) console.error(error);
    const message =
      error instanceof ApiError ? error.message : status < 500 ? "잘못된 요청입니다." : "서버에 문제가 생겼습니다. 잠시 후 다시 시도해 주세요.";
    res.status(status).json({ error: message });
  });
}
