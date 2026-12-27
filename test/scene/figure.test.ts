import { Vector3 } from "three";
import { describe, expect, test, vi } from "vitest";
import { measureAnatomy } from "../../src/client/scene/figures/anatomy.ts";
import {
  type Action,
  actions,
  jumpSeconds,
} from "../../src/client/scene/figures/animation.ts";
import { buildFigure } from "../../src/client/scene/figures/build-figure.ts";
import { figureDesigns } from "../../src/client/scene/figures/cast.ts";
import type { FigureDesign } from "../../src/client/scene/figures/design.ts";
import { expressions } from "../../src/client/scene/figures/face-brush.ts";
import { Figure } from "../../src/client/scene/figures/figure.ts";
import {
  type JointName,
  jointNames,
} from "../../src/client/scene/figures/joints.ts";
import {
  bootBack,
  bootFront,
  bootHeight,
} from "../../src/client/scene/figures/limbs.ts";
import { Baker } from "../../src/client/scene/ink/baker.ts";
import { walkSpeed } from "../../src/shared/movement.ts";

const everyone = Object.entries(figureDesigns);
const sides = ["left", "right"] as const;

/** Every joint of the figure, in the scene. */
function placesOf(figure: Figure): Map<JointName, Vector3> {
  figure.object.updateMatrixWorld(true);
  return new Map(
    jointNames.map((name) => [name, figure.placeOf(name, new Vector3())]),
  );
}

function largestDistance(
  first: Map<JointName, Vector3>,
  second: Map<JointName, Vector3>,
): number {
  return Math.max(
    ...jointNames.map((name) => {
      const [here, there] = [first.get(name), second.get(name)];
      return here && there ? here.distanceTo(there) : Infinity;
    }),
  );
}

function speedFor(action: Action, design: FigureDesign): number {
  if (action === "RUN") return walkSpeed;
  return action === "WALK" ? design.temperament.walk.speed : 0;
}

function start(figure: Figure, design: FigureDesign, action: Action): void {
  figure.speed = speedFor(action, design);
  figure.course = action === "STAGGER" ? Math.PI : 0;
  figure.perform(action);
}

describe.each(everyone)("%s", (_, design) => {
  test("stands with both feet on the ground", () => {
    const { lift } = measureAnatomy(design);
    const batches = new Baker().bake(buildFigure(design));
    const bounds = batches.map(({ geometry }) => {
      geometry.computeBoundingBox();
      return geometry.boundingBox;
    });
    const lowest = Math.min(...bounds.map((box) => box?.min.y ?? 0)) + lift;
    const highest = Math.max(...bounds.map((box) => box?.max.y ?? 0)) + lift;
    // Only the height of the ankle counts, a tilted boot sinks in a little.
    expect(Math.abs(lowest)).toBeLessThan(0.08);
    expect(highest).toBeGreaterThan(2);
  });

  test("needs few draw calls, and every point follows its joints", () => {
    const batches = new Baker().bake(buildFigure(design));
    expect(batches.length).toBeLessThanOrEqual(3);
    for (const { geometry, isJointed } of batches) {
      expect(isJointed).toBe(true);
      const shares = geometry.getAttribute("skinWeight");
      for (let point = 0; point < shares.count; point++) {
        const sum =
          shares.getX(point) +
          shares.getY(point) +
          shares.getZ(point) +
          shares.getW(point);
        if (Math.abs(sum - 1) > 1e-5) expect(sum).toBeCloseTo(1);
      }
    }
  });

  test("is built exactly as it stands", () => {
    const figure = new Figure(design);
    figure.advance(0, true);
    const places = placesOf(figure);
    const { lift, left, right } = measureAnatomy(design);
    for (const [name, { arm, leg }] of [
      ["left", left],
      ["right", right],
    ] as const) {
      for (const [joint, rest] of [
        ["UpperArm", arm.start],
        ["Forearm", arm.middle],
        ["Hand", arm.end],
        ["Thigh", leg.start],
        ["Shin", leg.middle],
        ["Foot", leg.end],
      ] as const) {
        const expected = rest.clone();
        expected.y += lift;
        expected.multiplyScalar(design.size);
        const place = places.get(`${name}${joint}`);
        expect(place?.distanceTo(expected), joint).toBeLessThan(1e-6);
      }
    }
  });

  test("keeps the length of all limbs, whatever it does", () => {
    const figure = new Figure(design);
    for (const action of actions) {
      start(figure, design, action);
      for (let frame = 0; frame < 90; frame++) {
        figure.advance(1 / 45, false);
        const places = placesOf(figure);
        const { x: width, y: height } = figure.rig.root.scale;
        for (const side of sides) {
          for (const [from, to, length] of [
            ["UpperArm", "Forearm", design.armLengths[0]],
            ["Forearm", "Hand", design.armLengths[1]],
            ["Thigh", "Shin", design.legLengths[0]],
            ["Shin", "Foot", design.legLengths[1]],
          ] as const) {
            const start = places.get(`${side}${from}`) ?? new Vector3();
            const way = (places.get(`${side}${to}`) ?? new Vector3())
              .clone()
              .sub(start);
            // A breath makes the whole figure a tiny bit larger.
            way.divide(new Vector3(width, height, width));
            const share = way.length() / design.size / length;
            if (Math.abs(share - 1) > 1e-6) {
              expect.fail(`${action}: ${side}${to} is ${share} as long`);
            }
          }
        }
      }
    }
  });

  test.each(["WALK", "RUN"] as const)("does not slide: %s", (action) => {
    const figure = new Figure(design);
    start(figure, design, action);
    figure.advance(1, false);
    const seconds = 1 / 400;
    const anatomy = measureAnatomy(design);
    const contacts = { left: 0, right: 0 };
    let framesInAir = 0;
    const frames = 600;
    /** Both ends of both soles, as built. */
    const soles = sides.flatMap((side) => {
      const { boot, leg } = anatomy[side];
      return [bootFront, -bootBack].map((edge) => ({
        side,
        rest: new Vector3(0, -bootHeight, edge)
          .multiplyScalar(design.boot.size)
          .applyQuaternion(boot)
          .add(leg.end),
        before: new Vector3(0, Infinity, 0),
        slide: 0,
      }));
    });
    const restOf = figure.rig.skeleton.boneInverses;
    for (let frame = 0; frame < frames; frame++) {
      figure.advance(seconds, false);
      figure.position.z += figure.speed * seconds;
      figure.object.updateMatrixWorld(true);
      let isOnGround = false;
      for (const sole of soles) {
        const { side, rest, before } = sole;
        const name = `${side}Foot` as const;
        const inverse = restOf[jointNames.indexOf(name)];
        if (!inverse) throw new Error("A joint is missing");
        const place = rest
          .clone()
          .applyMatrix4(inverse)
          .applyMatrix4(figure.rig.jointOf(name).matrixWorld);
        expect(place.y).toBeGreaterThan(-0.002);
        if (place.y < 0.001 && before.y < 0.001) {
          isOnGround = true;
          contacts[side]++;
          sole.slide += Math.hypot(place.x - before.x, place.z - before.z);
          // On the whole way from touching down to lifting off, in meters
          expect(sole.slide).toBeLessThan(0.01);
        } else sole.slide = 0;
        before.copy(place);
      }
      if (!isOnGround) framesInAir++;
    }
    expect(contacts.left).toBeGreaterThan(frames / 6);
    expect(contacts.right).toBeGreaterThan(frames / 6);
    // Whoever walks always has a foot on the ground, whoever runs does not.
    if (action === "WALK") expect(framesInAir).toBeLessThan(frames * 0.01);
    else expect(framesInAir).toBeGreaterThan(frames * 0.1);
  });

  test("lifts its feet instead of dragging them when it stops", () => {
    const figure = new Figure(design);
    start(figure, design, "RUN");
    figure.advance(0.7, false);
    start(figure, design, "STAND");
    const ground = bootHeight * design.boot.size * design.size;
    let before = placesOf(figure);
    let dragged = 0;
    for (let frame = 0; frame < 60; frame++) {
      figure.advance(1 / 200, true);
      const after = placesOf(figure);
      for (const side of sides) {
        const [here, there] = [before, after].map((places) =>
          places.get(`${side}Foot`),
        );
        if (!here || !there || there.y > ground + 0.01) continue;
        dragged += Math.hypot(there.x - here.x, there.z - here.z);
      }
      before = after;
    }
    // Both feet together, in meters
    expect(dragged).toBeLessThan(0.12);
  });

  test("changes from everything to everything without a jump", () => {
    for (const from of actions) {
      for (const to of actions) {
        const figure = new Figure(design);
        start(figure, design, from);
        figure.advance(0.31, false);
        start(figure, design, to);
        let before = placesOf(figure);
        const check = (frames: number) => {
          for (let frame = 0; frame < frames; frame++) {
            figure.advance(1 / 2000, false);
            const after = placesOf(figure);
            const distance = largestDistance(before, after);
            if (distance > 0.03) {
              expect.fail(`${from} to ${to}: ${distance} m after ${frame}`);
            }
            before = after;
          }
        };
        check(50);
        // Interrupted in the middle of the change
        start(figure, design, "STAND");
        check(20);
      }
    }
  });

  test("looks the same with 30 and with 144 frames per second", () => {
    const [slow, fast] = [new Figure(design), new Figure(design)];
    const plan: [Action, seconds: number, heading: number][] = [
      ["STAND", 0.5, 0],
      ["WALK", 0.8, 1],
      ["RUN", 0.1, 1.5],
      ["RUN", 0.7, 3],
      ["JUMP", 0.5, -3],
      ["RUN", 0.3, -2],
      ["SHOVE", 0.4, -2],
      ["STAGGER", 0.4, -2],
      ["CHEER", 1.3, 0],
      ["SULK", 0.7, 0],
      ["FALL", 0.7, 0],
      ["STAND", 4.2, 0],
    ];
    for (const [action, seconds, heading] of plan) {
      for (const [figure, pace] of [
        [slow, 30],
        [fast, 144],
      ] as const) {
        start(figure, design, action);
        figure.heading = heading;
        const frames = Math.round(seconds * pace);
        for (let frame = 0; frame < frames; frame++) {
          figure.advance(seconds / frames, false);
        }
      }
      const distance = largestDistance(placesOf(slow), placesOf(fast));
      expect(distance, action).toBeLessThan(0.01);
    }
  });

  test("shows its feelings, and only says so when they change", () => {
    const show = vi.fn();
    const figure = new Figure(design, show);
    for (const action of ["CHEER", "SULK", "STAGGER", "SHOVE"] as const) {
      start(figure, design, action);
      for (let frame = 0; frame < 6; frame++) figure.advance(0.02, false);
    }
    start(figure, design, "STAND");
    figure.advance(1, true);
    expect(show.mock.calls.flat()).toEqual([
      "TRIUMPHANT",
      "SULKING",
      "HIT",
      "STRAINED",
      "CALM",
    ]);
    expect(expressions).toHaveLength(5);
  });
});

test("everyone moves in their own way", () => {
  for (const action of ["WALK", "RUN"] as const) {
    const strides = everyone.map(([, { temperament, size }]) =>
      (temperament[action === "WALK" ? "walk" : "run"].stride * size).toFixed(
        2,
      ),
    );
    expect(new Set(strides).size).toBe(everyone.length);
  }
});

const [firstDesign] = Object.values(figureDesigns);
if (!firstDesign) throw new Error("Nobody is there");

test("a figure breathes, unless everything is calm", () => {
  const figure = new Figure(firstDesign);
  figure.advance(0, false);
  expect(figure.advance(0.1, false)).toBe(true);
  figure.advance(0.1, true);
  expect(figure.advance(0.1, true)).toBe(false);
});

test("a calm figure still shows where it goes and what it does", () => {
  const figure = new Figure(firstDesign);
  figure.advance(0, true);
  figure.position.x = 3;
  expect(figure.advance(0, true)).toBe(true);
  figure.heading = 1;
  expect(figure.advance(0.1, true)).toBe(true);
  // Sooner or later, there is nothing left to draw.
  figure.advance(1, true);
  expect(figure.advance(0.1, true)).toBe(false);
  figure.perform("CHEER");
  expect(figure.advance(0.1, true)).toBe(true);
  figure.advance(10, true);
  expect(figure.advance(0.1, true)).toBe(false);
});

test("a figure turns the shorter way around", () => {
  const figure = new Figure(firstDesign);
  figure.place(new Vector3(), 3);
  figure.advance(0, true);
  figure.heading = -3;
  for (let frame = 0; frame < 30; frame++) {
    figure.advance(1 / 60, true);
    // On the way through the south, the cosine would become positive.
    expect(Math.cos(figure.object.rotation.y)).toBeLessThan(-0.9);
  }
});

test("telling it again what to do changes nothing, unless time is off", () => {
  const figure = new Figure(firstDesign);
  figure.perform("JUMP", 0.1);
  figure.advance(0.1, false);
  figure.perform("JUMP");
  figure.perform("JUMP", 0.24);
  expect(figure.actionSeconds).toBeCloseTo(0.2);
  // Slow computers miss a few frames.
  figure.perform("JUMP", 0.35);
  expect(figure.actionSeconds).toBeCloseTo(0.35);
  // Somebody jumped again before the figure noticed the landing.
  figure.perform("JUMP", 0.02);
  expect(figure.actionSeconds).toBeCloseTo(0.02);
});

test("after a jump, the knees give way", () => {
  const design = figureDesigns.KNARZ;
  const heights = [false, true].map((hasJumped) => {
    const figure = new Figure(design);
    figure.perform(hasJumped ? "JUMP" : "SHOVE");
    figure.advance(jumpSeconds, true);
    figure.perform("STAND");
    figure.advance(0.25, true);
    return placesOf(figure).get("hips")?.y ?? 0;
  });
  expect(heights[1]).toBeLessThan((heights[0] ?? 0) - 0.02);
});
