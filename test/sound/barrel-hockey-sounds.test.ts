import { expect, test } from "vitest";
import { createBarrelHockeySounds } from "../../src/client/minigames/barrel-hockey/sounds.ts";
import {
  createBarrelHockeyRules,
  doubleStep,
  type Goal,
  lastStep,
} from "../../src/shared/minigames/barrel-hockey.ts";
import { idle, type Input, type Pawn } from "../../src/shared/movement.ts";
import { createRandom } from "../../src/shared/random.ts";
import { listenToGame } from "./listen-to-game.ts";

/** The barrel on the ice, across the way it is kicked along. */
interface Shot {
  readonly x?: number;
  readonly z?: number;
  readonly velocityX?: number;
  readonly turns?: number;
}

/** Plays by the real rules, and hears every step of it. */
function startRound(
  shot: Shot | undefined,
  places: Readonly<Record<number, Partial<Pawn>>> = {},
) {
  const rules = createBarrelHockeyRules({
    figureCount: 4,
    random: createRandom(1),
  });
  let pawns = rules.pawns.map((pawn, position): Pawn => ({
    ...pawn,
    // Whoever does not matter waits in a corner.
    x: (position % 2 ? 1 : -1) * (5.5 - 1.05 * Math.floor(position / 2)),
    z: -2.9,
    ...places[position],
  }));
  if (shot) {
    const { x = 0, z = 0, velocityX = 0, turns = 0 } = shot;
    const [first, ...others] = pawns as [Pawn, ...Pawn[]];
    const gauges = [x, 0, z, velocityX, 0, 0, turns, 0, 0];
    pawns = [{ ...first, ride: { gauges, marks: [4, 0, 0, -1] } }, ...others];
  }
  const show = listenToGame(createBarrelHockeySounds(rules.rink), pawns);
  const names: string[] = [];
  let step = 0;
  return {
    rules,
    show,
    names,
    pass(count: number, steer: Readonly<Record<number, Partial<Input>>> = {}) {
      const loops = new Set<string>();
      for (; count > 0; count--) {
        const inputs = pawns.map((_, at) => ({ ...idle, ...steer[at] }));
        pawns = rules.step(pawns, inputs, ++step);
        const heard = show({ step, seenStep: step, pawns });
        names.push(
          ...heard.names.map((name) => name.replace("Fasshockey ", "")),
        );
        for (const name of heard.loops) loops.add(name);
      }
      return [...loops];
    },
  };
}

test("a new barrel comes down once", () => {
  const { names, pass } = startRound(undefined);
  pass(45);
  expect(names).toEqual(["barrel comes down"]);
});

test("a barrel rolls to its side, and slides lengthwise", () => {
  const rolling = startRound({ velocityX: 4 });
  expect(rolling.pass(5)).toEqual(["Fasshockey barrel rolls"]);
  const sliding = startRound({ velocityX: 4, turns: 0.25 });
  expect(sliding.pass(5)).toEqual(["Fasshockey barrel slides"]);
  expect(startRound({}).pass(5)).toEqual([]);
});

test("a kick is no wall, and a wall is no body", () => {
  const kicked = startRound({}, { 0: { x: -1, z: 0, facingX: 1, facingZ: 0 } });
  kicked.pass(1, { 0: { x: 1, shove: true } });
  expect(kicked.names).toEqual(["kick"]);

  const wall = startRound({ x: 4.5, z: 2.9, velocityX: 6 });
  wall.pass(12);
  expect(wall.names).toEqual(["boards"]);

  const body = startRound({ velocityX: 5 }, { 1: { x: 1.8, z: 0 } });
  body.pass(12);
  expect(body.names).toContain("body check");
  expect(body.names).not.toContain("boards");
  expect(body.names).not.toContain("flat");
});

test("a fast barrel flattens somebody, and that is heard once", () => {
  const { names, pass } = startRound(
    { velocityX: 10.5 },
    { 1: { x: 2.2, z: 0 } },
  );
  pass(25);
  expect(names.filter((name) => name === "flat")).toHaveLength(1);
});

test("every goal blows the horn once, also if the page opens later", () => {
  const { rules, show } = startRound({});
  const goal: Goal = {
    step: 100,
    team: 0,
    by: 0,
    worth: 1,
    barrel: 0,
    number: 0,
  };
  const { rink } = rules;
  show({ step: 101 });
  rink.details = { ...rink.details, goals: [goal] };
  expect(show({ step: 102 }).names).toEqual(["Fasshockey goal"]);
  expect(show({ step: 103 }).names).toEqual([]);
  const later = listenToGame(createBarrelHockeySounds(rink), []);
  expect(later({ step: 104 }).names).toEqual([]);
});

test("the last seconds are announced, and overtime only comes if needed", () => {
  const { rules, show } = startRound({});
  const { rink } = rules;
  show({ step: doubleStep - 1 });
  expect(show({ step: doubleStep }).names).toEqual(["Fasshockey double goals"]);
  show({ step: lastStep - 1 });
  expect(show({ step: lastStep }).names).toEqual(["Fasshockey overtime"]);
  show({ step: lastStep - 1 });
  const goal: Goal = {
    step: 100,
    team: 0,
    by: 0,
    worth: 1,
    barrel: 0,
    number: 0,
  };
  rink.details = { ...rink.details, goals: [goal] };
  show({ step: lastStep - 1 });
  expect(show({ step: lastStep }).names).toEqual([]);
});
