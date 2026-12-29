import { expect, test } from "vitest";
import { createSausageRopeSounds } from "../../src/client/minigames/sausage-rope/sounds.ts";
import {
  createSausageRopeRules,
  planSwings,
} from "../../src/shared/minigames/sausage-rope.ts";
import { idle, type Pawn } from "../../src/shared/movement.ts";
import { createRandom } from "../../src/shared/random.ts";
import { listenToGame } from "./listen-to-game.ts";

test("every sweep slaps when it is to be seen, and every surprise is announced", () => {
  const seed = 2;
  const plan = planSwings(createRandom(seed));
  const rules = createSausageRopeRules({
    figureCount: 2,
    random: createRandom(seed),
  });
  const show = listenToGame(createSausageRopeSounds(rules.row), rules.pawns);
  const heard = new Map<string, number[]>();
  const states: (readonly Pawn[])[] = [rules.pawns];
  const last = Math.max(...plan.map(({ fall }) => fall?.to ?? 0));
  for (let step = 1; step <= last + 6; step++) {
    const inputs = [idle, { ...idle, jump: step % 2 === 0 }];
    states.push(rules.step(states.at(-1) ?? [], inputs, step));
    const seenStep = Math.max(0, step - 6);
    const pawns = states[seenStep] ?? rules.pawns;
    for (const { name } of show({ step, seenStep, pawns }).played) {
      heard.set(name, [...(heard.get(name) ?? []), seenStep]);
    }
  }
  const sweeps = plan.flatMap(({ fall }) => fall?.to ?? []);
  expect(heard.get("Wurstspringen slap")).toEqual(
    sweeps.toSorted((one, other) => one - other),
  );
  const waits = plan.filter(({ fall, topAt }) => fall && fall.from > topAt);
  expect(heard.get("Wurstspringen hesitates")).toEqual(
    waits.map(({ topAt }) => topAt + 2),
  );
  expect(heard.get("Wurstspringen second chain")).toHaveLength(1);
  expect(heard.get("Wurstspringen swept away")?.length).toBeGreaterThan(12);
});
