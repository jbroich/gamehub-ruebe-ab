import { findContact } from "../src/client/minigames/answer-looks.ts";
import { describe, expect, test } from "vitest";
import { Feedback } from "../src/client/minigames/frame/feedback.ts";
import { poseFlight } from "../src/client/minigames/frame/flights.ts";
import {
  findLeader,
  findProgress,
  writeDifference,
  writeScore,
} from "../src/client/minigames/frame/scores.ts";
import type {
  Happening,
  MinigameRound,
  Score,
} from "../src/client/minigames/minigame.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import { Outlived } from "../src/client/minigames/outlived.ts";
import {
  createPawn,
  idle,
  movePawns,
  type Pawn,
} from "../src/shared/movement.ts";

const frameMs = 1000 / 60;
const everybody = [0, 1, 2, 3].map((position) => createPawn(position * 3, 0));

/** A round of a game that is nothing but its numbers. */
function start({
  own = 1,
  scores = [0, 0, 0, 0] as (Score | number)[],
  ...parts
}: Partial<MinigameRound> & {
  own?: number;
  scores?: (Score | number)[];
} = {}) {
  let happenings: Happening[] = [];
  let now = 0;
  let moment: Moment = {
    phase: "PLAYING",
    startsIn: 0,
    step: 0,
    seenStep: 0,
    pawns: everybody,
    winners: [],
  };
  const round = {
    readScore: (position: number) => {
      const score = scores[position];
      return typeof score === "number" ? { value: score } : score;
    },
    findHappenings: () => happenings.splice(0),
    ...parts,
  } as unknown as MinigameRound;
  const feedback = new Feedback({ round, own, figureCount: 4 });
  return {
    feedback,
    scores,
    report: (...news: Happening[]) => (happenings = news),
    /** Lets time pass, frame by frame. */
    pass(ms: number, changes: Partial<Moment> = {}) {
      moment = { ...moment, ...changes };
      for (const end = now + ms; now < end;) {
        now += frameMs;
        feedback.update(moment, now);
      }
    },
  };
}

describe("a score", () => {
  test("flies up at once, and only counts on the card once it is there", () => {
    const { feedback, scores, pass } = start();
    pass(100);
    scores[2] = 3;
    pass(frameMs);
    expect(feedback.changes).toEqual([
      { side: 2, difference: 3, isGain: true, isOwn: false, position: 2 },
    ]);
    expect(feedback.flights.all).toMatchObject([
      { position: 2, difference: 3 },
    ]);
    expect(feedback.shownScoreOf(2)).toEqual({ value: 0 });
    pass(frameMs);
    expect(feedback.changes).toEqual([]);

    pass(1000);
    expect(feedback.flights.all).toEqual([]);
    expect(feedback.shownScoreOf(2)).toEqual({ value: 3 });
    expect(feedback.landingsOf(2)).toBe(1);
    expect(feedback.leader).toBe(2);
  });

  test("adds up while it still stands above the figure", () => {
    const { feedback, scores, pass } = start();
    pass(100);
    for (const value of [1, 2, 3]) {
      scores[1] = value;
      pass(120);
    }
    expect(feedback.flights.all).toMatchObject([{ difference: 3 }]);
    pass(500);
    scores[1] = 4;
    pass(frameMs);
    // The first ones are already on their way, so this is another number.
    expect(feedback.flights.all.map(({ difference }) => difference)).toEqual([
      3, 1,
    ]);
  });

  test("of everybody at once leads to one number each", () => {
    const { feedback, scores, pass } = start();
    pass(100);
    scores.fill(2);
    pass(frameMs);
    expect(feedback.flights.all).toHaveLength(4);
    expect(feedback.flights.all.filter(({ isOwn }) => isOwn)).toHaveLength(1);
  });

  test("that was there before, or that was missed, is no news", () => {
    const { feedback, scores, pass } = start({ scores: [5, 5, 5, 5] });
    pass(frameMs);
    expect(feedback.changes).toEqual([]);
    expect(feedback.shownScoreOf(0)).toEqual({ value: 5 });
    scores[0] = 9;
    // The page was in the background for a while.
    feedback.update(
      {
        phase: "PLAYING",
        startsIn: 0,
        step: 0,
        seenStep: 0,
        pawns: everybody,
        winners: [],
      },
      60_000,
    );
    expect(feedback.changes).toEqual([]);
    expect(feedback.shownScoreOf(0)).toEqual({ value: 9 });
  });

  test("of blisters gets worse the higher it is", () => {
    const blisters = (value: number) => ({ value, isLowBest: true });
    const { feedback, scores, pass } = start({
      scores: [blisters(1), blisters(1), blisters(2), blisters(1)],
    });
    pass(100);
    scores[1] = blisters(0);
    scores[3] = blisters(2);
    pass(frameMs);
    expect(feedback.changes).toMatchObject([
      { side: 1, difference: -1, isGain: true },
      { side: 3, difference: 1, isGain: false },
    ]);
    pass(1500);
    expect(feedback.leader).toBe(1);
  });

  test("of a team appears above whoever did something for it", () => {
    const teams = [
      { name: "Die einen", positions: [0, 1] },
      { name: "Die anderen", positions: [2, 3] },
    ].map((team) => ({ ...team, task: "", keys: [] }));
    const { feedback, scores, pass, report } = start({ teams });
    expect(feedback.sides).toHaveLength(2);
    pass(100);
    report({ kind: "BRING", position: 3 });
    pass(frameMs);
    scores[2] = scores[3] = 1;
    pass(frameMs);
    expect(feedback.changes).toEqual([
      { side: 1, difference: 1, isGain: true, isOwn: false, position: 3 },
    ]);
    scores[0] = scores[1] = 1;
    pass(frameMs);
    expect(feedback.changes).toMatchObject([
      { side: 0, isOwn: true, position: 1 },
    ]);
  });
});

test("a number ends up in its card, and a lost one falls down", () => {
  const flight = {
    id: 0,
    side: 0,
    position: 0,
    isOwn: false,
    difference: 1,
    startedAt: 1000,
    changedAt: 1000,
  };
  const poseAt = (isGain: boolean, now: number) =>
    poseFlight({ ...flight, isGain }, now);
  expect(poseAt(true, 1000)).toMatchObject({ way: 0, scale: 0 });
  expect(poseAt(true, 1300)).toMatchObject({ way: 0, opacity: 1 });
  expect(poseAt(true, 1000 + 480 + 340).way).toBe(1);
  expect(poseAt(false, 1800)).toMatchObject({ way: 0 });
  expect(poseAt(false, 1800).rise).toBeLessThan(-2);
});

describe("how a score is written", () => {
  test("changes look like the score itself", () => {
    expect(writeScore({ value: 3 })).toBe("3");
    expect(writeDifference(3)).toBe("+3");
    expect(writeDifference(-1)).toBe("−1");
    expect(writeDifference(0.5, "1,50 €")).toBe("+0,50 €");
    expect(writeDifference(-12, "38 m")).toBe("−12 m");
    // Nobody wants to read by how much a time has changed.
    expect(writeDifference(4, "0:12")).toBe("");
  });

  test("a bar needs a goal, and a crown needs somebody who is ahead", () => {
    expect(findProgress({ value: 3 })).toBeUndefined();
    expect(findProgress({ value: 3, goal: 4 })).toBe(0.75);
    expect(findProgress({ value: 9, goal: 4 })).toBe(1);
    const list = (...values: number[]) => values.map((value) => ({ value }));
    expect(findLeader(list(1, 4, 2))).toBe(1);
    expect(findLeader(list(4, 4, 2))).toBeUndefined();
    expect(findLeader([undefined, undefined])).toBeUndefined();
  });
});

describe("what happens", () => {
  test("is told in a single frame, and its words stay a bit longer", () => {
    const { feedback, pass, report } = start();
    pass(100);
    report({ kind: "LOSE", position: 0, text: "Klemmt!" });
    pass(frameMs);
    expect(feedback.happenings).toHaveLength(1);
    expect(feedback.words).toMatchObject([{ text: "Klemmt!", isOwn: false }]);
    pass(frameMs);
    expect(feedback.happenings).toEqual([]);
    expect(feedback.words).toHaveLength(1);
    pass(1000);
    expect(feedback.words).toEqual([]);
  });

  test("a shove is seen in every game, and the own one gets a word", () => {
    for (const own of [0, 1]) {
      const { feedback, pass } = start({ own });
      const facing = { ...createPawn(0, 0), facingX: 1, facingZ: 0 };
      let pawns: Pawn[] = [facing, createPawn(1.2, 0)];
      pass(100, { pawns });
      const seen: Happening[] = [];
      const ownHits: Happening[] = [];
      for (let step = 0; step < 20; step++) {
        pawns = movePawns(pawns, [{ ...idle, shove: step === 3 }, idle], {
          halfWidth: 9,
          halfDepth: 9,
          edge: "WALL",
        });
        pass(frameMs, { pawns });
        seen.push(...feedback.happenings);
        ownHits.push(...feedback.ownHits);
      }
      expect(seen).toMatchObject([{ kind: "HIT", position: 1, by: 0 }]);
      expect(ownHits).toHaveLength(own === 0 ? 1 : 0);
      expect(Boolean(seen[0]?.text)).toBe(own === 0);
    }
  });
});

test("a star appears where both of them touch, whoever told about it", () => {
  const { feedback, pass, report } = start();
  const shoved = { ...createPawn(2, 0), staggerSteps: 9, shovedBy: 0 };
  pass(100);
  report({ kind: "HIT", position: 1 });
  pass(frameMs, { pawns: [createPawn(0, 0), shoved] });
  expect(feedback.happenings).toEqual([{ kind: "HIT", position: 1, by: 0 }]);
  // Between them, but at the one who was hit, however far away the other is.
  const at = (shover: { x: number; z: number }) =>
    findContact({ x: 2, z: 0 }, shover);
  expect(at({ x: 0, z: 0 }).x).toBeCloseTo(1.62);
  expect(at({ x: 2, z: -1.2 }).z).toBeCloseTo(-0.38);
  expect(at({ x: 2, z: 0 })).toEqual({ x: 2, z: 0 });
});

test("whoever shoves somebody in vain reads why", () => {
  for (const own of [0, 1]) {
    const { feedback, pass } = start({ own });
    const firm = { ...createPawn(1.2, 0), firmSteps: 10 };
    pass(100, { pawns: [createPawn(0, 0), firm] });
    const nudged = { ...firm, stopSteps: 2, nudgedBy: 0 };
    pass(frameMs, { pawns: [createPawn(0, 0), nudged] });
    pass(frameMs, { pawns: [createPawn(0, 0), nudged] });
    expect(feedback.happenings).toEqual([]);
    const words = feedback.words.map(({ text, position }) => [text, position]);
    expect(words).toEqual(own === 0 ? [["Steht!", 1]] : []);
  }
});

describe("the arrow", () => {
  const findTarget = () => [8, 0, 0] as const;

  test("is there in the beginning, and again for whoever is lost", () => {
    const { feedback, scores, pass } = start({ findTarget });
    pass(1000);
    expect(feedback.target).toEqual([8, 0, 0]);
    pass(6000);
    expect(feedback.target).toBeUndefined();
    scores[1] = 1;
    pass(8000);
    expect(feedback.target).toBeUndefined();
    pass(2000);
    expect(feedback.target).toEqual([8, 0, 0]);
  });

  test("is not in the way of whoever is there already", () => {
    const { feedback, pass } = start({ findTarget });
    const pawns = everybody.map(() => createPawn(7.5, 0));
    pass(1000, { pawns });
    expect(feedback.target).toBeUndefined();
  });

  test("is nothing for whoever only watches", () => {
    const { feedback, pass } = start({ findTarget, own: -1 });
    pass(1000);
    expect(feedback.target).toBeUndefined();
  });
});

test("everybody still in gets a point whenever somebody goes out", () => {
  const outlived = new Outlived();
  const readAll = (heights: number[]) => {
    const pawns = heights.map((y) => ({ ...createPawn(0, 0), y }));
    const moment = { pawns } as unknown as Moment;
    return heights.map((_, position) => outlived.readScore(position, moment));
  };
  const valuesOf = (scores: Score[]) => scores.map(({ value }) => value);
  expect(valuesOf(readAll([0, 0, 0, 0]))).toEqual([0, 0, 0, 0]);
  expect(valuesOf(readAll([0, -1, 0, 0]))).toEqual([1, 0, 1, 1]);
  // Two at once have outlived the same.
  expect(valuesOf(readAll([-1, -20, 0, -1]))).toEqual([1, 0, 3, 1]);
  expect(readAll([-20, -20, 0, -20])[2]).toEqual({ value: 3, goal: 3 });
});

test("one blow gets one star, even if it is found in two ways", () => {
  const { feedback, report, pass } = start();
  const stars: Happening[] = [];
  const watch = (ms: number, changes: Partial<Moment> = {}) => {
    for (let left = ms; left > 0; left -= frameMs) {
      pass(frameMs, changes);
      stars.push(...feedback.happenings);
    }
  };
  const [first, second, ...others] = everybody as [Pawn, Pawn, ...Pawn[]];
  const shoved = { ...second, staggerSteps: 12, shovedBy: 0 };
  watch(100);
  watch(150, { pawns: [first, shoved, ...others] });
  expect(stars).toMatchObject([{ kind: "HIT", position: 1 }]);
  // The game only finds out now, because it waits for whoever sees it late.
  report({ kind: "HIT", position: 1 });
  watch(400);
  expect(stars).toHaveLength(1);
  // But that is another one, and what it has to say is never lost.
  report({ kind: "HIT", position: 1 });
  watch(frameMs);
  report({ kind: "HIT", position: 1, text: "Geraten!" });
  watch(frameMs);
  expect(stars.map(({ text }) => text)).toEqual([
    undefined,
    undefined,
    "Geraten!",
  ]);
});

test("only the latest word stands above a head", () => {
  const { feedback, report, pass } = start();
  pass(100);
  report(
    { kind: "WARN", position: 1, text: "Achtung!" },
    { kind: "WARN", position: 2, text: "Achtung!" },
  );
  pass(200);
  report({ kind: "LOSE", position: 1, text: "Abgang!" });
  pass(frameMs);
  expect(feedback.words.map(({ position, text }) => [position, text])).toEqual([
    [2, "Achtung!"],
    [1, "Abgang!"],
  ]);
  pass(2000);
  expect(feedback.words).toEqual([]);
});
