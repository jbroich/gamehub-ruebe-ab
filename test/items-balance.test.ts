import { expect, test } from "vitest";
import { Board } from "../src/server/board.ts";
import { chooseForBot } from "../src/server/bot.ts";
import {
  countTurfs,
  type ItemKind,
  itemKinds,
  rules,
} from "../src/shared/board.ts";
import { createRandom, drawFrom } from "../src/shared/random.ts";

const gameCount = 600;
const figureCount = 4;

/**
 * Bots play against each other, but one of them has a plan for the kiosk. Who
 * that is changes with every game.
 */
function playMany(plan?: "NEVER" | "ALWAYS") {
  let planWins = 0;
  let changedByAwards = 0;
  const bought = new Map<ItemKind, number>();
  for (let seed = 0; seed < gameCount; seed++) {
    const random = createRandom(seed * 31 + 7);
    const board = new Board({ figureCount, rounds: 8, random, now: 0 });
    const planner = seed % figureCount;
    for (let now = 0; !board.placements; now += 200) {
      board.advance(now);
      const figure = board.viewFor(0).turn?.figure ?? 0;
      const decision = board.decisionOf(figure);
      if (decision) {
        let choice = chooseForBot(board.viewFor(figure), random);
        if (plan && figure === planner && decision.kind === "KIOSK") {
          const items = decision.options.filter((option) => option !== "PASS");
          choice = plan === "NEVER" ? "PASS" : drawFrom(random, items);
        }
        board.decide(figure, decision.kind, choice);
      }
      const { figures = [] } = board.requestedGame ?? {};
      const lots = new Map(figures.map((one) => [one, random()]));
      board.finishGame(
        figures
          .toSorted((a, b) => (lots.get(a) ?? 0) - (lots.get(b) ?? 0))
          .map((one) => [one]),
      );
      for (const event of board.takeEvents()) {
        if (event.type !== "ITEM_BOUGHT") continue;
        bought.set(event.item, (bought.get(event.item) ?? 0) + 1);
      }
    }
    const { figures, turfs } = board.viewFor(0);
    const scores = figures.map(
      ({ cash }, figure) => countTurfs(turfs, figure) * 1000 + cash,
    );
    const best = Math.max(...scores);
    const winners = (list: readonly number[], value: number) =>
      [...list.keys()].filter((figure) => list[figure] === value);
    const winnersInTheEnd = winners(board.placements, 1);
    if (`${winners(scores, best)}` !== `${winnersInTheEnd}`) changedByAwards++;
    if (winnersInTheEnd.includes(planner)) planWins++;
  }
  return {
    planWins: planWins / gameCount,
    changedByAwards: changedByAwards / gameCount,
    bought,
  };
}

test("every item is bought, but none all the time, and turfs still decide", () => {
  const { bought, changedByAwards } = playMany();
  const counts = itemKinds.map((item) => (bought.get(item) ?? 0) / gameCount);
  // Ten of them share the money, and only three lie on the counter.
  expect(Math.min(...counts)).toBeGreaterThan(0.08);
  expect(Math.max(...counts)).toBeLessThan(figureCount * 0.8);
  // The owner wants the awards to turn the ranking around, but only sometimes.
  expect(changedByAwards).toBeGreaterThan(0.12);
  expect(changedByAwards).toBeLessThan(0.28);
});

test("neither buying everything nor nothing decides who wins", () => {
  const fair = 1 / figureCount;
  for (const plan of ["NEVER", "ALWAYS"] as const) {
    const { planWins } = playMany(plan);
    expect(planWins, plan).toBeGreaterThan(fair - 0.09);
    expect(planWins, plan).toBeLessThan(fair + 0.09);
  }
});

test("everything at the kiosk costs less than a turf", () => {
  for (const price of Object.values(rules.itemPrices)) {
    expect(price).toBeGreaterThan(0);
    expect(price).toBeLessThan(rules.turfPrice);
  }
});
