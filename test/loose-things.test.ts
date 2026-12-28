import { describe, expect, test } from "vitest";
import { findJourneyStep } from "../src/client/minigames/journey.ts";
import {
  collideThings,
  findSlideSpeed,
  isResting,
  moveThing,
  placeOnPath,
  predictPath,
  predictRest,
  throwAt,
  type LooseThing,
  type Material,
} from "../src/shared/minigames/loose-things.ts";
import { Timeline } from "../src/shared/minigames/timeline.ts";
import { stepsPerSecond } from "../src/shared/movement.ts";

const resting: LooseThing = {
  x: 0,
  y: 0,
  z: 0,
  velocityX: 0,
  velocityY: 0,
  velocityZ: 0,
};
const ice: Material = {
  radius: 0.4,
  gravity: 30,
  friction: 2,
  bounce: 0,
  skid: 1,
};
const rubber: Material = { ...ice, gravity: 20, bounce: 0.6, skid: 0.8 };

describe("something loose", () => {
  test.each([0.5, 2, 4, 8])("slides exactly %i meters", (distance) => {
    const pushed = { ...resting, velocityX: findSlideSpeed(distance, ice) };
    const { x, z } = predictRest(pushed, ice);
    expect(x).toBeCloseTo(distance, 1);
    expect(z).toBe(0);
  });

  test("lands where and when it was thrown to", () => {
    const from = { x: -3, y: 1.2, z: 2 };
    for (const steps of [12, 25, 40]) {
      const to = { x: 4, y: 0.7, z: -1 };
      const velocity = throwAt(from, to, steps, rubber.gravity);
      const path = predictPath({ ...from, ...velocity }, rubber, steps);
      const end = path.at(-1);
      expect(path).toHaveLength(steps + 1);
      expect(Math.abs((end?.x ?? 0) - to.x)).toBeLessThan(0.03);
      expect(Math.abs((end?.y ?? 0) - to.y)).toBeLessThan(0.03);
      expect(Math.abs((end?.z ?? 0) - to.z)).toBeLessThan(0.03);
      expect(Math.max(...path.map(({ y }) => y))).toBeGreaterThan(1.2);
    }
  });

  test("bounces lower and lower until it lies still", () => {
    const path = predictPath(
      { ...resting, y: 3, velocityX: 4 },
      rubber,
      8 * stepsPerSecond,
    );
    const peaks = path.filter(
      ({ y }, step) =>
        y > (path[step - 1]?.y ?? Infinity) && y >= (path[step + 1]?.y ?? 0),
    );
    expect(peaks.length).toBeGreaterThan(2);
    peaks.reduce((before, peak) => {
      expect(peak.y).toBeLessThan(before);
      return peak.y;
    }, 3);
    expect(path.every(({ y }) => y >= 0)).toBe(true);
    expect(isResting(path.at(-1) as LooseThing)).toBe(true);
  });

  test("falls where there is no ground, and stays down", () => {
    const isGround = (x: number) => x < 1;
    const pushed = { ...resting, velocityX: 3 };
    expect(predictRest(pushed, ice, isGround).y).toBeLessThan(0);
    const path = predictPath(pushed, ice, 60, isGround);
    expect(path.at(-1)?.y).toBeLessThan(-5);
    expect(path.filter(({ x }) => x < 1).every(({ y }) => y === 0)).toBe(true);
  });

  test("passes its speed on to what it hits", () => {
    const target = { ...resting, x: 2 };
    let things = [{ ...resting, velocityX: 4 }, target];
    for (let step = 0; step < 90; step++) {
      things = collideThings(
        things.map((thing) => moveThing(thing, ice)),
        ice,
        0.9,
      );
      const [one, other] = things;
      expect((other?.x ?? 0) - (one?.x ?? 0)).toBeGreaterThan(0.79);
    }
    const [one, other] = things;
    // The one that hit almost stops, the other one goes on.
    expect(one?.x).toBeLessThan(1.6);
    expect(other?.x).toBeGreaterThan(3);
    expect(things.every(isResting)).toBe(true);
  });

  test("does not get in the way of what already fell", () => {
    const fallen = { ...resting, y: -1 };
    const pushed = { ...resting, velocityX: 1 };
    expect(collideThings([pushed, fallen], ice, 1)).toEqual([pushed, fallen]);
  });

  test("is shown evenly between two steps", () => {
    const path = [resting, { ...resting, x: 2, y: 1 }];
    expect(placeOnPath(path, 0.25)).toEqual({ x: 0.5, y: 0.25, z: 0 });
    expect(placeOnPath(path, -3)).toMatchObject({ x: 0 });
    expect(placeOnPath(path, 7)).toMatchObject({ x: 2 });
  });
});

describe("the timeline", () => {
  const news = new Map([[3, 10]]);
  const count = () =>
    new Timeline(0, (sum, step) => sum + 1 + (news.get(step) ?? 0));

  test("calculates everything once and in order", () => {
    const steps: number[] = [];
    const timeline = new Timeline(0, (state, step) => {
      steps.push(step);
      return state + step;
    });
    expect(timeline.at(4)).toBe(10);
    expect(timeline.at(2.7)).toBe(3);
    expect(timeline.at(-1)).toBe(0);
    expect(steps).toEqual([1, 2, 3, 4]);
  });

  test("late news lead to the same as if they had been known", () => {
    const timeline = count();
    timeline.at(8);
    news.set(5, 100);
    timeline.changeFrom(5);
    expect(timeline.at(4)).toBe(14);
    expect(timeline.at(8)).toBe(count().at(8));
    // Nobody can change how it began.
    timeline.changeFrom(0);
    expect(timeline.at(0)).toBe(0);
  });
});

describe("on its way between two clocks", () => {
  const way = { startsAt: 100, endsAt: 130 };
  const behind = 9;
  const show = (step: number, isFromOwn: boolean, isToOwn: boolean) =>
    findJourneyStep(
      { ...way, isFromOwn, isToOwn },
      { step, seenStep: step - behind },
    );

  test("it leaves and arrives when the figures there see it", () => {
    expect(show(100, true, false)).toBe(100);
    expect(show(130 + behind, true, false)).toBe(130);
    expect(show(100 + behind, false, true)).toBe(100);
    expect(show(130, false, true)).toBe(130);
    // Between two others, everything is in the past.
    expect(show(100 + behind, false, false)).toBe(100);
    expect(show(120, false, false)).toBe(120 - behind);
    expect(show(115, true, true)).toBe(115);
  });

  test("it never jumps or turns around", () => {
    for (const [isFromOwn, isToOwn] of [
      [true, false],
      [false, true],
    ] as const) {
      for (let step = 90; step < 150; step++) {
        const moved =
          show(step + 1, isFromOwn, isToOwn) - show(step, isFromOwn, isToOwn);
        expect(moved).toBeGreaterThan(0.5);
        expect(moved).toBeLessThan(1.6);
      }
    }
  });

  test("a slow connection only makes the journey shorter", () => {
    const journey = { ...way, isFromOwn: false, isToOwn: true };
    const show = (step: number) =>
      findJourneyStep(journey, { step, seenStep: step - 40 });
    expect(show(126)).toBe(100);
    expect(show(130)).toBe(130);
  });
});
