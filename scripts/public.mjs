// 이 컴퓨터의 앱을 Cloudflare Tunnel로 인터넷에 공개한다. Ctrl+C로 끝낸다.
import { spawn } from "node:child_process";
import { PUBLIC_PORT } from "../src/server/ports";

const local = `http://127.0.0.1:${PUBLIC_PORT}`;
const children = [];
let closing = false;

function stop(code) {
  if (closing) return;
  closing = true;
  for (const child of children) child.kill();
  setTimeout(() => process.exit(code), 1500);
}
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => stop(0));

function start(command, args, options, onExit) {
  const child = spawn(command, args, options);
  children.push(child);
  child.on("error", (error) => {
    console.error(
      command === "cloudflared" && error.code === "ENOENT"
        ? "cloudflared가 없습니다. macOS는 brew install cloudflared로 설치한 뒤 다시 실행해 주세요."
        : error.message,
    );
    stop(1);
  });
  child.on("exit", () => {
    if (!closing) onExit();
  });
  return child;
}

const production = { ...process.env, NODE_ENV: "production" };
const server = start(
  process.execPath,
  ["--import", "tsx", "src/server/index.ts"],
  { stdio: ["inherit", "inherit", "inherit", "ipc"], env: production },
  () => stop(1),
);
// 주소가 열렸는지로 판단하면 켜 둔 개발 서버를 공개할 수 있어서, 방금 켠 서버의 신호만 믿는다.
await new Promise((resolve) => {
  server.once("message", resolve);
  server.once("exit", resolve);
});
if (server.exitCode !== null) stop(1);

if (!closing) {
  // 공개하는 동안 Mac이 저절로 잠들지 않게 한다. 덮개를 닫으면 잠든다.
  if (process.platform === "darwin")
    start("caffeinate", ["-i", "-w", String(process.pid)], { stdio: "ignore" }, () => {});
  const tunnel = start("cloudflared", ["tunnel", "--no-autoupdate", "--url", local], { stdio: ["ignore", "ignore", "pipe"] }, () => {
    console.error("Cloudflare와 연결이 끊겼습니다. 다시 실행해 주세요. 주소가 바뀝니다.");
    stop(1);
  });
  let log = "";
  let announced = false;
  tunnel.stderr.on("data", (chunk) => {
    const text = String(chunk);
    for (const line of text.split("\n")) if (/ (ERR|FTL) /.test(line)) console.error(line);
    if (announced) return;
    log += text;
    const url = log.match(/https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/)?.[0];
    if (!url) return;
    announced = true;
    console.log(`\n공개 주소: ${url}\n이 창을 닫거나 Ctrl+C를 누르면 공개가 끝납니다. 다시 켜면 주소가 바뀝니다.\n`);
  });
}
