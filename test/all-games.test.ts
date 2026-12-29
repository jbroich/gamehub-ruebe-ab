import { expect, test } from "vitest";
import { minigames as looks } from "../src/client/minigames/list.ts";
import { minigames } from "../src/server/minigames/list.ts";
import { playWithBots } from "./play-with-bots.ts";

test("there are 44 games in four kinds, and every page can show them", () => {
  const counts = new Map<string, number>();
  for (const { kind } of minigames) {
    counts.set(kind, (counts.get(kind) ?? 0) + 1);
  }
  expect(Object.fromEntries(counts)).toEqual({
    EVERYONE: 22,
    EVEN_TEAMS: 8,
    UNEVEN_TEAMS: 8,
    DUEL: 6,
  });
  const ids = minigames.map(({ id }) => id).toSorted();
  expect(ids).toEqual(Object.keys(looks).toSorted());
});

test.each(minigames.map((game) => [game.id, game] as const))(
  "%s can be played to its end by bots",
  (_, game) => {
    const count = game.kind === "DUEL" ? 2 : 4;
    const bots = Array.from({ length: count }, () => "AVERAGE" as const);
    const { rules } = playWithBots(game, 1, bots);
    expect(rules.isOver).toBe(true);
    expect(rules.rank().flat().toSorted()).toEqual([...bots.keys()]);
  },
  30_000,
);
