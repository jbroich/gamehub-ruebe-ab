import { Vector3 } from "three";
import { expect, test } from "vitest";
import { standingPlaceOn } from "../../src/client/scene/district-scene.ts";
import { figureDesigns } from "../../src/client/scene/figures/cast.ts";
import { Figure } from "../../src/client/scene/figures/figure.ts";
import { hop, hopSecondsBetween } from "../../src/client/scene/figures/hop.ts";
import { district } from "../../src/shared/map.ts";

const from = new Vector3(1, 0.1, 2);
const to = new Vector3(2.65, 0.9, 2);

test("a hop leads from one pad to the other and up in between", () => {
  const figure = new Figure(figureDesigns.SPLITTER);
  const seconds = hopSecondsBetween(from, to);
  expect(hop(figure, from, to, 0)).toBe(false);
  expect(figure.position.distanceTo(from)).toBe(0);
  expect(figure.action).toBe("JUMP");
  expect(figure.heading).toBeCloseTo(Math.PI / 2);

  let highest = -Infinity;
  for (let time = 0; time < seconds; time += 0.01) {
    expect(hop(figure, from, to, time)).toBe(false);
    highest = Math.max(highest, figure.position.y);
    figure.advance(0.01, false);
  }
  expect(highest).toBeGreaterThan(Math.max(from.y, to.y) + 0.2);

  expect(hop(figure, from, to, seconds)).toBe(true);
  expect(figure.position.distanceTo(to)).toBeCloseTo(0);
  expect(figure.action).toBe("STAND");
});

test("figures duck on the pad before they leave it", () => {
  const figure = new Figure(figureDesigns.KNARZ);
  hop(figure, from, to, 0.05);
  expect(figure.position.distanceTo(from)).toBe(0);
  expect(figure.actionSeconds).toBeLessThan(0);
});

test("nobody waits long for a hop, not even for the longest one", () => {
  const durations = district.flatMap(({ next }, pad) =>
    next.map((way) =>
      hopSecondsBetween(standingPlaceOn(pad), standingPlaceOn(way.to)),
    ),
  );
  expect(Math.min(...durations)).toBeGreaterThan(0.4);
  expect(Math.max(...durations)).toBeLessThan(0.8);
});
