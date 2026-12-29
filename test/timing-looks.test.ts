import { describe, expect, test } from "vitest";
import {
  cranePull,
  tellNews as tellCraneNews,
} from "../src/client/minigames/crane-pull/crane-pull.ts";
import { findHammer } from "../src/client/minigames/crane-pull/hammer.ts";
import type { MinigameRound } from "../src/client/minigames/minigame.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  nightWatchman,
  tellNews as tellNightNews,
} from "../src/client/minigames/night-watchman/night-watchman.ts";
import {
  peeler,
  tellNews as tellPeelerNews,
} from "../src/client/minigames/peeler/peeler.ts";
import { riggedScales } from "../src/client/minigames/rigged-scales/rigged-scales.ts";
import {
  describeError,
  describeFault,
  describeSum,
  formatGrams,
  sortResults,
} from "../src/client/minigames/rigged-scales/words.ts";
import {
  type Beat,
  cranePull as craneRules,
  type CranePullDetails,
} from "../src/shared/minigames/crane-pull.ts";
import type { NightWatchmanDetails } from "../src/shared/minigames/night-watchman.ts";
import type { PeelerDetails } from "../src/shared/minigames/peeler.ts";
import type { RiggedScalesDetails } from "../src/shared/minigames/rigged-scales.ts";
import { createPawn, type Pawn } from "../src/shared/movement.ts";

const names = ["Mia", "Jonas", "Lena", "Tom"];

function createMoment(changes: Partial<Moment> = {}): Moment {
  return {
    phase: "PLAYING",
    startsIn: 0,
    step: 100,
    seenStep: 96,
    pawns: [0, 1, 2, 3].map((x) => createPawn(x, 0)),
    winners: [],
    ...changes,
  };
}

/** What the cards of the first figures say. */
function readCards(
  round: MinigameRound,
  changes: Partial<Moment> = {},
  count = 4,
): string[] {
  const moment = createMoment(changes);
  return Array.from({ length: count }, (_, position) =>
    round.describePawn(position, moment),
  );
}

describe("Nachtwächter", () => {
  const details: NightWatchmanDetails = {
    lanes: [0, 1, 2, 3],
    cover: [],
    watch: [{ step: 0, state: "ASLEEP", unrest: 0 }],
    thieves: [
      { bags: 0, hasLoot: false, catches: 0 },
      { bags: 1, hasLoot: true, catches: 0 },
      { bags: 2, hasLoot: false, catches: 1, caughtAt: 90 },
      { bags: 0, hasLoot: false, catches: 1, restsUntil: 140 },
    ],
    dropped: [],
    news: [
      { step: 50, kind: "SAFE", position: 1 },
      { step: 90, kind: "CAUGHT", position: 2, hadLoot: true },
    ],
  };
  const round = nightWatchman.start(details, 4);

  test("counts the sacks and says who is in trouble", () => {
    expect(readCards(round)).toEqual([
      "kein Sack",
      "1 Sack + 1",
      "erwischt!",
      "schlottert",
    ]);
    const isOver = { phase: "RANKING", winners: [2] } as const;
    expect(readCards(round, isOver)[2]).toBe("2 Säcke, satt");
  });

  test("answers everything that happens to somebody, once", () => {
    const own = nightWatchman.start(details, 4);
    const look = () =>
      own
        .findHappenings?.(createMoment(), createMoment({ seenStep: 95 }))
        .map(({ kind, position }) => `${kind} ${position}`);
    expect(look()).toEqual([]);
    own.update({
      ...details,
      thieves: [
        { bags: 0, hasLoot: true, catches: 0 },
        { bags: 2, hasLoot: false, catches: 0 },
        { bags: 2, hasLoot: false, catches: 1, restsUntil: 140 },
        { bags: 0, hasLoot: false, catches: 2, caughtAt: 96 },
      ],
      watch: [{ step: 96, state: "STIRRING" }],
    } satisfies NightWatchmanDetails);
    expect(look()).toEqual(["TAKE 0", "BRING 1", "HIT 3", "WARN undefined"]);
    expect(own.readScore?.(1, createMoment())?.value).toBe(2);
    // Whoever has something is shown the way out.
    const [box, exit] = [2, 0].map((position) =>
      own.findTarget?.(position, createMoment()),
    );
    expect(exit?.[0]).toBeLessThan(box?.[0] ?? -Infinity);
  });

  test("tells the news once they can be seen, and only for a moment", () => {
    const { news } = details;
    expect(tellNightNews(news, 49, names)).toBe("");
    expect(tellNightNews(news, 60, names)).toContain("Jonas hat einen Sack");
    expect(tellNightNews(news, 91, names)).toContain("Lena lässt den Sack");
    expect(tellNightNews(news, 400, names)).toBe("");
  });

  test("counts down to the end of the shift", () => {
    const readAt = (step: number) => round.readMeter(createMoment({ step }));
    expect(readAt(0).value).toBe("0:40");
    expect(readAt(30 * 31).value).toBe("0:09");
    expect(readAt(30 * 50).value).toBe("0:00");
  });
});

describe("Kranziehen", () => {
  const { start, top } = craneRules;
  const details: CranePullDetails = {
    figureCount: 4,
    beats: [],
    verdicts: [
      { step: 60, heights: [start + 0.2, start], timings: {} },
      {
        step: 90,
        heights: [start + 0.2, (start + top) / 2],
        timings: { 0: 0.4, 1: -3, 2: "MISSED", 3: "SLIPPED" },
      },
    ],
  };
  const round = cranePull.start(details, 4);

  test("says how the last pull went", () => {
    expect(readCards(round)).toEqual([
      "genau drauf",
      "etwas früh",
      "pennt",
      "stolpert",
    ]);
    expect(readCards(round, { seenStep: 300 })[0]).toBe("hält das Seil");
  });

  test("shows both teams how far their crate is", () => {
    const readAt = (seenStep: number) =>
      [0, 3].map(
        (position) =>
          round.readScore?.(position, createMoment({ seenStep }))?.text,
      );
    expect(readAt(50)).toEqual(["0 %", "0 %"]);
    expect(readAt(65)).toEqual(["4 %", "0 %"]);
    expect(readAt(95)).toEqual(["4 %", "50 %"]);
  });

  test("answers every pull, and warns before the hammer gets stuck", () => {
    const stuck: CranePullDetails = {
      ...details,
      beats: [
        { from: 0, at: 80, isStuck: false },
        { from: 80, at: 110, isStuck: true },
      ],
    };
    const told: string[] = [];
    const { findHappenings } = cranePull.start(stuck, 4);
    for (let seenStep = 70; seenStep < 100; seenStep++) {
      const [now, before] = [seenStep, seenStep - 1].map((one) =>
        createMoment({ seenStep: one }),
      ) as [Moment, Moment];
      for (const one of findHappenings?.(now, before) ?? []) {
        told.push(`${one.kind} ${one.position ?? ""}`);
      }
    }
    expect(told.toSorted()).toEqual(["BRING 0", "BRING 1", "LOSE 3", "WARN "]);
  });

  test("tells who takes the lead, but not who begins with it", () => {
    expect(tellCraneNews(details.verdicts, 65)).toBe("");
    expect(tellCraneNews(details.verdicts, 95)).toBe(
      "Spätschicht zieht vorbei!",
    );
  });

  test("puts both teams side by side", () => {
    expect(round.teams?.map(({ positions }) => positions)).toEqual([
      [0, 1],
      [2, 3],
    ]);
  });

  test("shows a hammer that hits in time, and one that gets stuck", () => {
    const beats: Beat[] = [
      { from: 0, at: 30, isStuck: false },
      { from: 30, at: 60, isStuck: true },
    ];
    expect(findHammer(beats, 20).height).toBeGreaterThan(0.95);
    expect(findHammer(beats, 29.9).height).toBeLessThan(0.05);
    expect(findHammer(beats, 32)).toMatchObject({ sinceBlow: 2 });
    // Whoever comes late still sees the sign of the blow they pull at.
    expect(findHammer(beats, 32).isStuck).toBe(false);
    expect(findHammer(beats, 40).isStuck).toBe(true);
    expect(findHammer(beats, 59.9).height).toBeGreaterThan(0.8);
    // Falling takes the same time at every pace.
    const falling = findHammer(beats, 30 - craneRules.fall / 2).height;
    expect(falling).toBeCloseTo(0.75, 1);
  });
});

describe("Falsche Waage", () => {
  const details: RiggedScalesDetails = {
    figureCount: 4,
    rounds: [
      {
        from: 0,
        target: 900,
        goods: "SAND",
        fault: { kind: "STONE", grams: 300 },
        endsAt: 90,
      },
    ],
    results: [{ weights: [900, 960, 600, undefined], winners: [0] }],
  };
  const pawns: Pawn[] = [90, 96, 60, 200].map((heldSteps) => ({
    ...createPawn(0, 0),
    heldSteps,
    freeSteps: 20,
  }));

  test("shows by how much everybody missed the target", () => {
    const round = riggedScales.start(details, 4);
    expect(readCards(round, { pawns })).toEqual([
      "aufs Gramm",
      "60 g zu viel",
      "300 g zu wenig",
      "verkippt",
    ]);
    // Nobody learns it before the scales are at rest.
    expect(readCards(round, { pawns, seenStep: 80 })[0]).toBe(
      "hat losgelassen",
    );
    expect(round.readMeter(createMoment())).toEqual({
      value: "1/4",
      caption: "Runde",
    });
  });

  test("shows above everybody what their scale says, and then how good it was", () => {
    const round = riggedScales.start(details, 4);
    const readTags = (seenStep: number) =>
      pawns.map((_, position) =>
        round.describeTag?.(position, createMoment({ pawns, seenStep })),
      );
    expect(readTags(80)).toEqual(["1200 g", "1260 g", "900 g", "2300 g"]);
    expect(readTags(96)).toEqual([
      "aufs Gramm",
      "60 g zu viel",
      "300 g zu wenig",
      "verkippt",
    ]);
  });

  test("gives points in the moment in which everybody sees the bill", () => {
    const round = riggedScales.start(details, 4);
    const [before, after] = [89, 90].map((seenStep) =>
      createMoment({ pawns, seenStep }),
    ) as [Moment, Moment];
    const readPoints = (moment: Moment) =>
      names.map((_, position) => round.readScore?.(position, moment)?.value);
    expect(readPoints(before)).toEqual([0, 0, 0, 0]);
    expect(readPoints(after)).toEqual([1, 0, 0, 0]);
    expect(round.findHappenings?.(after, before)).toEqual([
      { kind: "BRING", position: 0 },
    ]);
    expect(round.findHappenings?.(after, after)).toEqual([]);
  });

  test("lists the best one first, and says what was wrong", () => {
    const [round] = details.rounds;
    if (!round) throw new Error("There has to be a round");
    const lines = sortResults(details, round);
    expect(lines.map(({ position }) => position)).toEqual([0, 1, 2, 3]);
    expect(lines.map(({ isWinner }) => isWinner)).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect(describeSum(round)).toBe("Gesucht: 900 g + 300 g Stein");
    expect(describeFault(round)).toBe(
      "Der Stein wiegt mit: Die Waage zeigt 300 g zu viel.",
    );
    const fault = { kind: "BALLOON", grams: 200 } as const;
    expect(describeSum({ ...round, fault })).toBe(
      "Gesucht: 900 g − 200 g Ballon",
    );
    expect(describeFault({ ...round, fault })).toBe(
      "Der Ballon zieht hoch: Die Waage zeigt 200 g zu wenig.",
    );
    expect(describeError(930, 900)).toBe("30 g zu viel");
    expect(formatGrams(-200)).toBe("−200 g");
  });
});

describe("Schälmaschine", () => {
  const details: PeelerDetails = {
    figureCount: 4,
    rounds: [{ from: 0, endsAt: 90 }],
    moves: [
      { step: 0, height: 1, speed: 0 },
      { step: 70, height: 1, speed: -1 / 14 },
    ],
    results: [{ gains: [4, 20, 0, 0], peeled: [2, 3], bravest: [1] }],
  };
  const outside = { ...createPawn(0, 0), freeSteps: 9 };
  const inside = createPawn(0, 0);
  const pawns = [outside, outside, inside, inside];

  test("says who is still in, and later what they have got", () => {
    const round = peeler.start(details, 4);
    expect(readCards(round, { pawns, seenStep: 60 })).toEqual([
      "ist raus",
      "ist raus",
      "ist drin",
      "ist drin",
    ]);
    expect(readCards(round, { pawns })).toEqual([
      "4 Kohle (+4)",
      "20 Kohle (+20)",
      "geschält",
      "geschält",
    ]);
  });

  test("answers a rattling, a blow and the money, once each", () => {
    const rattling: PeelerDetails = {
      ...details,
      moves: [
        { step: 0, height: 1, speed: 0 },
        { step: 61, height: 1, speed: 0, isAlarm: true },
        { step: 70, height: 1, speed: -1 / 14 },
      ],
    };
    const round = peeler.start(rattling, 4);
    const told: string[] = [];
    for (let seenStep = 55; seenStep < 100; seenStep++) {
      const [now, before] = [seenStep, seenStep - 1].map((one) =>
        createMoment({ pawns, seenStep: one }),
      ) as [Moment, Moment];
      for (const one of round.findHappenings?.(now, before) ?? []) {
        told.push(`${seenStep} ${one.kind} ${one.position} ${one.text ?? ""}`);
      }
    }
    expect(told).toEqual([
      "61 WARN 2 ",
      "61 WARN 3 ",
      "84 HIT 2 Geschält!",
      "84 HIT 3 Geschält!",
      "90 BRING 0 ",
      "90 BRING 1 Doppelt!",
    ]);
    const readAt = (seenStep: number) =>
      round.readScore?.(1, createMoment({ pawns, seenStep }))?.value;
    expect([readAt(89), readAt(90)]).toEqual([0, 20]);
  });

  test("stops counting once the roller has hit", () => {
    const round = peeler.start(details, 4);
    const readAt = (seenStep: number) =>
      Number(round.readMeter(createMoment({ seenStep })).value);
    expect(readAt(60)).toBeGreaterThan(readAt(45));
    expect(readAt(89)).toBe(readAt(200));
  });

  test("names whoever lost some skin, and whoever got it twice", () => {
    expect(tellPeelerNews(details, 80, names)).toBe("");
    expect(tellPeelerNews(details, 95, names)).toBe(
      "Lena und Tom sind geschält. Das Doppelte für Jonas.",
    );
  });
});
