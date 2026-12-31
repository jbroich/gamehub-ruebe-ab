import { expect, test } from "vitest";
import { minigames as looks } from "../src/client/minigames/list.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import { minigames } from "../src/server/minigames/list.ts";
import type { CarriedGag } from "../src/shared/gags.ts";
import { gagFields } from "../src/shared/minigames/gag-fields.ts";
import { gagRain, readGags } from "../src/shared/minigames/gag-rain.ts";
import { createPawn, idle, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { range } from "./bots.ts";

const wetGames = Object.keys(gagFields);

function startRound(id: string) {
  const game = minigames.find((one) => one.id === id);
  const look = looks[id];
  if (!game || !look) throw new Error(`There is no ${id}`);
  const { rules } = game.create({ figureCount: 2, random: createRandom(5) });
  return { rules, look, round: look.start(rules.details, 2) };
}

function createMoment(step: number, ...carried: (CarriedGag | undefined)[]) {
  const pawns: Pawn[] = carried.map((gag, position) => ({
    ...createPawn(position, 0),
    ...(gag && { gag }),
  }));
  const moment: Moment = {
    phase: "PLAYING",
    startsIn: 0,
    step,
    seenStep: step,
    pawns,
    winners: [],
  };
  return moment;
}

test.each(wetGames)("%s says with which key gags are used", (id) => {
  const { look } = startRound(id);
  const meanings = look.keys.map(({ meaning }) => meaning);
  expect(meanings.filter((one) => one.includes("Kram"))).toHaveLength(1);
});

test("the card says what somebody can do with it, and what it does to them", () => {
  const { round } = startRound("stocktaking");
  const glove = { id: 1, kind: "GLOVE" } as const;
  const bucket = { id: 2, kind: "BUCKET", stepsLeft: 9 } as const;
  const moment = createMoment(200, glove, bucket);
  expect(round.describePawn(0, moment)).toBe("Schubsen: Fernschlag");
  expect(round.describePawn(1, moment)).toBe("links ist rechts");
});

test("everybody reads what somebody has got, but only once", () => {
  const { round } = startRound("stocktaking");
  const glove = { id: 1, kind: "GLOVE" } as const;
  const bucket = { id: 2, kind: "BUCKET", stepsLeft: 60 } as const;
  const before = createMoment(200, undefined, undefined);
  const now = createMoment(201, glove, bucket);
  const texts = (moment: Moment, last: Moment) =>
    round.findHappenings?.(moment, last).map(({ text }) => text);
  expect(texts(now, before)).toEqual(["Boxhandschuh!", "Alles verkehrt!"]);
  expect(texts(now, now)).toEqual([]);
});

test.each(wetGames)("a page picks up in %s what the server lets fall", (id) => {
  const { rules, round } = startRound(id);
  let { pawns } = rules;
  let step = 0;
  while (readGags(rules.details).length === 0) {
    step++;
    pawns = rules.step(pawns, [idle, idle], step);
  }
  round.update(rules.details);
  const [drop] = readGags(rules.details);
  if (!drop) throw new Error("It does not rain");
  const [own, other] = pawns;
  if (!own || !other) throw new Error("There is nobody");
  const there = { ...createPawn(drop.x, drop.z), facingX: own.facingX };
  const shown = range(2).map((late) =>
    round.move([there, other], [idle, idle], drop.landsAt - 1 + late),
  );
  expect(shown[0]?.[0]?.gag).toBeUndefined();
  expect(shown[1]?.[0]?.gag).toMatchObject({ id: drop.id, kind: drop.kind });
  expect(drop.landsAt - step).toBe(gagRain.fallSteps);
});
