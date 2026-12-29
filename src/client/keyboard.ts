// event.code를 쓰므로 한글 입력 상태에서도 WASD가 동작한다.
const KEYS: Record<string, [number, number]> = {
  ArrowUp: [0, -1],
  KeyW: [0, -1],
  ArrowDown: [0, 1],
  KeyS: [0, 1],
  ArrowLeft: [-1, 0],
  KeyA: [-1, 0],
  ArrowRight: [1, 0],
  KeyD: [1, 0],
};

const isTyping = (target: EventTarget | null) =>
  // 창을 띄워 둔 동안에는 방향키로 아바타가 움직이지 않는다.
  document.querySelector("dialog[open]") !== null ||
  (target instanceof HTMLElement &&
  (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)));

export class MoveKeys {
  private held = new Set<string>();
  private abort = new AbortController();

  constructor() {
    const { signal } = this.abort;
    window.addEventListener(
      "keydown",
      (e) => {
        if (!KEYS[e.code] || isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
        e.preventDefault();
        this.held.add(e.code);
      },
      { signal },
    );
    window.addEventListener("keyup", (e) => this.held.delete(e.code), { signal });
    window.addEventListener("blur", () => this.held.clear(), { signal });
  }

  /** 길이가 1 이하인 이동 방향 */
  vector() {
    let x = 0;
    let y = 0;
    for (const code of this.held) {
      x += KEYS[code][0];
      y += KEYS[code][1];
    }
    x = Math.sign(x);
    y = Math.sign(y);
    const scale = x && y ? Math.SQRT1_2 : 1;
    return { x: x * scale, y: y * scale };
  }

  destroy() {
    this.abort.abort();
  }
}
