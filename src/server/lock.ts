import { closeSync, openSync, readFileSync, rmSync, writeSync } from "node:fs";
import { uptime } from "node:os";
import { setTimeout as wait } from "node:timers/promises";

/** 개발 서버가 다시 켜질 때 앞의 프로그램이 정리할 시간을 준다. */
const WAIT_MS = 10_000;
const bootedAt = () => Date.now() - uptime() * 1000;

function running(file: string): boolean {
  const [pid, boot] = readFileSync(file, "utf8").split(" ").map(Number);
  // 컴퓨터를 다시 켰으면 같은 번호의 다른 프로그램일 수 있다.
  if (!pid || Math.abs(boot - bootedAt()) > 60_000) return false;
  try {
    process.kill(pid, 0);
    return pid !== process.pid;
  } catch (error) {
    return (error as { code?: string }).code === "EPERM";
  }
}

/** 내장 PostgreSQL은 두 프로그램이 함께 열면 데이터가 망가지므로 하나만 열게 한다. */
export async function lockData(file: string): Promise<void> {
  const until = Date.now() + WAIT_MS;
  for (;;) {
    try {
      const fd = openSync(file, "wx", 0o600);
      writeSync(fd, `${process.pid} ${Math.round(bootedAt())}`);
      closeSync(fd);
      break;
    } catch (error) {
      if ((error as { code?: string }).code !== "EEXIST") throw error;
      if (!running(file)) rmSync(file, { force: true });
      else if (Date.now() > until)
        throw new Error("같은 데이터를 쓰는 앱이 이미 켜져 있습니다. 켜 둔 것을 먼저 꺼 주세요.");
      else await wait(200);
    }
  }
  process.on("exit", () => rmSync(file, { force: true }));
}
