import { expect, test } from "vitest";
import { cleaver } from "../src/server/minigames/cleaver.ts";
import {
  type CleaverState,
  isSliced,
  readState,
} from "../src/shared/minigames/cleaver.ts";
import { countSmallerTeam } from "../src/shared/minigames/teams.ts";
import { idle, type Pawn } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";
import { playWithBots, type Trick } from "./play-with-bots.ts";

/** So late, somebody sees what happens. A bit more than a quarter second. */
const reaction = 8;
/** Whoever is this close to a blade that comes down has to do something. */
const dangerous = 2.4;

/**
 * Somebody who has understood the game: runs all the time, and gets out of the
 * way, almost always to the right side.
 */
function createPerson(position: number, seed: number, leaders: number): Trick {
  return () => {
    const random = createRandom(7 * seed + 1);
    const memory: (readonly Pawn[])[] = [];
    const states = new Map<number, CleaverState>();
    let [lane, laneUntil, escape, escapeUntil] = [0, 0, 0, 0];
    return (pawns, step) => {
      memory.push(pawns);
      if (memory.length > reaction) memory.shift();
      const me = pawns[position];
      const seen = memory[0];
      if (!me || !seen || isSliced(me)) return idle;
      const way = me.loot ? -1 : 1;
      if (step > laneUntil) {
        laneUntil = step + 25 + 40 * random();
        lane = 2.2 * (2 * random() - 1);
      }
      seen.slice(0, leaders).forEach((leader, index) => {
        const state = readState(leader);
        const isNew = state === "ANNOUNCED" && states.get(index) !== state;
        states.set(index, state);
        const gap = leader.x - me.x;
        const isFar =
          Math.abs(gap) > dangerous || Math.abs(leader.z - me.z) > dangerous;
        if (!isNew || isFar) return;
        const isRight = random() < 0.95;
        escape = gap * way > 0.2 === isRight ? -way : way;
        escapeUntil = step + 10;
      });
      const aside = lane - me.z;
      return {
        ...idle,
        x: step < escapeUntil ? escape : way,
        z: Math.abs(aside) < 0.3 ? 0 : Math.sign(aside),
      };
    };
  };
}

test.each([4, 6])("a person among the runners has to fight (%i)", (count) => {
  const leaders = countSmallerTeam(count);
  const strengths = Array.from({ length: count }, () => "AVERAGE" as const);
  let winCount = 0;
  for (let seed = 0; seed < 100; seed++) {
    const person = createPerson(leaders, seed, leaders);
    const { rules } = playWithBots(cleaver, seed, strengths, {
      [leaders]: person,
    });
    if (rules.rank()[0]?.includes(leaders)) winCount++;
  }
  // Among bots, the cleaver may win more often, because somebody always plays.
  expect(winCount).toBeGreaterThan(35);
  expect(winCount).toBeLessThan(55);
});
