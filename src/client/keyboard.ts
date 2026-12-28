import type { Input } from "../shared/movement.ts";

// The position of the keys counts, so that WASD also works on a French keyboard.
const directions: Record<string, { x: number; z: number }> = {
  KeyW: { x: 0, z: -1 },
  ArrowUp: { x: 0, z: -1 },
  KeyA: { x: -1, z: 0 },
  ArrowLeft: { x: -1, z: 0 },
  KeyS: { x: 0, z: 1 },
  ArrowDown: { x: 0, z: 1 },
  KeyD: { x: 1, z: 0 },
  ArrowRight: { x: 1, z: 0 },
};
const jumpKeys = ["Space"];
const shiftKeys = ["ShiftLeft", "ShiftRight"];
const shoveKeys = [...shiftKeys, "KeyJ"];
const gameKeys = new Set([
  ...Object.keys(directions),
  ...jumpKeys,
  ...shoveKeys,
]);

/** An input, and when it came about. */
export interface KeyInput extends Input {
  /**
   * When the first new key was pressed, on the clock of the page. Steps are too
   * coarse to say who was faster.
   */
  pressedAt?: number;
}

/** Which keys are down, and what that means in the game. */
export class Keys {
  readonly #down = new Set<string>();
  /** Even a key that was released again already counts for one step. */
  readonly #pressed = new Set<string>();
  #pressedAt: number | undefined;

  press(key: string, now: number): void {
    // A key that is held down repeats itself.
    if (!this.#down.has(key)) {
      this.#pressed.add(key);
      this.#pressedAt ??= now;
    }
    this.#down.add(key);
  }

  release(...keys: string[]): void {
    for (const key of keys) this.#down.delete(key);
  }

  releaseAll(): void {
    this.#down.clear();
    this.#pressed.clear();
    this.#pressedAt = undefined;
  }

  /** What the player wants during the next step. */
  read(): KeyInput {
    const active = new Set([...this.#down, ...this.#pressed]);
    const pressedAt = this.#pressedAt;
    this.#pressed.clear();
    this.#pressedAt = undefined;
    let x = 0;
    let z = 0;
    for (const key of active) {
      x += directions[key]?.x ?? 0;
      z += directions[key]?.z ?? 0;
    }
    return {
      x: Math.sign(x),
      z: Math.sign(z),
      jump: jumpKeys.some((key) => active.has(key)),
      shove: shoveKeys.some((key) => active.has(key)),
      ...(pressedAt !== undefined && { pressedAt }),
    };
  }
}

/** Returns a function that stops listening. */
export function listenToKeys(keys: Keys, page: EventTarget): () => void {
  const stopped = new AbortController();
  const listen = (type: string, react: (event: KeyboardEvent) => void) =>
    page.addEventListener(type, react as EventListener, {
      signal: stopped.signal,
    });
  // With both shift keys down, Windows only reports that one was released.
  const checkShift = (event: KeyboardEvent) => {
    if (!event.shiftKey) keys.release(...shiftKeys);
  };

  listen("keydown", (event) => {
    checkShift(event);
    // Shortcuts belong to the browser. Besides, macOS does not report when a
    // key is released while the command key is down.
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return keys.releaseAll();
    }
    if (!gameKeys.has(event.code)) return;
    // Arrows and space would scroll the page.
    event.preventDefault();
    keys.press(event.code, event.timeStamp);
  });
  listen("keyup", (event) => {
    checkShift(event);
    keys.release(event.code);
  });
  // From now on, nobody reports released keys anymore.
  for (const type of ["blur", "visibilitychange"]) {
    listen(type, () => keys.releaseAll());
  }
  return () => stopped.abort();
}
