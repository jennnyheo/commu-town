import { paintWallFace } from "../src/client/decorArt";
import { filler } from "../src/client/pixel";
import { startOffice } from "./office";

startOffice(document.querySelector<HTMLElement>(".tour")!);

// 구역을 나누는 벽. 앱의 벽 그림을 그대로 쓴다.
const wall = document.createElement("canvas");
wall.width = wall.height = 16;
paintWallFace(filler(wall.getContext("2d")!), 0, 0, 16);
document.documentElement.style.setProperty("--wall", `url(${wall.toDataURL()})`);

if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
  for (const button of document.querySelectorAll<HTMLButtonElement>(".pause")) {
    const img = button.parentElement!.querySelector("img")!;
    const moving = img.src;
    button.hidden = false;
    button.addEventListener("click", () => {
      const playing = img.src === moving;
      img.src = playing ? img.dataset.still! : moving;
      button.textContent = playing ? "움직이기" : "멈추기";
    });
  }
