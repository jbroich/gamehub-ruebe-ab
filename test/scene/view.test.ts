import { Vector3 } from "three";
import { describe, expect, test } from "vitest";
import { standingPlaceOn } from "../../src/client/scene/district-scene.ts";
import { type Cover, turnLimits, View } from "../../src/client/scene/view.ts";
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

describe("a picture that is partly covered", () => {
  const phone = 360 / 740;

  /** Where the feet of somebody are who stands on this pad. */
  function findFeet(pad: number, cover: Cover, aspect = phone) {
    const view = new View();
    view.setAspect(aspect);
    view.keepClear(cover);
    view.focusOn(standingPlaceOn(pad));
    view.advance();
    const feet = view.project(standingPlaceOn(pad));
    if (!feet) throw new Error(`Nobody can see pad ${pad}`);
    return feet;
  }

  test("shows every pad above a panel at the bottom", () => {
    for (const pad of pads.keys()) {
      const { y } = findFeet(pad, { left: 0, bottom: 0.5, top: 0 });
      expect(y, `pad ${pad}`).toBeLessThan(0.5);
      expect(y, `pad ${pad}`).toBeGreaterThan(0.1);
    }
  });

  test("moves to the right of a panel on the left", () => {
    const wide = 16 / 9;
    const before = findFeet(5, { left: 0, bottom: 0, top: 0 }, wide);
    const after = findFeet(5, { left: 0.4, bottom: 0, top: 0 }, wide);
    expect(after.x - before.x).toBeCloseTo(0.2);
    expect(after.y).toBeCloseTo(before.y);
  });

  test("keeps the size of everything", () => {
    const measure = (cover: Cover) => {
      const view = new View();
      view.keepClear(cover);
      view.focusOn(standingPlaceOn(5));
      view.advance();
      const [one, other] = [5, 7].map((pad) =>
        view.project(standingPlaceOn(pad)),
      );
      return (other?.x ?? 0) - (one?.x ?? 0);
    };
    const usual = measure({ left: 0, bottom: 0, top: 0 });
    expect(measure({ left: 0.3, bottom: 0.5, top: 0 })).toBeCloseTo(usual);
  });

  test("goes back once nothing covers it anymore", () => {
    const view = new View();
    view.focusOn(standingPlaceOn(5));
    view.keepClear({ left: 0.4, bottom: 0.6, top: 0 });
    view.advance();
    view.keepClear({ left: 0, bottom: 0, top: 0 });
    expect(view.advance()).toBe(true);
    const usual = new View();
    usual.focusOn(standingPlaceOn(5));
    usual.advance();
    const place = standingPlaceOn(8);
    const [after, before] = [view.project(place), usual.project(place)];
    expect(after?.x).toBeCloseTo(before?.x ?? NaN);
    expect(after?.y).toBeCloseTo(before?.y ?? NaN);
  });
});

test("whoever sees only a part of the map can move along it", () => {
  const view = new View();
  view.setAspect(360 / 740);
  view.focusOn(standingPlaceOn(0));
  view.advance();
  view.showOverview();
  view.advance();
  // It starts where the figure is.
  expectVisible(view, standingPlaceOn(0));
  const findSeen = () =>
    [...pads.keys()].filter((pad) => {
      const place = view.project(standingPlaceOn(pad));
      return place && place.x > 0 && place.x < 1;
    });
  const seen = new Set(findSeen());
  expect(seen.size).toBeLessThan(pads.length);
  for (const { least, most } of [turnLimits.sideways]) {
    for (const angle of [least, least / 2, 0, most / 2, most]) {
      view.turn(angle, 0);
      view.advance();
      for (const pad of findSeen()) seen.add(pad);
    }
  }
  expect(seen.size).toBe(pads.length);
});

test("a cut does not glide", () => {
  const view = new View();
  view.focusOn(standingPlaceOn(5));
  view.advance();
  view.focusOn(standingPlaceOn(48));
  view.cut();
  view.advance(0.01);
  expectVisible(view, standingPlaceOn(48));
  expect(view.advance(0.01)).toBe(false);
});

describe("a close-up", () => {
  const place = standingPlaceOn(16);
  const height = 2.6;
  const head = place.clone().setY(place.y + height);

  function comeClose(cover: Cover, aspect = 16 / 9): View {
    const view = new View();
    view.setAspect(aspect);
    view.keepClear(cover);
    view.showCloseUp(place, height);
    view.advance();
    return view;
  }

  test("fills most of the picture with the figure, and leaves it again", () => {
    const view = new View();
    view.focusOn(place);
    view.advance();
    const usual = view.camera.position.clone();
    view.showCloseUp(place, height);
    view.advance(0.05);
    const { position } = view.camera;
    const gliding = position.distanceTo(place);
    expect(gliding).toBeLessThan(usual.distanceTo(place));
    view.advance();
    expect(position.distanceTo(place)).toBeLessThan(gliding / 2);
    view.focusOn(place);
    view.advance();
    expect(position.distanceTo(usual)).toBeLessThan(0.001);
  });

  test.each([
    [{ left: 0, bottom: 0.1, top: 0.18 }, 16 / 9],
    // Small windows have the standings at the top.
    [{ left: 0, bottom: 0, top: 0.36 }, 760 / 640],
    [{ left: 0, bottom: 0, top: 0.32 }, 480 / 800],
  ])(
    "shows the whole figure next to what covers the scene (%#)",
    (cover, aspect) => {
      const view = comeClose(cover, aspect);
      const top = view.project(head)?.y ?? 0;
      const feet = view.project(place)?.y ?? 0;
      expect(top).toBeGreaterThan(cover.top);
      expect(feet).toBeLessThan(1 - cover.bottom);
      expect(feet - top).toBeGreaterThan(0.25);
    },
  );
});
