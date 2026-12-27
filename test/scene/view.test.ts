import { Vector3 } from "three";
import { expect, test } from "vitest";
import { standingPlaceOn } from "../../src/client/scene/district-scene.ts";
import { turnLimits, View } from "../../src/client/scene/view.ts";
import { district as pads } from "../../src/shared/map.ts";

function expectVisible(view: View, position: Vector3): void {
  const place = view.project(position);
  for (const value of [place?.x, place?.y]) {
    expect(value).toBeGreaterThan(0);
    expect(value).toBeLessThan(1);
  }
}

test("a close view always shows the pad it is about", () => {
  const view = new View();
  for (const pad of pads.keys()) {
    view.focusOn(standingPlaceOn(pad));
    view.advance();
    expectVisible(view, standingPlaceOn(pad));
  }
});

test.each([16 / 9, 21 / 9, 4 / 3])(
  "the overview shows every pad in the format %f",
  (aspect) => {
    const view = new View();
    view.setAspect(aspect);
    view.advance();
    for (const pad of pads.keys()) expectVisible(view, standingPlaceOn(pad));
  },
);

test("what is behind the camera has no place in the picture", () => {
  const view = new View();
  view.advance();
  const behind = view.camera.position.clone().add(new Vector3(0, 5, 20));
  expect(view.project(behind)).toBeUndefined();
});

test("the camera glides to its goal and then stands still", () => {
  const view = new View();
  view.advance();
  view.focusOn(standingPlaceOn(5));
  expect(view.advance(0.1)).toBe(true);
  for (let step = 0; step < 100; step++) view.advance(0.1);
  expect(view.advance(0.1)).toBe(false);

  const goal = new View();
  goal.focusOn(standingPlaceOn(5));
  goal.advance();
  const { position } = view.camera;
  expect(position.distanceTo(goal.camera.position)).toBeLessThan(0.001);
});

test("the way does not depend on the frame rate", () => {
  const [smooth, slow] = [60, 15].map((framesPerSecond) => {
    const view = new View();
    view.advance();
    view.showOverview();
    view.turn(0.5, 0.1);
    for (let frame = 0; frame < framesPerSecond / 5; frame++) {
      view.advance(1 / framesPerSecond);
    }
    return view.camera.position;
  }) as [Vector3, Vector3];
  expect(smooth.distanceTo(slow)).toBeLessThan(0.01);
});

test("nobody can turn the camera behind the scenery", () => {
  const [far, limit] = [100, 1].map((factor) => {
    const view = new View();
    view.focusOn(standingPlaceOn(5));
    view.turn(
      turnLimits.sideways.most * factor,
      turnLimits.upwards.least * factor,
    );
    view.advance();
    return view.camera.position;
  }) as [Vector3, Vector3];
  expect(far).toEqual(limit);
});

test("lines keep their size compared to the things in every format", () => {
  const view = new View();
  expect(view.lineHeightAt(1440)).toBe(1440);
  view.setAspect(21 / 9);
  expect(view.lineHeightAt(1440)).toBe(1440);
  // Shows a third more from top to bottom, so everything is smaller.
  view.setAspect(4 / 3);
  expect(view.lineHeightAt(1440)).toBeCloseTo(1080);
});
