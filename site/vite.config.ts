import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { render } from "./render";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  root: here("."),
  // GitHub Pages는 /commu-town/ 아래에서 열린다.
  base: "./",
  // 앱의 그리기 코드가 Phaser에서 쓰는 것은 상수 하나뿐이라 가벼운 것으로 바꾼다.
  resolve: { alias: { phaser: here("phaser-stub.ts") } },
  plugins: [{ name: "content", transformIndexHtml: { order: "pre", handler: render } }],
  build: {
    outDir: here("../docs"),
    // docs에는 컨셉 문서와 시연 GIF도 있다.
    emptyOutDir: false,
    rollupOptions: {
      output: { entryFileNames: "assets/[name].js", assetFileNames: "assets/[name][extname]" },
    },
  },
});
