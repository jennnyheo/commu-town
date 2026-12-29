import { startOffice } from "./office";

startOffice(document.querySelector<HTMLElement>(".tour")!);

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
