import { describe, expect, test } from "vitest";
import {
  describeResult,
  marketBell,
} from "../src/client/minigames/market-bell/market-bell.ts";
import type { MinigameRound } from "../src/client/minigames/minigame.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import { palletSumo } from "../src/client/minigames/pallet-sumo/pallet-sumo.ts";
import type { MarketBellEvent } from "../src/shared/minigames/market-bell.ts";
import {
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
  const details: PalletSumoDetails = { breaks: [], baths: [0, 0] };
  const inside = createPawn(0, 0);
  const atEdge = createPawn(3.6, 0);
  const inWater = { ...inside, y: -4 };

  test("who is dry, who is wet and who is about to be", () => {
    const round = palletSumo.start(details, 2);
    expect(describeBoth(round, [inside, atEdge])).toEqual([
      "noch trocken",
      "am Abgrund",
    ]);
    round.update({ ...details, baths: [1, 0] });
    expect(describeBoth(round, [inside, inWater])).toEqual([
      "klatschnass",
      "geht baden",
    ]);
    const onHook = { ...inside, y: 3 };
    expect(describeBoth(round, [onHook])).toEqual(["am Haken"]);
  });

  test("how much of the pallet is left", () => {
    const round = palletSumo.start(details, 2);
    const { plankCount } = sumoRules;
    expect(round.readMeter(waiting)).toEqual({
      value: String(plankCount),
      caption: "Bretter",
    });
    const sides = ["LEFT", "RIGHT", "LEFT", "RIGHT"] as const;
    const breaks = [...sides, ...sides].map((side) => ({ side, step: 90 }));
    round.update({ ...details, breaks });
    expect(round.readMeter(waiting)).toEqual({ value: "1", caption: "Brett" });
    // The other one is shown in the past, but there is only one pallet.
    round.update({ ...details, breaks: [{ side: "LEFT", step: 98 }] });
    expect(round.readMeter(waiting).value).toBe(String(plankCount - 1));
  });

  test("who takes a bath, and who still stands", () => {
    const round = palletSumo.start(details, 2);
    round.update({ ...details, baths: [0, 2], loser: 1 });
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
    { step: 140, signal: "PAN" },
    { step: 150, reason: "BOTH_FOOLED" },
    { step: 190, reason: "FOOLED", winner: 0 },
  ];
  const tell = (seenStep: number) => describeResult(log, seenStep, names);

  test("who won the last round and why, until the next noise", () => {
    expect(tell(25)).toBe("");
    expect(tell(40)).toBe("Tom fällt auf die Hupe rein.");
    expect(tell(85)).toBe("");
    expect(tell(100)).toBe("Tom trifft nach 0,36 Sekunden.");
    expect(tell(160)).toBe("Beide reingefallen. Kein Punkt.");
    // Without a noise, nobody can blame the pan.
    expect(tell(200)).toBe("Tom zuckt ganz ohne Grund.");
  });

  test("who was awake in the end", () => {
    const round = marketBell.start({ log }, 2);
    const pawns = [createPawn(-1, 0), createPawn(1, 0)];
    const describeRanking = (winners: number[]) =>
      describeBoth(round, pawns, { phase: "RANKING", winners });
    expect(describeRanking([0])).toEqual(["hellwach", "hört Glocken"]);
    expect(describeRanking([0, 1])).toEqual(["halb wach", "halb wach"]);
    expect(marketBell.verdicts.draw).toBeTruthy();
  });

  test("the score as it is on the screen, not as the server knows it", () => {
    const round = marketBell.start({ log }, 2);
    const readAt = (seenStep: number) =>
      round.readMeter({ ...waiting, step: 300, seenStep }).value;
    expect([29, 31, 90, 92, 200].map(readAt)).toEqual([
      "0:0",
      "1:0",
      "1:0",
      "1:1",
      "2:1",
    ]);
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
