import { expect, test } from "vitest";
import { createFlySwatterSounds } from "../../src/client/minigames/fly-swatter/sounds.ts";
import type {
  Insect,
  InsectKind,
} from "../../src/shared/minigames/cake-guests.ts";
import {
  Cake,
  createSwatters,
  findStrikeEnd,
} from "../../src/shared/minigames/fly-swatter.ts";
import { listenToGame } from "./listen-to-game.ts";

const pawns = createSwatters(4);
function open() {
  const cake = new Cake({ figureCount: 4, insects: [], kills: [], holes: [] });
  return { cake, show: listenToGame(createFlySwatterSounds(cake), pawns) };
}
const change = (marks: readonly number[]) =>
  pawns.map((pawn, position) =>
    position === 0 ? { ...pawn, ride: { gauges: [], marks } } : pawn,
  );
const sit = (kind: InsectKind): Insect => ({
  id: 0,
  kind,
  x: 0,
  z: 0,
  landsAt: 100,
  from: 0,
});

test("a fly only hums in the air, a wasp all the time", () => {
  for (const [kind, isHeard] of [
    ["FLY", false],
    ["BLUEBOTTLE", false],
    ["WASP", true],
  ] as const) {
    const { cake, show } = open();
    cake.details = { ...cake.details, insects: [sit(kind)] };
    expect(show({ step: 90 }).loops).toHaveLength(1);
    expect(show({ step: 130 }).loops).toHaveLength(isHeard ? 1 : 0);
  }
});

test.each([
  [1, "Fliegenklatsche smack"],
  [2, "Fliegenklatsche cream"],
  [3, "Fliegenklatsche clack"],
  [4, "Fliegenklatsche sting"],
])("a strike sounds like what it was good for (%i)", (outcome, name) => {
  const { show } = open();
  show({ step: 1 });
  const falling = show({ step: 2, pawns: change([1, 0, 0, 0, 0, 1]) });
  expect(falling.names).toEqual(["Fliegenklatsche swish"]);
  const down = change([5, outcome, 0, 0, 0, 1]);
  expect(show({ step: 6, pawns: down }).names).toEqual([name]);
  expect(show({ step: 7, pawns: down }).names).toEqual([]);
});

test("the swatter comes out of the cream with a plop, and a hand gets thin", () => {
  const { show } = open();
  const end = findStrikeEnd("MISS");
  show({ step: 1, pawns: change([end - 9, 2, 0, 0, 0, 0]) });
  const out = show({ step: 3, pawns: change([end - 7, 2, 0, 0, 0, 0]) });
  expect(out.names).toEqual(["Fliegenklatsche plop"]);
  show({ step: 20, pawns: change([0, 0, 9, 0, 0, 0]) });
  const thin = show({ step: 21, pawns: change([0, 0, 8, 0, 0, 0]) });
  expect(thin.names).toEqual(["Fliegenklatsche deflates"]);
});
