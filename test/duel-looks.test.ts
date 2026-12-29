import { describe, expect, test } from "vitest";
import {
  describeBreak,
  marketBell,
} from "../src/client/minigames/market-bell/market-bell.ts";
import type { MinigameRound } from "../src/client/minigames/minigame.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import { palletSumo } from "../src/client/minigames/pallet-sumo/pallet-sumo.ts";
import {
  marketBell as marketBellRules,
  type MarketBellEvent,
} from "../src/shared/minigames/market-bell.ts";
import {
  type FallReason,
  type PalletSumoDetails,
  palletSumo as sumoRules,
} from "../src/shared/minigames/pallet-sumo.ts";
import { createPawn, type Pawn } from "../src/shared/movement.ts";

const waiting: Moment = {
  phase: "PLAYING",
  startsIn: 0,
  step: 100,
  seenStep: 95,
  pawns: [],
  winners: [],
};

function describeBoth(
  round: MinigameRound,
  pawns: readonly Pawn[],
  changes: Partial<Moment> = {},
): string[] {
  const moment = { ...waiting, pawns, ...changes };
  return pawns.map((_, position) => round.describePawn(position, moment));
}

test("a few words and the keys have to be enough", () => {
  for (const { explanation, keys } of [palletSumo, marketBell]) {
    // There are only a few seconds to read it.
    expect(explanation.split(/\s/).length).toBeLessThanOrEqual(16);
    expect(keys.length).toBeLessThanOrEqual(3);
  }
});

describe("Palettensumo says", () => {
  const details: PalletSumoDetails = { breaks: [], falls: [] };
  const inside = createPawn(0, 0);
  const atEdge = createPawn(3.6, 0);
  const inWater = { ...inside, y: -4 };
  const fall = (loser: 0 | 1, step: number, reason: FallReason = "SHOVED") => ({
    loser,
    step,
    reason,
  });

  test("who is dry, who is wet and who is about to be", () => {
    const round = palletSumo.start(details, 2);
    expect(describeBoth(round, [inside, atEdge])).toEqual([
      "noch trocken",
      "am Abgrund",
    ]);
    round.update({ ...details, falls: [fall(0, 20)] });
    expect(describeBoth(round, [inside, inWater])).toEqual([
      "klatschnass",
      "geht baden",
    ]);
    const onHook = { ...inside, y: 3 };
    expect(describeBoth(round, [onHook])).toEqual(["am Haken"]);
  });

  test("how it stands, and who got the point for what", () => {
    const round = palletSumo.start(details, 2);
    const at = (seenStep: number, falls: PalletSumoDetails["falls"]) => {
      round.update({ ...details, falls });
      const pawns = [inside, inside];
      return { ...waiting, pawns, step: seenStep, seenStep };
    };
    const falls = [fall(1, 100)];
    const now = at(115, falls);
    expect(round.readMeter(now)).toEqual({
      value: "1:0",
      caption: "3 Punkte gewinnen",
    });
    expect(round.readBreak?.(now, ["Mia", "Tom"])).toMatchObject({
      kind: "RESULT",
      title: "Punkt für Mia!",
      reason: "Mia schubst Tom ins Wasser.",
      winner: 0,
    });
    const reasonOf = (reason: FallReason) =>
      round.readBreak?.(at(115, [fall(1, 100, reason)]), ["Mia", "Tom"])
        ?.reason;
    expect(reasonOf("BROKE")).toBe("Tom stand auf dem falschen Brett.");
    expect(reasonOf("FAR")).toBe("Tom ist zu weit gelaufen.");
    const next = at(100 + sumoRules.breakSteps + 1, falls);
    expect(round.readBreak?.(next, ["Mia", "Tom"])).toBeUndefined();
    expect(round.isDecisive?.(next)).toBe(false);
    const late = at(500, [fall(1, 100), fall(1, 300)]);
    expect(round.isDecisive?.(late)).toBe(true);
  });

  test("who takes a bath, and who still stands", () => {
    const round = palletSumo.start(details, 2);
    round.update({ ...details, falls: [20, 40, 60].map((at) => fall(1, at)) });
    const over = { phase: "RANKING", winners: [0] } as const;
    expect(describeBoth(round, [inside, inWater], over)).toEqual([
      "steht noch",
      "säuft ab",
    ]);
    expect(palletSumo.describeExit(["Tom"])).toBe("Tom geht baden.");
    expect(palletSumo.describeExit(["Tom", "Mia"])).toBe(
      "Tom und Mia gehen baden.",
    );
  });
});

describe("Marktglocke says", () => {
  const names = ["Mia", "Tom"];
  const log: MarketBellEvent[] = [
    { step: 20, signal: "HORN" },
    { step: 30, reason: "FOOLED", winner: 0 },
    { step: 80, signal: "BELL" },
    { step: 91, reason: "FASTER", winner: 1, milliseconds: 358 },
  ];
  const tell = (seenStep: number) => describeBreak(log, seenStep, names);

  test("who got the point and why, and then what comes next", () => {
    expect(tell(25)).toBeUndefined();
    // First of all, everybody has to see the blow itself.
    expect(tell(31)).toBeUndefined();
    expect(tell(45)).toMatchObject({
      kind: "RESULT",
      title: "Punkt für Mia!",
      reason: "Tom fällt auf die Hupe rein.",
      outlook: "Mia führt 1:0.",
      winner: 0,
    });
    // A round that has begun is more important than the last one.
    expect(tell(91 + 30)).toMatchObject({ title: "Punkt für Tom!" });
    expect(tell(91 + marketBellRules.breakLength - 5)).toMatchObject({
      kind: "NEXT",
      title: "Runde 3",
      reason: "Es steht 1:1.",
    });
    expect(tell(91 + marketBellRules.breakLength + 1)).toBeUndefined();
  });

  test("that nobody got a point, and what else can happen", () => {
    const last = (event: MarketBellEvent) =>
      describeBreak([...log, event], event.step + 15, names);
    expect(last({ step: 250, reason: "BOTH_FOOLED" })).toMatchObject({
      title: "Kein Punkt!",
      reason: "Beide reingefallen.",
    });
    // Without a noise, nobody can blame the pan.
    expect(last({ step: 250, reason: "FOOLED", winner: 0 })).toMatchObject({
      reason: "Tom zuckt ganz ohne Grund.",
      outlook: "Mia fehlt noch ein Punkt.",
    });
    expect(last({ step: 250, reason: "LOT", winner: 1 })).toMatchObject({
      kind: "END",
      title: "Tom gewinnt 2:1!",
    });
  });

  test("how it has ended, for as long as the ranking lets it", () => {
    const won: MarketBellEvent[] = [
      ...log,
      { step: 250, reason: "FASTER", winner: 1, milliseconds: 300 },
      { step: 350, reason: "FASTER", winner: 1, milliseconds: 358 },
    ];
    for (const step of [365, 350 + 200]) {
      expect(describeBreak(won, step, names)).toEqual({
        kind: "END",
        title: "Tom gewinnt 3:1!",
        reason: "Tom trifft nach 0,36 Sekunden.",
        winner: 1,
      });
    }
    // One point is missing for both, so the next round is the last one.
    const even = [...log, { ...won[4]!, winner: 0 }, { ...won[5]!, winner: 1 }];
    expect(
      describeBreak(
        even as MarketBellEvent[],
        350 + marketBellRules.breakLength - 5,
        names,
      ),
    ).toMatchObject({ title: "Entscheidung!", isDecisive: true });
  });

  test("who was awake in the end", () => {
    const round = marketBell.start({ log }, 2);
    const pawns = [createPawn(-1, 0), createPawn(1, 0)];
    const winners = [0];
    expect(describeBoth(round, pawns, { phase: "RANKING", winners })).toEqual([
      "hellwach",
      "hört Glocken",
    ]);
  });

  test("the score as it is on the screen, not as the server knows it", () => {
    const round = marketBell.start({ log }, 2);
    const readAt = (seenStep: number) =>
      round.readMeter({ ...waiting, step: 300, seenStep }).value;
    expect([29, 31, 90, 92].map(readAt)).toEqual(["0:0", "1:0", "1:0", "1:1"]);
    const pawns = [createPawn(-1, 0), createPawn(1, 0)];
    expect(describeBoth(round, pawns, { seenStep: 92 })).toEqual([
      "ein Treffer",
      "ein Treffer",
    ]);
    expect(describeBoth(round, pawns, { seenStep: 10 })).toEqual([
      "kein Treffer",
      "kein Treffer",
    ]);
  });
});
