import { describe, expect, test } from "vitest";
import type { Moment } from "../src/client/minigames/moment.ts";
import { wobblyStack } from "../src/client/minigames/wobbly-stack/wobbly-stack.ts";
import {
  findChosen,
  findDownfall,
  findPull,
  findThreat,
  sagAt,
  viewStack,
} from "../src/client/minigames/wobbly-stack/stack-view.ts";
import {
  poseAfterPull,
  poseAtRest,
  shapeOf,
} from "../src/client/minigames/wobbly-stack/stack-pose.ts";
import { describeCollapse } from "../src/client/minigames/wobbly-stack/news.ts";
import {
  createBarrels,
  layerCount,
  stackSizes,
} from "../src/shared/minigames/barrel-stack.ts";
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

/** Mia takes the middle of the top layer, and Jonas one of the two others. */
const tipping: WobblyStackDetails = {
  stacks: [{ missing: [], beginner: 0 }],
  pulls: [
    { step: 20, slot: 10 },
    { step: 60, slot: 11 },
  ],
};
/** Jonas takes the last barrel of the lowest layer, because all others are red. */
const crashing: WobblyStackDetails = {
  stacks: [{ missing: [0, 2, 4, 7, 10], beginner: 1 }],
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
    expect(cardsAt(100)).toEqual(["ist fein raus", "ist voll Ei"]);
    expect(round.readMeter(at(100)).value).toBe("1:0");
    expect(round.readScore?.(0, at(100))).toEqual({ value: 1, goal: 2 });
    expect(round.isDecisive?.(at(100))).toBe(true);
    const fallsAt = course.at(100).since;
    expect(round.readBreak?.(at(fallsAt + 5), names)).toBeUndefined();
    expect(round.readBreak?.(at(fallsAt + 20), names)).toMatchObject({
      kind: "RESULT",
      title: "Punkt für Mia!",
      reason: "Jonas zieht Rot, und der Stapel kippt.",
      winner: 0,
    });
    const next = fallsAt + rules.fallSteps + rules.arrivalSteps;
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
    const reasonOf = (details: WobblyStackDetails) => {
      const course = new Course(details);
      const { since } = course.at(60);
      return describeCollapse(course, since + 20, names)?.reason;
    };
    const stacks = [{ missing: [8], beginner: 1 }];
    const one = { step: 20, slot: 7 };
    expect(reasonOf({ stacks, pulls: [one] })).toBe(
      "Jonas zieht Rot, und der Stapel kippt.",
    );
    expect(reasonOf({ stacks, pulls: [{ ...one, isForced: true }] })).toBe(
      "Jonas hat zu lange getrödelt.",
    );
    const last = [{ missing: [0, 2], beginner: 1 }];
    expect(reasonOf({ stacks: last, pulls: [{ ...one, slot: 1 }] })).toBe(
      "Jonas klaut das letzte Fass im Stockwerk.",
    );
    // Nobody can blame them for that.
    expect(reasonOf(crashing)).toBe("Für Jonas war nur noch Rot übrig.");
  });

  test("everybody hears it when there is nothing but red", () => {
    const doomed = wobblyStack.start({ ...crashing, pulls: [] }, 2);
    expect(doomed.tellNews?.(at(5), names)).toBe("Nur noch Rot. Mein Beileid.");
    expect(doomed.describePawn(1, at(5))).toBe("ist geliefert");
    expect(doomed.describePawn(0, at(5))).toBe("grinst");
    const told = range(20).flatMap(
      (step) => doomed.findHappenings?.(at(step + 1), at(step)) ?? [],
    );
    expect(told).toMatchObject([
      { kind: "WARN", position: 1, text: "Nur Rot!" },
    ]);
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

  test("every barrel says what it does, whoever has the turn", () => {
    for (const beginner of [0, 1]) {
      const stacks = [{ missing: [0, 4], beginner }];
      const course = new Course({ stacks, pulls: [{ step: 20, slot: 11 }] });
      const signsAt = (step: number) =>
        viewStack(course, step).barrels.map(({ verdict }) => verdict);
      const red = "FALLS";
      const calm = ["HOLDS", "TIGHT", "HOLDS"];
      const lower = [red, "TIGHT", red, red, ...calm];
      expect(signsAt(1)).toEqual([...lower, ...calm]);
      expect(signsAt(19.7)).toEqual(signsAt(1));
      expect(signsAt(29)).toEqual([...lower, "TIGHT", red]);
      expect(signsAt(200)).toEqual(signsAt(29));
    }
  });

  test("whoever points at a red one shows where it would tip over", () => {
    const stacks = [{ missing: [1, 3, 5], beginner: 0 }];
    const situation = new Course({ stacks, pulls: [] }).at(20);
    const [mia, jonas] = createDuelists();
    if (!mia || !jonas) throw new Error("Somebody is missing");
    const pointAt = (slot: number) => {
      const pawns = [{ ...mia, hand: { slot, heldKeys: 0 } }, jonas];
      const verdict = findChosen(situation, pawns)?.verdict;
      return [verdict, findThreat(situation, pawns)?.side];
    };
    expect(pointAt(6)).toEqual(["HOLDS", undefined]);
    expect(pointAt(7)).toEqual(["TIGHT", undefined]);
    expect(pointAt(0)).toEqual(["FALLS", -1]);
    expect(pointAt(2)).toEqual(["FALLS", 1]);
    // Straight down first, because nothing is left there.
    expect(pointAt(4)).toEqual(["FALLS", 0]);
  });

  test("nothing moves until somebody pulls, and it wobbles only once", () => {
    const course = new Course({ ...tipping, pulls: tipping.pulls.slice(0, 1) });
    const topAt = (step: number) => viewStack(course, step).tray?.x ?? NaN;
    const outAt = 20 + rules.pullSteps;
    for (const step of range(outAt)) expect(topAt(step)).toBe(topAt(0));
    const wobbling = range(23).map((step) => topAt(outAt + step));
    // First to Mia, who has pulled, then back, and that is it.
    expect(Math.min(...wobbling)).toBeLessThan(-0.06);
    expect(Math.max(...wobbling)).toBeGreaterThan(0.02);
    expect(Math.min(...wobbling.slice(15))).toBeGreaterThan(-0.03);
    const restsAt = topAt(outAt + 24);
    for (const step of range(80)) {
      expect(topAt(outAt + 24 + step)).toBe(restsAt);
    }
  });

  test("it wobbles more the less there is left", () => {
    const reachOf = (missing: number[]) => {
      const before = createBarrels(missing);
      const poses = range(20).map((step) =>
        poseAfterPull(before, { before, side: 1, seconds: step / 30 }),
      );
      const rest = poseAtRest(before);
      return Math.max(
        ...poses.map(({ leans }) =>
          leans.reduce((sum, one, at) => sum + one - (rest.leans[at] ?? 0), 0),
        ),
      );
    };
    expect(reachOf([1, 4])).toBeGreaterThan(reachOf([1]) * 1.1);
    expect(reachOf([1])).toBeGreaterThan(reachOf([]) * 1.1);
  });

  test("it leans to where a barrel is missing", () => {
    const topOf = (missing: number[]) => {
      const barrels = createBarrels(missing);
      return shapeOf(barrels, poseAtRest(barrels)).top;
    };
    expect(topOf([]).x).toBe(0);
    expect(topOf([0]).x).toBeLessThan(-0.05);
    expect(topOf([2]).x).toBeCloseTo(-topOf([0]).x);
    expect(topOf([1]).x).toBeCloseTo(0);
    const { barrel, board } = stackSizes;
    expect(topOf([]).y).toBeCloseTo(
      layerCount * (barrel.height + board.height),
    );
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
    // Only the left one is left up there.
    expect(situation.collapse).toEqual({ layer: 3, side: 1, isEmpty: false });
    expect(downfall.barrels).toHaveLength(0);
    expect(downfall.boards).toHaveLength(1);
    const { tray } = viewStack(new Course(tipping), 59);
    expect(downfall.tray.placeAt(0).x).toBeCloseTo(tray?.x ?? NaN);
    expect(downfall.tray.placeAt(0.5).angle).toBeGreaterThan(0.3);
    expect(downfall.tray.placeAt(2).y).toBeLessThan(0);
    // The same objects for every frame, so that nothing starts over.
    expect(findDownfall(situation)).toBe(downfall);
  });

  test("without anything below it, it comes straight down, then to them", () => {
    const { situation, downfall } = fallOf(crashing);
    expect(situation.collapse).toEqual({ layer: 0, side: 1, isEmpty: true });
    expect(downfall.barrels).toHaveLength(6);
    expect(downfall.boards).toHaveLength(4);
    const [board] = downfall.boards;
    const start = board?.fall.placeAt(0);
    const landed = board?.fall.placeAt(0.31);
    expect(landed?.x).toBeCloseTo(start?.x ?? NaN);
    expect(landed?.y).toBeLessThan(0.1);
    expect(downfall.tray.placeAt(0.8).x).toBeGreaterThan(0.8);
    for (const { fall } of downfall.barrels) {
      expect(fall.placeAt(2).y).toBeLessThan(0);
    }
    expect(viewStack(new Course(crashing), 40).tray).toBeUndefined();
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
