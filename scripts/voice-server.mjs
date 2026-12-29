// 개발용 음성·화상 서버를 실행한다.
// 입장(VOICE_PORT)은 이 PC 안에서만 받는다. 소리와 영상이 오가는 UDP(VOICE_UDP_PORT)는 네트워크 주소에도 열어야 한다.
// 마이크를 허용한 브라우저가 127.0.0.1이 아니라 네트워크 주소로 통신하기 때문이다.
// VOICE_PORT를 거쳐 입장하지 않은 쪽은 UDP 포트에 닿아도 대화에 들어올 수 없다.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { VOICE_PORT, VOICE_UDP_PORT } from "../src/server/ports";

// Windows는 setup:voice가 받은 파일을, macOS는 Homebrew(brew install livekit)로 설치한 파일을 쓴다.
const candidates =
  process.platform === "darwin"
    ? ["/opt/homebrew/bin/livekit-server", "/usr/local/bin/livekit-server"]
    : [join(import.meta.dirname, "..", "tools", "livekit", "livekit-server.exe")];
const exe = candidates.find((path) => existsSync(path));

const config = `
port: ${VOICE_PORT}
bind_addresses: ["127.0.0.1"]
rtc:
  # UDP만 쓴다. TCP 포트는 다른 기기에도 열리기 때문에 끈다.
  tcp_port: 0
  udp_port: ${VOICE_UDP_PORT}
  use_external_ip: false
  enable_loopback_candidate: true
keys:
  devkey: metaverse-office-local-development-only
logging:
  level: warn
`;

if (exe) {
  const child = spawn(exe, ["--config-body", config], { stdio: "inherit" });
  child.on("exit", (code) => process.exit(code ?? 1));
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill());
  console.log(`음성·화상 서버 실행 중: ws://127.0.0.1:${VOICE_PORT}`);
} else {
  // 음성 없이도 나머지 기능은 쓸 수 있으므로 다른 서버까지 멈추지 않는다.
  console.log("음성·화상 서버가 없습니다. npm run setup:voice (macOS는 brew install livekit) 로 설치한 뒤 다시 실행해 주세요.");
  setInterval(() => {}, 2 ** 30);
}
