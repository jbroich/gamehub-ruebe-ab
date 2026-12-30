import { Vector3 } from "three";
import { describe, expect, test, vi } from "vitest";
import {
  MinigameCamera,
  type ScreenPlace,
} from "../../src/client/scene/minigame/minigame-camera.ts";
import {
  createGameShot,
  fieldOfView,
  findFocus,
  findRush,
} from "../../src/client/scene/tray-ride/tray-ride-scenery.ts";
import { trayRide as game } from "../../src/server/minigames/tray-ride.ts";
import {
  createTrays,
  TrayRun,
  wayOf,
} from "../../src/shared/minigames/tray-ride.ts";
import { iceRamp, paceAt } from "../../src/shared/minigames/ice-ramp.ts";
import type { Pawn } from "../../src/shared/movement.ts";
import { playCrowd } from "../crowd.ts";

vi.setConfig({ testTimeout: 60_000 });

/** The upper edge of the cards with the players, as a share of the picture. */
const cardsBegin = 0.86;
/** The lower edge of the news and the score. */
const signsEnd = 0.13;

describe.each([4, 6])("while %i of them slide down", (count) => {
  const line = Array.from({ length: count }, () => "AVERAGE" as const);
  const games = [1, 2, 3].map((seed) => playCrowd(game, seed, line));

  /** @param rush How fast the camera believes that the own tray is. */
  function look(run: TrayRun, pawns: readonly Pawn[], own: number, rush = 0) {
    const camera = new MinigameCamera(fieldOfView);
    camera.setAspect(16 / 9);
    camera.show(createGameShot(run, findFocus(pawns, own), rush));
    camera.advance(0, Infinity);
    return (x: number, y: number, z: number): ScreenPlace => {
      const place = { x: 0, y: 0 };
      const isAhead = camera.project(new Vector3(x, y, z), place);
      return isAhead ? place : { x: Infinity, y: Infinity };
    };
  }

  test.each([0, 1])("shows everybody, and always the own one (%i)", (rush) => {
    let total = 0;
    let hidden = 0;
    for (const { rules, states } of games) {
      const { run } = rules as typeof rules & { run: TrayRun };
      for (let step = 0; step < states.length; step += 10) {
        const pawns = states[step] ?? [];
        const own = step % count;
        const project = look(run, pawns, own, rush);
        pawns.forEach((pawn, position) => {
          const { x, y } = project(pawn.x, pawn.y + 0.5, pawn.z);
          const isVisible =
            y > signsEnd && y < cardsBegin && x > 0.02 && x < 0.98;
          if (position === own) expect(isVisible).toBe(true);
          total++;
          if (!isVisible) hidden++;
        });
      }
    }
    // Whoever has just hit something is far behind for a moment.
    expect(hidden / total).toBeLessThan(0.05);
  });

  test.each([0, 1])("shows the way more than a second ahead (%i)", (rush) => {
    for (const { rules, states } of games) {
      const { run } = rules as typeof rules & { run: TrayRun };
      for (let step = 30; step < states.length - 200; step += 25) {
        const pawns = states[step] ?? [];
        const first = Math.max(...pawns.map(wayOf));
        const project = look(run, pawns, 0, rush);
        const way = first + 1.6 * paceAt(first);
        for (const side of [-0.8, 0, 0.8]) {
          const x = run.ramp.centerAt(way) + side * run.ramp.halfWidth;
          const place = project(x, run.ramp.floorAt(way), -way);
          expect(place.y).toBeGreaterThan(0.08);
          expect(place.x).toBeGreaterThan(0.02);
          expect(place.x).toBeLessThan(0.98);
        }
      }
    }
  });
});

test("the faster somebody is, the more the picture shows", () => {
  const [pawn] = createTrays({ seed: 1, figureCount: 4 });
  const rushAt = (speed: number) =>
    findRush({ ...(pawn as Pawn), velocityZ: -speed });
  expect(rushAt(0)).toBe(0);
  expect(rushAt(paceAt(0))).toBe(0);
  expect(rushAt(paceAt(iceRamp.length))).toBeGreaterThan(0.7);
  expect(rushAt(99)).toBe(1);
  const run = new TrayRun({ seed: 1, figureCount: 4 });
  const [calm, wild] = [0, 1].map((rush) => createGameShot(run, 50, rush));
  expect(wild?.widening).toBeGreaterThan(calm?.widening ?? 9);
  expect(wild?.position[1]).toBeLessThan(calm?.position[1] ?? 0);
});
