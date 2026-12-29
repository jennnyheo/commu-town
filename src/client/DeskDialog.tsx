import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { NAME_MAX } from "../shared/config";
import {
  clampItem, DECOR_KINDS, DESK, DESK_DEPTH, type Decor, type DecorItem, type DecorKind, decorDepth,
  type Floor, FLOORS, itemWidth, KINDS, MAX_ITEMS, ROOM_DOTS,
} from "../shared/decor";
import { OFFICES } from "../shared/map";
import { paintItem, paintOfficeFloor, paintWallFace, paintWorkbench } from "./decorArt";
import { Icon } from "./Icon";
import type { World } from "./network";
import { PixelArt } from "./PixelArt";
import type { DeskInfo } from "./useDesks";

const SCALE = 4;
const WALL = 16;
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
const zIndex = (depth: number) => Math.round((depth + 5) * 10);

interface Props {
  room: World;
  desks: Map<string, DeskInfo>;
  myId: string;
  onGo: (area: string) => void;
  onClose: () => void;
}

export function DeskDialog({ room, desks, myId, onGo, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mine, desk] = [...desks].find(([, d]) => d.userId === myId) ?? [];
  const [moving, setMoving] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => dialog.current!.showModal(), []);

  async function ask(type: string, body: object | undefined, failed: string) {
    setBusy(true);
    setError("");
    const { ok } = await room.request<any, { ok: boolean }>(type, body).catch(() => ({ ok: false }));
    setBusy(false);
    if (!ok) setError(failed);
    return ok;
  }

  const picking = !desk || moving;
  return (
    <dialog ref={dialog} className="admin desk" aria-labelledby="desk-title" onClose={onClose}>
      <header>
        <h2 id="desk-title">{picking ? "자리 고르기" : "내 자리 꾸미기"}</h2>
        <button type="button" className="plain" aria-label="닫기" onClick={() => dialog.current!.close()}>
          <Icon name="close" />
        </button>
      </header>
      {picking ? (
        <>
          <p className="hint">
            {desk ? "꾸민 것을 그대로 가지고 옮깁니다." : "아래층의 빈자리를 고르면 내 사무실이 됩니다."}
          </p>
          <ul className="offices">
            {OFFICES.map((o) => {
              const owner = desks.get(o.id);
              return (
                <li key={o.id}>
                  <button
                    type="button"
                    disabled={busy || !!owner}
                    onClick={async () => {
                      const ok = await ask("desk-take", { area: o.id }, "자리를 정하지 못했습니다. 다른 자리를 골라 주세요.");
                      if (ok) setMoving(false);
                    }}
                  >
                    <strong>{o.name}</strong>
                    <span>{owner ? (owner.userId === myId ? "지금 내 자리" : owner.name) : "빈자리"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {desk && (
            <button type="button" className="quiet" onClick={() => setMoving(false)}>
              꾸미기로 돌아가기
            </button>
          )}
        </>
      ) : (
        <Editor
          key={mine}
          saved={desk.decor}
          busy={busy}
          onSave={(decor) => ask("desk-save", decor, "저장하지 못했습니다. 다시 시도해 주세요.")}
          onGo={() => {
            onGo(mine!);
            dialog.current!.close();
          }}
          onMove={() => setMoving(true)}
          onLeave={() => {
            if (window.confirm("자리를 비울까요? 꾸민 내용이 모두 지워지고 되돌릴 수 없습니다."))
              ask("desk-leave", undefined, "자리를 비우지 못했습니다. 다시 시도해 주세요.");
          }}
        />
      )}
      <p className="notice" role="alert">
        {error}
      </p>
    </dialog>
  );
}

interface EditorProps {
  saved: Decor;
  busy: boolean;
  onSave: (decor: Decor) => Promise<boolean>;
  onGo: () => void;
  onMove: () => void;
  onLeave: () => void;
}
type Placed = DecorItem & { key: number };

function Editor({ saved, busy, onSave, onGo, onMove, onLeave }: EditorProps) {
  const nextKey = useRef(saved.items.length);
  const [floor, setFloor] = useState<Floor>(saved.floor);
  const [items, setItems] = useState<Placed[]>(() => saved.items.map((item, key) => ({ ...item, key })));
  const [selected, setSelected] = useState<number | null>(null);
  const [changed, setChanged] = useState(false);
  const drag = useRef<{ key: number; dx: number; dy: number } | null>(null);
  const current = items.find((i) => i.key === selected);

  const edit = (next: Placed[]) => {
    setItems(next);
    setChanged(true);
  };
  const patch = (key: number, change: Partial<DecorItem>) =>
    edit(items.map((i) => (i.key === key ? { ...i, ...change } : i)));
  const remove = (key: number) => {
    edit(items.filter((i) => i.key !== key));
    setSelected(null);
  };

  function add(kind: DecorKind) {
    const key = nextKey.current++;
    // 연달아 넣어도 겹치지 않게 조금씩 옆에 놓는다.
    const at = clampItem(20 + ((key * 11) % 42), KINDS[kind].wall ? 0 : KINDS[kind].h > 20 ? 72 : 62);
    edit([...items, { kind, ...at, key, ...(kind === "nameplate" && { text: "이름" }) }]);
    setSelected(key);
  }

  function grab(e: PointerEvent<HTMLButtonElement>, item: Placed) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { key: item.key, dx: e.clientX / SCALE - item.x, dy: e.clientY / SCALE - item.y };
    setSelected(item.key);
  }
  function pull(e: PointerEvent, item: Placed) {
    const d = drag.current;
    if (d?.key !== item.key) return;
    const at = clampItem(e.clientX / SCALE - d.dx, e.clientY / SCALE - d.dy);
    if (at.x !== item.x || at.y !== item.y) patch(item.key, at);
  }
  function nudge(e: KeyboardEvent, item: Placed) {
    const arrow = ARROWS[e.key];
    if (arrow) {
      e.preventDefault();
      const step = e.shiftKey ? 8 : 1;
      patch(item.key, clampItem(item.x + arrow[0] * step, item.y + arrow[1] * step));
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      remove(item.key);
    }
  }

  return (
    <div className="editor">
      <div className="preview" style={{ width: ROOM_DOTS * SCALE, height: (ROOM_DOTS + WALL) * SCALE }}>
        <PixelArt
          w={ROOM_DOTS}
          h={ROOM_DOTS + WALL}
          scale={SCALE}
          id={floor}
          paint={(p) => {
            paintWallFace(p, 0, 0, ROOM_DOTS);
            paintOfficeFloor((color, x, y, w, h) => p(color, x, y + WALL, w, h), floor);
          }}
        />
        <span
          className="bench"
          style={{ left: DESK.x * SCALE, top: (DESK.y + WALL) * SCALE, zIndex: zIndex(DESK_DEPTH) }}
        >
          <PixelArt w={DESK.w} h={DESK.h} scale={SCALE} id="bench" paint={(p) => paintWorkbench(p)} />
        </span>
        {items.map((item) => {
          const w = itemWidth(item);
          const { h, name } = KINDS[item.kind];
          return (
            <button
              key={item.key}
              type="button"
              className="item"
              aria-pressed={item.key === selected}
              aria-label={`${name}, 방향키로 옮기고 Delete로 뺍니다`}
              style={{
                left: Math.round((item.x - w / 2) * SCALE),
                top: (item.y - h + WALL) * SCALE,
                zIndex: zIndex(decorDepth(item)),
              }}
              onPointerDown={(e) => grab(e, item)}
              onPointerMove={(e) => pull(e, item)}
              onPointerUp={() => (drag.current = null)}
              onPointerCancel={() => (drag.current = null)}
              onFocus={() => setSelected(item.key)}
              onKeyDown={(e) => nudge(e, item)}
            >
              <PixelArt w={w} h={h} scale={SCALE} id={`${item.kind}-${w}`} paint={(p) => paintItem(p, item.kind, w)} />
              {item.text && <span className="plate-text">{item.text}</span>}
            </button>
          );
        })}
      </div>

      <div className="palette">
        <fieldset className="floors">
          <legend>바닥</legend>
          {(Object.keys(FLOORS) as Floor[]).map((f) => (
            <label key={f}>
              <input
                type="radio"
                name="floor"
                checked={floor === f}
                onChange={() => {
                  setFloor(f);
                  setChanged(true);
                }}
              />
              {FLOORS[f]}
            </label>
          ))}
        </fieldset>
        <h3>
          스티커 <small>{items.length}/{MAX_ITEMS}</small>
        </h3>
        <div className="kinds">
          {DECOR_KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              title={KINDS[kind].name}
              aria-label={`${KINDS[kind].name} 놓기`}
              disabled={items.length >= MAX_ITEMS}
              onClick={() => add(kind)}
            >
              <PixelArt
                w={KINDS[kind].w}
                h={KINDS[kind].h}
                scale={KINDS[kind].w > 20 ? 1 : KINDS[kind].h > 20 ? 1.5 : 2}
                id={kind}
                paint={(p) => paintItem(p, kind)}
              />
            </button>
          ))}
        </div>
        <div className="chosen">
          {current ? (
            <>
              <strong>{KINDS[current.kind].name}</strong>
              {current.kind === "nameplate" && (
                <input
                  aria-label="명패에 쓸 글"
                  maxLength={NAME_MAX}
                  value={current.text ?? ""}
                  onChange={(e) => patch(current.key, { text: e.target.value })}
                />
              )}
              <button type="button" onClick={() => remove(current.key)}>
                빼기
              </button>
            </>
          ) : (
            <span className="hint">스티커를 누르면 방에 놓입니다. 끌어서 옮기세요.</span>
          )}
        </div>
      </div>

      <div className="editor-actions">
        <button
          type="button"
          className="primary"
          disabled={busy || !changed}
          onClick={async () => {
            if (await onSave({ floor, items: items.map(({ key: _, ...item }) => item) })) setChanged(false);
          }}
        >
          {changed ? "저장" : "저장됨"}
        </button>
        <button type="button" className="quiet" disabled={changed} onClick={onGo}>
          내 자리로 가기
        </button>
        <button type="button" className="quiet" disabled={changed} onClick={onMove}>
          다른 자리로 옮기기
        </button>
        <button type="button" className="quiet danger" disabled={busy} onClick={onLeave}>
          자리 비우기
        </button>
      </div>
    </div>
  );
}
