import { expect, test } from "vitest";
import { type Display, FullScreen } from "../src/client/touch/full-screen.ts";

/** A browser that does what it is told, and remembers it. */
class FakeDisplay implements Display {
  isOn = false;
  isInBackground = false;
  isSideways = false;
  memory: string | null = null;
  readonly #isPhone: boolean;

  constructor({ isPhone = true, memory = null as string | null } = {}) {
    this.#isPhone = isPhone;
    this.memory = memory;
  }

  enter = (): Promise<void> => {
    this.isOn = true;
    return Promise.resolve();
  };
  leave(): Promise<void> {
    this.isOn = false;
    return Promise.resolve();
  }
  isFull = () => this.isOn;
  isTouch = () => this.#isPhone;
  isHidden = () => this.isInBackground;
  lockSideways(): Promise<void> {
    this.isSideways = true;
    return Promise.resolve();
  }
  read = () => this.memory;
  write(value: string): void {
    this.memory = value;
  }
}

test("on a phone, the first tap leads to full screen and on its side", async () => {
  const display = new FakeDisplay();
  new FullScreen(display).tap();
  expect(display.isOn).toBe(true);
  await Promise.resolve();
  expect(display.isSideways).toBe(true);
});

test("with a mouse, only the button does that", () => {
  const display = new FakeDisplay({ isPhone: false });
  const fullScreen = new FullScreen(display);
  fullScreen.tap();
  expect(display.isOn).toBe(false);
  fullScreen.toggle();
  expect(display.isOn).toBe(true);
  fullScreen.toggle();
  expect(display.isOn).toBe(false);
});

test("no tap pulls anybody back who has left with a gesture", () => {
  const display = new FakeDisplay();
  const fullScreen = new FullScreen(display);
  fullScreen.tap();
  fullScreen.notice();
  display.isOn = false;
  fullScreen.notice();
  fullScreen.tap();
  expect(display.isOn).toBe(false);
});

test("whoever was in another app gets it back with the next tap", () => {
  const display = new FakeDisplay();
  const fullScreen = new FullScreen(display);
  fullScreen.tap();
  display.isInBackground = true;
  display.isOn = false;
  fullScreen.notice();
  display.isInBackground = false;
  fullScreen.tap();
  expect(display.isOn).toBe(true);
});

test("switched off once, it stays off the next time, too", () => {
  const display = new FakeDisplay();
  const fullScreen = new FullScreen(display);
  fullScreen.tap();
  fullScreen.toggle();
  expect(display.isOn).toBe(false);
  const nextVisit = new FakeDisplay({ memory: display.memory });
  new FullScreen(nextVisit).tap();
  expect(nextVisit.isOn).toBe(false);
});

test("nothing breaks where the browser does not want to", async () => {
  const display = new FakeDisplay();
  display.enter = () => Promise.reject(new TypeError("Not allowed"));
  const fullScreen = new FullScreen(display);
  fullScreen.tap();
  await Promise.resolve();
  expect(fullScreen.isFull).toBe(false);
  const iphone = Object.assign(new FakeDisplay(), { enter: undefined });
  expect(new FullScreen(iphone as Display).isPossible).toBe(false);
});

test("tells everybody who shows it, until they no longer listen", () => {
  const fullScreen = new FullScreen(new FakeDisplay());
  let calls = 0;
  const stop = fullScreen.subscribe(() => calls++);
  fullScreen.notice();
  stop();
  fullScreen.notice();
  expect(calls).toBe(1);
});
