import { expect, onTestFinished, test } from "vitest";
import { Keys, listenToKeys } from "../src/client/keyboard.ts";
import { idle } from "../src/shared/movement.ts";

function openPage() {
  const page = new EventTarget();
  const keys = new Keys();
  onTestFinished(listenToKeys(keys, page));
  /** Returns whether the browser may still react to the event. */
  const fire = (type: string, details = {}) =>
    page.dispatchEvent(
      Object.assign(new Event(type, { cancelable: true }), details),
    );
  return {
    keys,
    fire,
    press: (code: string, details = {}) =>
      fire("keydown", { code, ...details }),
    release: (code: string, details = {}) =>
      fire("keyup", { code, ...details }),
  };
}

test("letters and arrows lead into the same directions", () => {
  const { keys, press, release } = openPage();
  press("KeyW");
  press("ArrowRight");
  expect(keys.read()).toMatchObject({ ...idle, x: 1, z: -1 });
  press("KeyA");
  release("KeyW");
  expect(keys.read()).toMatchObject(idle);
  release("ArrowRight");
  expect(keys.read()).toEqual({ ...idle, x: -1 });
});

test("a press between two steps is not lost", () => {
  const { keys, press, release } = openPage();
  press("KeyJ");
  release("KeyJ");
  press("Space");
  expect(keys.read()).toMatchObject({ shove: true, jump: true });
  expect(keys.read()).toMatchObject({ shove: false, jump: true });
});

test("a press says when it was, and only once", () => {
  const { keys, press, release } = openPage();
  expect(keys.read().pressedAt).toBeUndefined();
  const before = performance.now();
  press("Space");
  const after = performance.now();
  press("KeyD");
  const { pressedAt = NaN } = keys.read();
  // The first one counts, even if the page only gets to read it later.
  expect(pressedAt).toBeGreaterThanOrEqual(before);
  expect(pressedAt).toBeLessThanOrEqual(after);
  // Keys that are held down repeat themselves.
  press("Space");
  expect(keys.read().pressedAt).toBeUndefined();
  release("Space");
  press("Space");
  expect(keys.read().pressedAt).toBeGreaterThan(pressedAt);
});

test("no key gets stuck when the page loses the focus", () => {
  const { keys, fire, press } = openPage();
  for (const type of ["blur", "visibilitychange"]) {
    press("KeyD");
    press("Space");
    fire(type);
    expect(keys.read()).toEqual(idle);
  }
});

test("releasing one of two shift keys is enough", () => {
  const { keys, press, release } = openPage();
  press("ShiftLeft", { shiftKey: true });
  press("ShiftRight", { shiftKey: true });
  release("ShiftRight", { shiftKey: false });
  keys.read();
  expect(keys.read().shove).toBe(false);
});

test("keys of the game do not scroll, shortcuts still work", () => {
  const { keys, press } = openPage();
  expect(press("ArrowDown")).toBe(false);
  expect(press("KeyR")).toBe(true);
  expect(press("KeyS", { ctrlKey: true })).toBe(true);
  expect(keys.read()).toEqual(idle);
});
