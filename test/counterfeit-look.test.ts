import { describe, expect, test } from "vitest";
import { counterfeit } from "../src/client/minigames/counterfeit/counterfeit.ts";
import { Desk } from "../src/client/minigames/counterfeit/desk.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  counterfeit as rules,
  type CounterfeitDetails,
  createSeatedPawns,
  flaws,
  type Note,
} from "../src/shared/minigames/counterfeit.ts";
import { idle, type Pawn } from "../src/shared/movement.ts";

const details: CounterfeitDetails = {
  places: [0, 1],
  counts: [3, 1],
  sortings: [undefined, undefined],
};
const first: Note = { number: 0, shownAt: 24, flaw: "TONGUE", wear: 1 };
const second: Note = { number: 1, shownAt: 60, wear: 2 };
const [waiting] = createSeatedPawns(details.places) as [Pawn, Pawn];

describe("the notes on a page", () => {
  test("are turned over in time", () => {
    const desk = new Desk(details, { position: 0, note: first });
    expect(desk.viewAt(17, waiting)).toEqual({});
    const { lying } = desk.viewAt(21, waiting);
    expect(lying?.turnedShare).toBeCloseTo(0.5);
    expect(desk.viewAt(30, waiting)).toEqual({
      lying: { note: first, turnedShare: 1 },
    });
  });

  test("fly off at once, whatever the server says about it later", () => {
    const desk = new Desk(details, { position: 0, note: first });
    const thrown = desk.move([waiting], [{ ...idle, x: -1 }], 50)[0];
    const { lying, flying } = desk.viewAt(50, thrown);
    expect(lying).toBeUndefined();
    expect(flying).toMatchObject({ note: first, side: -1 });
    // Now the next one has arrived, but the first one is still in the air.
    desk.update(details, { position: 0, note: second });
    expect(desk.viewAt(52, thrown).flying?.note).toBe(first);
    expect(desk.viewAt(58, waiting).lying?.note).toBe(second);
  });

  test("are only known for the own player", () => {
    const desk = new Desk(details);
    expect(desk.own).toBe(-1);
    expect(desk.viewAt(50, undefined)).toEqual({});
    const pawns = createSeatedPawns(details.places);
    const press = { ...idle, x: 1 };
    // Without a note, no throw is predicted for anybody.
    const moved = desk.move(pawns, [press, press], 50);
    expect(moved.map(({ facingX }) => facingX)).toEqual([0, 0]);
  });
});

describe("what the page says", () => {
  const pawns = [waiting, { ...waiting, x: 2, staggerSteps: 20 }];
  const moment: Moment = {
    phase: "PLAYING",
    startsIn: 0,
    step: 80,
    seenStep: 76,
    pawns,
    winners: [],
  };

  test("tells how far everybody is", () => {
    const game = counterfeit.start(details, 2, { position: 0, note: first });
    expect(game.readMeter(moment)).toEqual({
      value: "3",
      caption: `von ${rules.goal} Scheinen`,
    });
    const describeAll = (changes: Partial<Moment> = {}) =>
      pawns.map((_, position) =>
        game.describePawn(position, { ...moment, ...changes }),
      );
    expect(describeAll()).toEqual(["schaut genau hin", "voller Farbe"]);
    expect(game.readScore?.(0, moment)).toEqual({ value: 3, goal: rules.goal });
    expect(describeAll({ phase: "RANKING", winners: [0] })).toEqual([
      "stinkreich",
      "muss putzen gehen",
    ]);
  });

  test("tells once who got a bag of paint", () => {
    const game = counterfeit.start(details, 2, { position: 0, note: first });
    const calm = { ...moment, pawns: [waiting, waiting] };
    expect(game.findHappenings?.(moment, calm)).toEqual([
      { kind: "HIT", position: 1, text: "Daneben!" },
    ]);
    expect(game.findHappenings?.(moment, moment)).toEqual([]);
  });

  test("explains every mistake, but only to whoever made it", () => {
    const paying = [{ ...waiting, staggerSteps: 20 }, waiting];
    for (const flaw of flaws) {
      const note = { ...first, flaw };
      const game = counterfeit.start(details, 2, { position: 0, note });
      game.update(details, { position: 0 });
      const text = game.tellNews?.({ ...moment, pawns: paying }, []) ?? "";
      expect(text).toMatch(/^Falsch! .{10,}\.$/);
      expect(game.tellNews?.(moment, [])).toBe("");
    }
    const game = counterfeit.start(details, 2, { position: 0, note: second });
    game.update(details, { position: 0 });
    expect(game.tellNews?.({ ...moment, pawns: paying }, [])).toBe(
      "Falsch! Der war echt.",
    );
  });
});
