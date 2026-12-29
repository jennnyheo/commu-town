import { existsSync } from "node:fs";
import { join } from "node:path";
import express, { type Application } from "express";

/** npm run build로 만든 화면을 보낸다. 개발할 때는 Vite가 대신한다. */
export function mountWeb(app: Application, dir: string) {
  if (!existsSync(join(dir, "index.html")))
    throw new Error("화면 파일이 없습니다. npm run build를 먼저 실행해 주세요.");
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    next();
  });
  // 파일 이름에 내용의 해시가 들어 있어서 바뀌면 이름도 바뀐다.
  app.use("/assets", express.static(join(dir, "assets"), { immutable: true, maxAge: "1y" }));
  app.use(express.static(dir, { cacheControl: false }));
}
