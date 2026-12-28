import { describe, expect, test } from "vitest";
import type { Moment } from "../src/client/minigames/moment.ts";
import { sewer } from "../src/client/minigames/sewer/sewer.ts";
import {
  createSewerPawns,
  findRowZ,
  sewer as rules,
} from "../src/shared/minigames/sewer.ts";
import type { Pawn } from "../src/shared/movement.ts";

const details = { seed: 1, figureCount: 4 };
const round = sewer.start(details, 4);
const [pawn] = createSewerPawns(1, 4) as [Pawn];

function describePawn(own: Pawn, changes: Partial<Moment> = {}): string {
  const moment: Moment = {
    phase: "PLAYING",
    startsIn: 0,
    step: 100,
    seenStep: 96,
    pawns: [own],
    winners: [],
    ...changes,
  };
  return round.describePawn(0, moment);
}

describe("what the cards say", () => {
  test("counts the dents", () => {
    const rows = [0, 1, 2].map((row) => ({ ...pawn, z: findRowZ(row) }));
    expect(rows.map((own) => describePawn(own))).toEqual([
      "blitzsauber",
      "eine Beule",
      "zwei Beulen",
    ]);
  });

  test("whoever was just hit says so", () => {
    const hit = { ...pawn, velocityZ: rules.throwSpeed };
    expect(describePawn(hit)).toBe("Aua!");
  });

  test("whoever is out swims, no matter what happens afterwards", () => {
    const gone = { ...pawn, y: -5 };
    expect(describePawn(gone)).toBe("badet");
    expect(describePawn(gone, { phase: "RANKING" })).toBe("badet");
    const winner = { phase: "RANKING", winners: [0] } as const;
    expect(describePawn(pawn, winner)).toBe("trocken");
  });
});

test("the clock stops with the ride", () => {
  const moment = { phase: "PLAYING", startsIn: 0, pawns: [], winners: [] };
  const readAt = (step: number) =>
    round.readMeter({ ...moment, phase: "PLAYING", step, seenStep: step });
  expect(readAt(30 * 42)).toMatchObject({ value: "0:42" });
  round.update({ ...details, endsAt: 30 * 12 });
  expect(readAt(30 * 42)).toEqual({ value: "0:12", caption: "Brühe 22 km/h" });
});

test("several at once go swimming together", () => {
  expect(sewer.describeExit(["Tom"])).toBe("Tom geht baden.");
  expect(sewer.describeExit(["Mia", "Tom"])).toBe(
    "Mia und Tom gehen zusammen baden.",
  );
});
