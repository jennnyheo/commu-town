export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

type Method = "GET" | "POST" | "PATCH" | "DELETE";

export async function api<T = unknown>(method: Method, path: string, body?: object): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body && { "content-type": "application/json" },
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null)
    throw new ApiError(res.status, data?.error ?? "서버에 연결하지 못했습니다. 서버가 켜져 있는지 확인해 주세요.");
  return data as T;
}

export const messageOf = (error: unknown) =>
  error instanceof ApiError ? error.message : "문제가 생겼습니다. 다시 시도해 주세요.";
