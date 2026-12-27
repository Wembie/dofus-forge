import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from "react";

export const LONG_PRESS_MS = 450;

interface PressState {
  timer?: ReturnType<typeof setTimeout>;
  consumed: boolean;
}

// Keyed by element so a re-render between press and release keeps the state.
const presses = new WeakMap<Element, PressState>();

function stateOf(el: Element): PressState {
  let s = presses.get(el);
  if (!s) presses.set(el, (s = { consumed: false }));
  return s;
}

function cancel(el: Element) {
  const s = presses.get(el);
  if (s?.timer) clearTimeout(s.timer);
  if (s) s.timer = undefined;
}

/**
 * Click pins a piece and right click vetoes it. Touch screens have no right
 * click (iOS never fires contextmenu on a long press), so a long press vetoes
 * there; Android may also fire contextmenu, and whichever comes first wins.
 */
export function pieceGestures(onPin: () => void, onVeto: () => void) {
  const veto = (el: Element) => {
    const s = stateOf(el);
    cancel(el);
    if (s.consumed) return;
    s.consumed = true;
    onVeto();
  };
  return {
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => {
      const el = e.currentTarget;
      const s = stateOf(el);
      s.consumed = false;
      cancel(el);
      if (e.pointerType !== "touch") return;
      s.timer = setTimeout(() => veto(el), LONG_PRESS_MS);
    },
    onPointerUp: (e: ReactPointerEvent<HTMLElement>) => cancel(e.currentTarget),
    onPointerLeave: (e: ReactPointerEvent<HTMLElement>) => cancel(e.currentTarget),
    onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => cancel(e.currentTarget),
    onContextMenu: (e: ReactMouseEvent<HTMLElement>) => {
      e.preventDefault();
      const el = e.currentTarget;
      const s = stateOf(el);
      if (s.timer || s.consumed) {
        // Android's long press: veto once, whether the timer fired first or not.
        if (!s.consumed) veto(el);
        return;
      }
      onVeto();
    },
    onClick: (e: ReactMouseEvent<HTMLElement>) => {
      const s = presses.get(e.currentTarget);
      if (s?.consumed) {
        s.consumed = false;
        return;
      }
      onPin();
    },
  };
}

export function isTouchScreen(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
}
