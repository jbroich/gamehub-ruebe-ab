import { useSyncExternalStore } from "react";
import { startVisibleArea } from "./visible-area.ts";

/**
 * Whether the finger is the main way to point at something. Not "hover: none",
 * because many phones claim that they can hover. A laptop that also has a touch
 * screen still counts as one with a keyboard.
 */
const coarse =
  typeof matchMedia === "function"
    ? matchMedia("(pointer: coarse)")
    : undefined;

export function isTouch(): boolean {
  return coarse?.matches ?? false;
}

/** The styles ask for it, too, as `html[data-input="touch"]`. */
function mark(): void {
  document.documentElement.dataset["input"] = isTouch() ? "touch" : "keys";
}

/** Has to be called once, before anything is drawn. */
export function markInput(): void {
  mark();
  startVisibleArea();
  coarse?.addEventListener("change", mark);
}

function subscribe(listener: () => void): () => void {
  coarse?.addEventListener("change", listener);
  return () => coarse?.removeEventListener("change", listener);
}

export function useTouch(): boolean {
  return useSyncExternalStore(subscribe, isTouch, () => false);
}
