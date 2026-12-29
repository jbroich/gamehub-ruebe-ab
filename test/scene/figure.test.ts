import { Matrix4, Vector3 } from "three";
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
  jointNumbers,
} from "../../src/client/scene/figures/joints.ts";
import {
  bootBack,
  bootFront,
  bootHeight,
} from "../../src/client/scene/figures/limbs.ts";
import { Baker } from "../../src/client/scene/ink/baker.ts";
import { type Grip, Jointed } from "../../src/client/scene/ink/joints.ts";
import { Part } from "../../src/client/scene/ink/parts.ts";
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

/** Whatever bursts off a head is there all at once. Everything else is not. */
const steadyJoints = jointNames.filter((name) => name !== "burst");

function largestDistance(
  first: Map<JointName, Vector3>,
  second: Map<JointName, Vector3>,
): number {
  return Math.max(
    ...steadyJoints.map((name) => {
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

  test("has no strokes across its face and weaker ones everywhere else", () => {
    const parts: Part[] = [];
    buildFigure(design).traverse((part) => {
      if (part instanceof Part && !part.isDecal) parts.push(part);
    });
    const [skin, ...others] = parts;
    expect(skin?.paint).toBe(design.body.paint);
    expect(skin?.strokes).toBe(0);
    for (const { strokes } of others) {
      expect(strokes).toBeGreaterThan(0);
      expect(strokes).toBeLessThan(1);
    }
  });

  test("needs few draw calls, and every point follows its joints", () => {
    const batches = new Baker().bake(buildFigure(design));
    expect(batches.length).toBeLessThanOrEqual(3);
    const corners = batches.map(({ geometry }) => geometry.index?.count ?? 0);
    // As many as Baron, who needs the most.
    expect(corners.reduce((sum, count) => sum + count, 0) / 3).toBeLessThan(
      32_000,
    );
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

  test("no hand gets from one end to the other within a frame", () => {
    for (const action of ["WALK", "RUN"] as const) {
      const figure = new Figure(design);
      figure.speed = speedFor(action, design);
      figure.perform(action);
      figure.advance(1, false);
      const armLength =
        (design.armLengths[0] + design.armLengths[1]) * design.size;
      let before = placesOf(figure);
      for (let frame = 0; frame < 180; frame++) {
        figure.advance(1 / 60, false);
        const now = placesOf(figure);
        for (const hand of ["leftHand", "rightHand"] as const) {
          const [from, to] = [before.get(hand), now.get(hand)];
          // Otherwise, a runner looks as if the computer was too slow.
          const way = from && to ? from.distanceTo(to) : Infinity;
          expect(way).toBeLessThan(0.62 * armLength);
        }
        before = now;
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

/** Lets a figure do everything and looks at every single frame. */
function watchEverything(
  design: FigureDesign,
  look: (figure: Figure, action: Action) => void,
): void {
  const figure = new Figure(design);
  for (const action of actions) {
    start(figure, design, action);
    // Long enough for all habits and one round of every movement
    for (let frame = 0; frame < 420; frame++) {
      figure.advance(1 / 30, false);
      figure.object.updateMatrixWorld(true);
      look(figure, action);
    }
  }
}

/** Where a point of the surface ends up, just like the graphics card does it. */
function placeOfPoint(
  { rig: { skeleton } }: Figure,
  gripAt: Grip,
  point: Vector3,
): Vector3 {
  const place = new Vector3();
  for (const [joint, share] of gripAt(point)) {
    const [bone, rest] = [skeleton.bones[joint], skeleton.boneInverses[joint]];
    if (!bone || !rest) throw new Error("A joint is missing");
    const moved = point.clone().applyMatrix4(rest);
    place.addScaledVector(moved.applyMatrix4(bone.matrixWorld), share);
  }
  return place;
}

test("the handbag stays in the hand and above the ground", () => {
  const { pendulum, size } = figureDesigns.LOCKE;
  if (!pendulum) throw new Error("There is no handbag");
  const at = new Vector3(...pendulum.at);
  const { arm } = measureAnatomy(figureDesigns.LOCKE).left;
  const toHandle = at.distanceTo(arm.end);
  const down = new Vector3(0, -pendulum.length, 0);
  watchEverything(figureDesigns.LOCKE, (figure, action) => {
    const [bag, hand] = (["pendulum", "leftHand"] as const).map((joint) =>
      figure.placeOf(joint, new Vector3()),
    );
    if (!bag || !hand) throw new Error("A joint is missing");
    // The hand may slide along the handle, but never out of it.
    const distance = bag.distanceTo(hand) / size;
    expect(distance, action).toBeLessThan(toHandle + 0.17);
    const bottom = figure.rig.jointOf("pendulum").localToWorld(down.clone());
    expect(bottom.y, action).toBeGreaterThan(-0.02);
  });
});

test("a handbag that went all the way around does not go back", () => {
  const design = figureDesigns.LOCKE;
  const figure = new Figure(design);
  start(figure, design, "CHEER");
  figure.advance(1.65, false);
  start(figure, design, "STAND");
  const down = new Vector3(0, -1, 0);
  for (let frame = 0; frame < 30; frame++) {
    figure.advance(0.01, false);
    figure.object.updateMatrixWorld(true);
    const bag = figure.rig.jointOf("pendulum");
    const hangs = down.clone().transformDirection(bag.matrixWorld);
    expect(hangs.y).toBeLessThan(-0.9);
  }
});

test("the chain neither breaks nor sinks into the belly", () => {
  const design = figureDesigns.KOLBEN;
  // The chain is the only part of him that hangs on the pendulum.
  const chain = buildFigure(design).children.find(
    (child): child is Jointed =>
      child instanceof Jointed &&
      child.gripAt(new Vector3(0, 1.33, 0.4)).at(-1)?.[0] ===
        jointNumbers.pendulum,
  );
  if (!chain) throw new Error("There is no chain");
  const links = chain.children.slice(0, 17).map(({ position }) => position);
  const pendant = chain.children[17]?.position ?? new Vector3();
  const longest = 0.12 * design.size;
  const toHips = new Matrix4();
  const hipsRest = new Figure(design).rig.skeleton.boneInverses[0];
  watchEverything(design, (figure, action) => {
    const places = links.map((link) =>
      placeOfPoint(figure, chain.gripAt, link),
    );
    places.reduce((before, link) => {
      expect(link.distanceTo(before), action).toBeLessThan(longest);
      return link;
    });
    toHips.copy(figure.rig.jointOf("hips").matrixWorld).invert();
    const place = placeOfPoint(figure, chain.gripAt, pendant);
    const forward = place.applyMatrix4(toHips).z;
    const rest = pendant.clone().applyMatrix4(hipsRest ?? toHips).z;
    expect(forward, action).toBeGreaterThan(rest - 0.02);
  });
});

test("kernels only pop when Kolben is hit, furious or has won", () => {
  const popping = new Set<Action>();
  watchEverything(figureDesigns.KOLBEN, (figure, action) => {
    if (figure.rig.jointOf("burst").scale.x > 0) popping.add(action);
  });
  expect([...popping]).toEqual(["STAGGER", "SHOVE", "SULK", "TRIUMPH"]);
});

test("the leaves of Splitter make room for whatever lies on the head", () => {
  const splitter = figureDesigns.SPLITTER;
  const { at, length } = splitter.crown;
  const topOf = (action: Action) => {
    const figure = new Figure(splitter);
    figure.perform(action);
    figure.advance(2, false);
    figure.object.updateMatrixWorld(true);
    const joint = jointNumbers.crownTip;
    const undone = figure.rig.skeleton.boneInverses[joint];
    const tip = new Vector3(at[0], at[1] + length, at[2]);
    if (undone) tip.applyMatrix4(undone);
    const top = figure.rig.jointOf("crownTip").localToWorld(tip);
    return top.y - figure.placeOf("crown", new Vector3()).y;
  };
  expect(topOf("STAND")).toBeGreaterThan(0.85 * length * splitter.size);
  // Baskets and crates stand at 0.62 of that height.
  expect(topOf("BALANCE")).toBeLessThan(0.4 * length * splitter.size);
  expect(topOf("HOIST")).toBeLessThan(0.4 * length * splitter.size);
});
