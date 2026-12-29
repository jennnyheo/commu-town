import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { GAME_PORT, VOICE_PORT, WEB_PORT } from "./src/server/ports";

export default defineConfig({
  plugins: [react()],
  build: { chunkSizeWarningLimit: 2000 },
  server: {
    // 이미 쓰이고 있으면 비어 있는 다음 번호로 열린다. 실제 주소는 실행 로그에 나온다.
    port: WEB_PORT,
    // DB 파일이 바뀔 때마다 확인하지 않게 한다.
    watch: { ignored: ["**/data/**", "**/data-dev/**"] },
    // 브라우저는 이 포트 하나만 바라보고, 실시간 서버로 가는 요청은 여기서 넘긴다.
    proxy: {
      "/api": { target: `http://127.0.0.1:${GAME_PORT}` },
      "/realtime": {
        target: `http://127.0.0.1:${GAME_PORT}`,
        ws: true,
        rewrite: (path) => path.replace(/^\/realtime/, ""),
      },
      "/livekit": {
        target: `http://127.0.0.1:${VOICE_PORT}`,
        ws: true,
        rewrite: (path) => path.replace(/^\/livekit/, ""),
      },
    },
  },
  test: { include: ["test/**/*.test.ts"] },
});
