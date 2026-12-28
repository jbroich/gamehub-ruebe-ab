import { expect, test } from "vitest";
import { scrapMagnetDemo } from "../src/client/minigames/scrap-magnet/demo.ts";
import type { ScrapMagnetDetails } from "../src/shared/minigames/scrap-magnet.ts";

test.each([
  [4, -1],
  [4, 0],
  [4, 2],
  [6, 0],
  [6, 1],
  [6, 4],
])("shows a cube and a catch (%i figures, seen by %i)", (count, own) => {
  const { rules, steer, star, length, captions } = scrapMagnetDemo.start(
    count,
    own,
  );
  let { pawns } = rules;
  for (let step = 1; step <= length; step++) {
    pawns = rules.step(pawns, steer(pawns, step), step);
  }
  const { deliveries, catches } = rules.details as ScrapMagnetDetails;
  const [first] = deliveries;
  const [caught] = catches;
  // Long before the magnet comes.
  expect(first?.step).toBeGreaterThan(45);
  const hunt = captions.find(({ from }) => from > 100);
  expect(first?.step).toBeLessThan(hunt?.from ?? 0);
  expect(caught?.step).toBeGreaterThan((first?.step ?? length) + 20);
  expect(caught?.step).toBeLessThan(length - 60);
  const isFlying = own >= 0 && own < (count < 6 ? 1 : 2);
  expect(star).toBe(isFlying ? own : count < 6 ? 1 : 2);
  expect(length / 30).toBeGreaterThan(7.9);
  for (const { text } of captions) expect(text.length).toBeLessThan(46);
});
