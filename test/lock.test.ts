import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir, uptime } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { lockData } from "../src/server/lock";

test("데이터는 한 프로그램만 열고, 꺼진 프로그램이 남긴 잠금은 무시한다", async () => {
  const dir = mkdtempSync(join(tmpdir(), "office-lock-"));
  const file = join(dir, "pg.lock");
  const other = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"]);
  writeFileSync(file, `${other.pid} ${Date.now() - uptime() * 1000}`);
  let opened = false;
  const opening = lockData(file).then(() => (opened = true));
  await new Promise((r) => setTimeout(r, 600));
  expect(opened).toBe(false);
  other.kill();
  await opening;
  expect(existsSync(file)).toBe(true);
  rmSync(dir, { recursive: true });
});
