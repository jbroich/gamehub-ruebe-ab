import { expect, test } from "vitest";
import { cranePull } from "../src/client/minigames/crane-pull/crane-pull.ts";
import { crosscut } from "../src/client/minigames/crosscut/crosscut.ts";
import { floodlight } from "../src/client/minigames/floodlight/floodlight.ts";
import { juicePress } from "../src/client/minigames/juice-press/juice-press.ts";
import { nightWatchman } from "../src/client/minigames/night-watchman/night-watchman.ts";
import { peeler } from "../src/client/minigames/peeler/peeler.ts";
import { riggedScales } from "../src/client/minigames/rigged-scales/rigged-scales.ts";
import type { Demo } from "../src/client/minigames/minigame.ts";
import {
  type CranePullDetails,
  findHeights,
  teamOf as craneTeamOf,
} from "../src/shared/minigames/crane-pull.ts";
import {
  type CrosscutDetails,
  findCrew,
  readMallet,
  readSaw,
  teamOf,
} from "../src/shared/minigames/crosscut.ts";
import {
  countGuards,
  type FloodlightDetails,
  readThief,
} from "../src/shared/minigames/floodlight.ts";
import {
  type JuicePressDetails,
  readFlatSteps,
} from "../src/shared/minigames/juice-press.ts";
import type { NightWatchmanDetails } from "../src/shared/minigames/night-watchman.ts";
import type { PeelerDetails } from "../src/shared/minigames/peeler.ts";
import type { RiggedScalesDetails } from "../src/shared/minigames/rigged-scales.ts";
import type { MinigameRules } from "../src/shared/minigames/rules.ts";
import type { Pawn } from "../src/shared/movement.ts";

// What every demo has to be like is in demos.test.ts. Here is what these want to
// tell.

/** Runs a demo from its beginning to its end. */
function playDemo(
  demo: Demo,
  figureCount: number,
  own: number,
  watch: (pawns: readonly Pawn[], step: number, rules: MinigameRules) => void,
) {
  const round = demo.start(figureCount, own);
  let { pawns } = round.rules;
  for (let step = 1; step <= round.length; step++) {
    pawns = round.rules.step(pawns, round.steer(pawns, step), step);
    watch(pawns, step, round.rules);
  }
  return round;
}

test("Saftpresse shows how somebody survives, and how not", () => {
  for (const figureCount of [4, 6]) {
    for (let own = 0; own < figureCount; own++) {
      const flat = new Set<number>();
      let juice = 0;
      let firstHit = Infinity;
      const demo = juicePress.demo as Demo;
      const { star } = demo.start(figureCount, own);
      playDemo(demo, figureCount, own, (pawns, step, rules) => {
        ({ juice } = rules.details as JuicePressDetails);
        if (readFlatSteps(pawns[star] as Pawn) === 1) {
          firstHit = Math.min(firstHit, step);
        }
        pawns.forEach((pawn, at) => {
          if (readFlatSteps(pawn) > 0) flat.add(at);
        });
      });
      expect(juice).toBeGreaterThan(0);
      const isOperator = star < figureCount / 3;
      // Whoever runs survives the first plate, and not the second one.
      if (!isOperator) expect(firstHit).toBeGreaterThan(200);
      if (!isOperator) expect(flat.has(star)).toBe(true);
    }
  }
});

test("Flutlicht shows a crate that gets away, and somebody who does not", () => {
  for (const figureCount of [4, 5, 6]) {
    for (let own = 0; own < figureCount; own++) {
      const demo = floodlight.demo as Demo;
      const { star } = demo.start(figureCount, own);
      const isGuard = star < countGuards(figureCount);
      const story: string[] = [];
      let details: FloodlightDetails | undefined;
      playDemo(demo, figureCount, own, (pawns, _, rules) => {
        details = rules.details as FloodlightDetails;
        const { hasLoot, caughtSteps } = readThief(pawns[star] as Pawn);
        const now = caughtSteps > 0 ? "CAUGHT" : hasLoot ? "LOADED" : "FREE";
        if (!isGuard && story.at(-1) !== now) story.push(now);
      });
      expect(details?.caught).toBeGreaterThan(0);
      expect(details?.stolen).toBeGreaterThan(0);
      if (!isGuard) {
        expect(story.slice(0, 4)).toEqual(["FREE", "LOADED", "FREE", "CAUGHT"]);
      }
    }
  }
});

test("Baumsäge shows how it works, and how it jams", () => {
  for (const figureCount of [4, 6]) {
    for (let own = 0; own < figureCount; own++) {
      const demo = crosscut.demo as Demo;
      const crew = findCrew(teamOf(own, figureCount), figureCount);
      let jams = 0;
      let stuckSteps = 0;
      let last: readonly Pawn[] = [];
      playDemo(demo, figureCount, own, (pawns, _, { details }) => {
        expect((details as CrosscutDetails).figureCount).toBe(figureCount);
        if (readSaw(pawns, crew).jamSteps > 0) jams++;
        if (readMallet(pawns[own] as Pawn).isStuck) stuckSteps++;
        last = pawns;
      });
      const isOnTop = own === crew.top;
      expect(jams > 0).toBe(!isOnTop);
      if (isOnTop) {
        expect(stuckSteps).toBeGreaterThan(0);
        expect(readMallet(last[own] as Pawn).hits).toBeGreaterThan(2);
      }
      expect(readSaw(last, crew).depth).toBeGreaterThan(0.25);
    }
  }
});

test("Falsche Waage shows who adds up, and who forgets it", () => {
  for (const figureCount of [2, 4, 6]) {
    for (let own = 0; own < figureCount; own++) {
      let bill: RiggedScalesDetails["results"] = [];
      let billedAt = Infinity;
      const demo = riggedScales.demo as Demo;
      const { length } = playDemo(demo, figureCount, own, (_, step, rules) => {
        bill = (rules.details as RiggedScalesDetails).results;
        if (bill.length > 0) billedAt = Math.min(billedAt, step);
      });
      expect(bill[0]?.winners).toEqual([own]);
      expect(bill[0]?.weights.some((weight = 0) => weight <= 620)).toBe(true);
      // Everybody has to be able to read it.
      expect(length - billedAt).toBeGreaterThan(75);
    }
  }
});

test("Schälmaschine shows a bluff, a brave one and a peeled one", () => {
  for (const figureCount of [2, 3, 4, 5, 6]) {
    for (let own = 0; own < figureCount; own++) {
      let details: PeelerDetails | undefined;
      const demo = peeler.demo as Demo;
      let alarms = 0;
      const round = playDemo(demo, figureCount, own, (_, step, rules) => {
        details = rules.details as PeelerDetails;
        const isNew = details.moves.at(-1)?.step === step;
        if (isNew && details.moves.at(-1)?.isAlarm) alarms++;
      });
      const [first, second] = details?.results ?? [];
      expect(alarms).toBeGreaterThan(2);
      expect(first).toMatchObject({ bravest: [own], peeled: [] });
      expect(second?.peeled).toEqual([own]);
      expect(round.captions).toHaveLength(4);
    }
  }
});

test("Kranziehen shows a pull too early, and a hammer that gets stuck", () => {
  for (const figureCount of [2, 4, 6]) {
    for (let own = 0; own < figureCount; own++) {
      const demo = cranePull.demo as Demo;
      const stumbles: number[] = [];
      let details: CranePullDetails | undefined;
      playDemo(demo, figureCount, own, (pawns, step, rules) => {
        details = rules.details as CranePullDetails;
        pawns.forEach((pawn, position) => {
          const { staggerSteps } = pawn;
          const isNew = staggerSteps > 0 && !stumbles.includes(position);
          if (isNew) stumbles.push(position);
          if (position === own && staggerSteps > 0) {
            expect(step).toBeLessThan(140);
          }
        });
      });
      const team = craneTeamOf(own, figureCount);
      expect(stumbles).toContain(own);
      // The whole other team pulls at the cross.
      expect(stumbles).toHaveLength(1 + figureCount / 2);
      const heights = findHeights(details?.verdicts ?? []);
      expect(heights[team]).toBeGreaterThan((heights[1 - team] ?? 0) + 0.2);
    }
  }
});

test("Nachtwächter shows a sack that gets out, and somebody who moves", () => {
  for (const figureCount of [2, 3, 4, 5, 6]) {
    for (let own = 0; own < figureCount; own++) {
      let details: NightWatchmanDetails | undefined;
      let homeAt = Infinity;
      const demo = nightWatchman.demo as Demo;
      const round = playDemo(demo, figureCount, own, (_, step, rules) => {
        details = rules.details as NightWatchmanDetails;
        const isHome = (details.thieves[own]?.bags ?? 0) > 0;
        if (isHome) homeAt = Math.min(homeAt, step);
      });
      expect(homeAt).toBeLessThan(round.length - 25);
      expect(details?.thieves[own]?.catches).toBe(0);
      expect(details?.thieves.some(({ catches }) => catches > 0)).toBe(true);
      expect(round.captions).toHaveLength(4);
    }
  }
});
