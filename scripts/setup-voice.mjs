// LiveKit 서버를 공식 릴리스에서 tools/livekit 폴더로 내려받고 체크섬을 확인한다. (Windows x64)
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const VERSION = "1.14.1";
const SHA256 = "e97e314cde8907ed0a99aebca43f569f9e1ddb0a04e995c37bd04c4acf202734";
const FILE = `livekit_${VERSION}_windows_amd64.zip`;
const dir = join(import.meta.dirname, "..", "tools", "livekit");
const exe = join(dir, "livekit-server.exe");

if (process.platform !== "win32" || process.arch !== "x64") {
  console.error("이 스크립트는 Windows x64용입니다. https://docs.livekit.io 를 참고해 설치해 주세요.");
  process.exit(1);
}
if (existsSync(exe)) {
  console.log("이미 설치되어 있습니다.");
  process.exit(0);
}
const url = `https://github.com/livekit/livekit/releases/download/v${VERSION}/${FILE}`;
console.log(`내려받는 중: ${url}`);
const res = await fetch(url);
if (!res.ok) throw new Error(`내려받기 실패: ${res.status}`);
const data = Buffer.from(await res.arrayBuffer());
const actual = createHash("sha256").update(data).digest("hex");
if (actual !== SHA256) throw new Error(`체크섬이 다릅니다: ${actual}`);

mkdirSync(dir, { recursive: true });
const zip = join(dir, FILE);
writeFileSync(zip, data);
execFileSync("C:/Windows/System32/tar.exe", ["-xf", zip, "-C", dir]);
rmSync(zip);
console.log(`체크섬 확인 완료. 설치 위치: ${dir}`);
