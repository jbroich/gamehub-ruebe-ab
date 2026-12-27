import { expect, test, vi } from "vitest";
import { Spotlight } from "../../src/client/scene/spotlight.ts";

test("the district draws until the first picture of the minigame is there", () => {
  const spotlight = new Spotlight();
  const district = spotlight.enter("DISTRICT");
  district.show();
  expect(spotlight.front).toBe("DISTRICT");

  const minigame = spotlight.enter("MINIGAME");
  expect(district.mayDraw).toBe(true);
  minigame.show();
  expect(district.mayDraw).toBe(false);
  expect(minigame.mayDraw).toBe(true);
  expect(spotlight.front).toBe("MINIGAME");

  minigame.leave();
  expect(district.mayDraw).toBe(true);
  expect(spotlight.front).toBe("DISTRICT");
});

test("a district that nobody sees waits before it is built", () => {
  const spotlight = new Spotlight();
  const minigame = spotlight.enter("MINIGAME");
  const district = spotlight.enter("DISTRICT");
  expect(minigame.mayBuild).toBe(true);
  expect(district.mayBuild).toBe(false);
  minigame.leave();
  expect(district.mayBuild).toBe(true);
});

test("everybody hears about every change, once", () => {
  const spotlight = new Spotlight();
  const listener = vi.fn();
  const stop = spotlight.subscribe(listener);
  const turn = spotlight.enter("MINIGAME");
  turn.show();
  turn.leave();
  expect(listener).toHaveBeenCalledTimes(3);
  // React closes everything twice during development.
  turn.leave();
  turn.show();
  expect(listener).toHaveBeenCalledTimes(3);
  expect(spotlight.front).toBeUndefined();
  stop();
  spotlight.enter("DISTRICT");
  expect(listener).toHaveBeenCalledTimes(3);
});
