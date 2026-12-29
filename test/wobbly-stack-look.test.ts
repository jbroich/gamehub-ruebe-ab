import { describe, expect, test } from "vitest";
import type { Moment } from "../src/client/minigames/moment.ts";
import { wobblyStack } from "../src/client/minigames/wobbly-stack/wobbly-stack.ts";
import {
  findCurrentRisk,
  findDownfall,
  findPull,
  sagAt,
  viewStack,
} from "../src/client/minigames/wobbly-stack/stack-view.ts";
import { describeCollapse } from "../src/client/minigames/wobbly-stack/news.ts";
import { plungeInto } from "../src/client/minigames/toppling.ts";
import {
  Course,
  createDuelists,
  pullLock,
  wobblyStack as rules,
  type Pull,
  type WobblyStackDetails,
} from "../src/shared/minigames/wobbly-stack.ts";
import { range } from "./duel.ts";

const names = ["Mia", "Jonas"];

/** Mia pulls the one above, and Jonas the only other one that holds it. */
const tipping: WobblyStackDetails = {
  stacks: [{ missing: [], beginner: 0 }],
  pulls: [
    { step: 20, slot: 10 },
    { step: 60, slot: 9 },
  ],
};
/** Everything rests on the lowest board, and Jonas takes the best barrel. */
const snapping: WobblyStackDetails = {
  stacks: [{ missing: [8], beginner: 1 }],
  pulls: [{ step: 20, slot: 1 }],
};

function at(step: number, changes: Partial<Moment> = {}): Moment {
  return {
    phase: "PLAYING",
    startsIn: 0,
    step,
    seenStep: step,
    pawns: createDuelists(),
    winners: [],
    ...changes,
  };
}

describe("what everybody reads", () => {
  const round = wobblyStack.start(tipping, 2);
  const course = new Course(tipping);
  const cardsAt = (step: number) =>
    names.map((_, position) => round.describePawn(position, at(step)));

  test("whose turn it is, and how it stands", () => {
    expect(round.tellNews?.(at(5), names)).toBe("Mia ist dran.");
    expect(cardsAt(5)).toEqual(["ist dran", "schaut zu"]);
    expect(round.readMeter(at(9))).toEqual({
      value: "0:0",
      caption: "2 Punkte gewinnen",
    });
    expect(cardsAt(22)[0]).toBe("zieht");
    expect(round.tellNews?.(at(22), names)).toBe("");
    expect(round.tellNews?.(at(45), names)).toBe("Jonas ist dran.");
  });

  test("whose fault it was", () => {
    // The point and the eggs do not always go to different ones.
    const isOnWinner = course.at(100).collapse?.side === -1;
    expect(cardsAt(100)).toEqual(
      isOnWinner
        ? ["trotzdem voll Ei", "ist schuld"]
        : ["ist fein raus", "ist voll Ei"],
    );
    expect(round.readMeter(at(100)).value).toBe("1:0");
    expect(round.readScore?.(0, at(100))).toEqual({ value: 1, goal: 2 });
    expect(round.isDecisive?.(at(100))).toBe(true);
    const fallsAt = course.at(100).since;
    expect(round.readBreak?.(at(fallsAt + 5), names)).toBeUndefined();
    expect(round.readBreak?.(at(fallsAt + 20), names)).toMatchObject({
      kind: "RESULT",
      title: "Punkt für Mia!",
      reason: "Jonas zieht, und der Stapel kippt.",
      winner: 0,
    });
    const next = fallsAt + rules.fallSteps + rules.refillSteps;
    expect(round.readBreak?.(at(next - 5), names)).toMatchObject({
      kind: "NEXT",
      title: "Runde 2",
    });
    expect(cardsAt(next - 5)).toEqual([
      "macht sich bereit",
      "macht sich bereit",
    ]);
    expect(round.readBreak?.(at(next), names)).toBeUndefined();
  });

  test("why it is over", () => {
    // Nobody pulls anything, so time is up again and again.
    const lazy = new Course({
      stacks: [{ missing: [8], beginner: 1 }],
      pulls: [],
    });
    lazy.pull({ step: 20, slot: 1, isForced: true });
    const { since } = lazy.at(60);
    expect(describeCollapse(lazy, since + 20, names)?.reason).toBe(
      "Jonas hat zu lange getrödelt.",
    );
    const snapped = new Course(snapping);
    expect(describeCollapse(snapped, 60, names)?.reason).toBe(
      "Jonas zieht, und das Brett bricht.",
    );
  });

  test("the one who has the turn is marked", () => {
    const tagsAt = (step: number) =>
      names.map((_, position) => round.describeTag?.(position, at(step)));
    expect(tagsAt(5)).toEqual(["Zieh!", ""]);
    expect(tagsAt(45)).toEqual(["", "Zieh!"]);
  });

  test("the first pull holds, and the second one does not", () => {
    const steps = range(100).map((step) => at(step + 1));
    const news = steps.flatMap(
      (moment, index) =>
        round.findHappenings?.(moment, steps[index - 1] ?? moment) ?? [],
    );
    expect(news.map(({ kind, position }) => [kind, position])).toEqual([
      ["BRING", 0],
      ["HIT", 1],
    ]);
  });

  test("nothing before the start", () => {
    const moment = at(0, { phase: "COUNTDOWN" });
    expect(round.tellNews?.(moment, names)).toBe("");
    expect(round.describePawn(0, moment)).toBe("hat Zeit");
  });
});

describe("the picture", () => {
  test("shows every barrel that is there, and all boards", () => {
    const course = new Course(tipping);
    expect(viewStack(course, 10).barrels).toHaveLength(12);
    expect(viewStack(course, 40).barrels).toHaveLength(11);
    expect(viewStack(course, 40.5).boards).toHaveLength(4);
    expect(viewStack(course, 40).tray?.y).toBeGreaterThan(3.8);
  });

  test("everybody sees which barrel would make it fall", () => {
    const course = new Course({
      stacks: [{ missing: [], beginner: 0 }],
      pulls: [],
    });
    const [mia, jonas] = createDuelists();
    if (!mia || !jonas) throw new Error("Somebody is missing");
    const pointAt = (slot: number) => {
      const pawns = [{ ...mia, hand: { slot, heldKeys: 0 } }, jonas];
      return findCurrentRisk(course, { pawns, step: 20 });
    };
    expect(pointAt(10)).toBe("HOLDS");
    // Everything rests on that one.
    expect(pointAt(1)).toBe("FALLS");
  });

  test("a board only sags in its gap", () => {
    const course = new Course({
      stacks: [{ missing: [4], beginner: 0 }],
      pulls: [],
    });
    const [, board] = viewStack(course, 60).boards;
    if (!board) throw new Error("There is no board");
    expect(sagAt(board, 0)).toBeGreaterThan(0.05);
    expect(sagAt(board, board.gap.from)).toBe(0);
    expect(sagAt(board, board.gap.to + 0.1)).toBe(0);
    // What stands on it goes down with it.
    const { barrels } = viewStack(course, 60);
    const heightOf = (slot: number) =>
      barrels.find((barrel) => barrel.slot === slot)?.seat.y ?? NaN;
    expect(heightOf(7)).toBeLessThan(heightOf(6) - 0.04);
  });

  test("the own barrel comes out before the server has answered", () => {
    const course = new Course({
      stacks: [{ missing: [], beginner: 0 }],
      pulls: [],
    });
    const [mia, jonas] = createDuelists();
    if (!mia || !jonas) throw new Error("Somebody is missing");
    const pawns = [{ ...mia, staggerSteps: pullLock - 4 }, jonas];
    const pull = findPull(course.at(30), pawns, 30);
    expect(pull).toEqual({ slot: 9, by: 0, share: 4 / rules.pullSteps });
    expect(findPull(course.at(30), [mia, jonas], 30)).toBeUndefined();
  });
});

describe("the end", () => {
  /** The first stack, as soon as it does not stand anymore. */
  function watchFall(course: Course) {
    let step = 0;
    while (course.at(step).phase !== "FALLEN") step++;
    return { situation: course.at(step), step };
  }

  /** Everything that fell, with the way it takes. */
  function fallOf(details: WobblyStackDetails) {
    const course = new Course(details);
    const { situation } = watchFall(course);
    const downfall = findDownfall(situation);
    if (!downfall) throw new Error("It still stands");
    return { situation, downfall };
  }

  test("everything above the layer comes down, from where it was", () => {
    const { situation, downfall } = fallOf(tipping);
    const { collapse } = situation;
    // Only the right one is left up there.
    expect(collapse?.side).toBe(-1);
    expect(downfall.barrels).toHaveLength(collapse?.barrels.length ?? -1);
    expect(downfall.boards).toHaveLength(collapse?.boards.length ?? -1);
    for (const [index, { fall }] of downfall.barrels.entries()) {
      const { seat } = collapse?.barrels[index] ?? {};
      expect(fall.placeAt(0).x).toBeCloseTo(seat?.x ?? NaN);
      expect(fall.placeAt(0).y).toBeCloseTo(seat?.y ?? NaN);
      expect(fall.placeAt(2).y).toBeLessThan(0);
    }
    expect(downfall.halves).toBeUndefined();
    // The same objects for every frame, so that nothing starts over.
    expect(findDownfall(situation)).toBe(downfall);
  });

  test("a board that snaps falls in two and takes everything with it", () => {
    const { situation, downfall } = fallOf(snapping);
    expect(situation.collapse).toMatchObject({ layer: 0, side: 0 });
    expect(downfall.barrels).toHaveLength(8);
    expect(downfall.boards).toHaveLength(3);
    expect(downfall.breaksAt).toBe(0);
    const [left, right] = downfall.halves ?? [];
    // Both ends in the middle go down first, and the halves turn against it.
    expect(left?.placeAt(0.3).angle).toBeGreaterThan(0.3);
    expect(right?.placeAt(0.3).angle).toBeLessThan(-0.3);
    expect(left?.placeAt(1).y).toBeLessThan(0);
    expect(viewStack(new Course(snapping), 40).tray).toBeUndefined();
  });

  test("whatever plunges into a gap turns towards it", () => {
    const seats = [-1, 0.4, 1].map((x) => ({ x, y: 2, angle: 0 }));
    const falls = plungeInto(seats, 0);
    for (const [index, { placeAt }] of falls.entries()) {
      const start = seats[index]?.x ?? NaN;
      expect(placeAt(0)).toEqual(seats[index]);
      expect(Math.abs(placeAt(0.6).x)).toBeLessThan(Math.abs(start));
      expect(placeAt(1).y).toBeLessThan(0);
    }
  });
});

test("news of pulls may arrive one after another", () => {
  const pulls: Pull[] = [];
  const round = wobblyStack.start({ ...tipping, pulls: [] }, 2);
  const complete = wobblyStack.start(tipping, 2);
  for (const step of range(120)) {
    const news = tipping.pulls.filter((pull) => pull.step === step);
    pulls.push(...news);
    round.update({ ...tipping, pulls: [...pulls] });
    expect(round.describePawn(0, at(step))).toBe(
      complete.describePawn(0, at(step)),
    );
  }
});
