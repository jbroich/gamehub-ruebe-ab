import { Vector3 } from "three";
import { describe, expect, test } from "vitest";
import type { Moment } from "../src/client/minigames/moment.ts";
import {
  chainShape,
  findChainPoint,
  findHandX,
  sampleChain,
} from "../src/client/minigames/sausage-rope/chain.ts";
import {
  catchUpWithChain,
  sausageRope as look,
} from "../src/client/minigames/sausage-rope/sausage-rope.ts";
import { MinigameCamera } from "../src/client/scene/minigame/minigame-camera.ts";
import {
  createGameShot,
  fieldOfView,
} from "../src/client/scene/sausage-rope/sausage-rope-scenery.ts";
import { sausageRope } from "../src/server/minigames/sausage-rope.ts";
import {
  createSausageRopePawns,
  findJumpHeight,
  planRow,
  type SausageRopeDetails,
} from "../src/shared/minigames/sausage-rope.ts";
import type { Pawn, Skipping } from "../src/shared/movement.ts";
import { watchGame } from "./watch-game.ts";

const details: SausageRopeDetails = {
  figureCount: 3,
  swings: [
    {
      chain: 0,
      from: 64,
      topAt: 92,
      side: 1,
      fall: { from: 110, to: 138, side: -1 },
    },
  ],
  sweepCount: 1,
  lastSweepAt: 64,
  plannedCount: 20,
};
const names = ["Mia", "Jonas", "Lena"];

function show(
  seenStep: number,
  skippings: Readonly<Record<number, Partial<Skipping>>> = {},
  pawn: Partial<Pawn> = {},
): Moment {
  return {
    phase: "PLAYING",
    startsIn: 0,
    step: seenStep + 5,
    seenStep,
    pawns: createSausageRopePawns(3).map((one, position) => ({
      ...one,
      ...(skippings[position] && pawn),
      skipping: { bumps: 0, judgedAt: 0, ...skippings[position] },
    })),
    winners: [],
  };
}

describe("what the page says", () => {
  test("how many bumps everybody has, and that fewer are better", () => {
    const game = look.start(details, 3);
    const moment = show(100, { 1: { bumps: 1 }, 2: { bumps: 3 } });
    const texts = [0, 1, 2].map((at) => game.describePawn(at, moment));
    expect(texts).toEqual(["ohne Kratzer", "1 Beule", "3 Beulen"]);
    expect(game.readScore?.(2, moment)).toEqual({ value: 3, isLowBest: true });
  });

  test("how many sweeps are left, as far as anybody has seen them", () => {
    const read = (news: Partial<SausageRopeDetails>, step: number) =>
      look.start({ ...details, ...news }, 3).readMeter(show(step));
    expect(read({}, 100)).toEqual({ value: "19", caption: "Schwünge" });
    // The server is already further, but nobody has seen that yet.
    const news = { sweepCount: 2, lastSweepAt: 138 };
    expect(read(news, 136).value).toBe("19");
    expect(read(news, 138).value).toBe("18");
    expect(read({ sweepCount: 19 }, 140)).toEqual({
      value: "1",
      caption: "Letzte Wurst",
    });
    expect(read({ isExtra: true }, 140).caption).toBe("Stechen");
  });

  test("who flies, once, even if the connection stutters", () => {
    const game = look.start(details, 3);
    const find = (moment: Moment) => game.findHappenings?.(moment, moment);
    expect(find(show(130))).toEqual([]);
    const hit = show(139, { 2: { bumps: 1, sweptAt: 138 } });
    expect(find(hit)).toEqual([{ kind: "HIT", position: 2, text: "KLATSCH!" }]);
    expect(find(show(140))).toEqual([]);
    expect(find(hit)).toEqual([]);
    expect(game.tellNews?.(hit, names)).toBe("KLATSCH! Lena fliegt.");
    expect(game.tellNews?.(show(100), names)).toBe("");
    expect(game.tellNews?.(show(112), names)).toBe("Andersrum!");
  });
});

test("whoever jumps on a slow connection is above the chain for everybody", () => {
  // They took off seven steps before it, but the server heard it six later.
  const seenStep = 138;
  const late = { velocityY: 9 - 2, y: 0.5 };
  const { pawns } = show(seenStep, { 1: { tookOffAt: 131 } }, late);
  const shown = catchUpWithChain(pawns[1] as Pawn, seenStep);
  expect(shown.y).toBeGreaterThan(0.8);
  // And back on the ground when they really are.
  const landing = { velocityY: -6, y: 0.7 };
  const [, after] = show(149, { 1: { tookOffAt: 131 } }, landing).pawns;
  expect(catchUpWithChain(after as Pawn, 149)).toMatchObject({
    y: 0,
    velocityY: 0,
  });
  // Whoever stands there is not touched.
  const [first] = pawns;
  expect(catchUpWithChain(first as Pawn, seenStep)).toBe(first);
});

test.each([2, 4, 6])(
  "the chain is just as low below everybody in the row (%i)",
  (count) => {
    const { halfWidth, distance } = planRow(count);
    const ground = { depth: 0, height: -1, bulge: 1, isWaiting: false };
    const { radius } = chainShape;
    for (let at = 0; at < count; at++) {
      const share = (at * distance - halfWidth) / findHandX(count);
      const { y } = findChainPoint(count, 0, ground, share);
      expect(y).toBeGreaterThan(radius - 0.05);
      // Below the boots of whoever is above it in the rules.
      expect(y + radius).toBeLessThan(findJumpHeight(3) + 0.02);
    }
    const links = sampleChain(count, 0, ground, 20);
    const ways = links.slice(1).map((link, index) => {
      const before = links[index] ?? link;
      return Math.hypot(link.x - before.x, link.y - before.y);
    });
    expect(Math.max(...ways) / Math.min(...ways)).toBeLessThan(1.15);
  },
);

test("whoever wins has the smallest number on their card", () => {
  const {
    ranking,
    scores: cards,
    happenings,
  } = watchGame(sausageRope, look, {
    figureCount: 4,
    seed: 3,
  });
  const scores = cards.map((score) => score?.value ?? -1);
  const [best = []] = ranking;
  expect(scores[best[0] ?? -1]).toBe(Math.min(...scores));
  const bumps = scores.reduce((sum, score) => sum + score, 0);
  expect(happenings.filter(({ kind }) => kind === "HIT")).toHaveLength(bumps);
});

test.each([2, 4, 6])(
  "row, cooks and chain are in the picture (%i)",
  (count) => {
    const camera = new MinigameCamera(fieldOfView);
    camera.show(createGameShot(count));
    camera.advance(0, Infinity);
    const placeOf = (x: number, y: number, z: number) => {
      const place = { x: 0, y: 0 };
      expect(camera.project(new Vector3(x, y, z), place)).toBe(true);
      return place;
    };
    const handX = findHandX(count);
    const top = { depth: 0, height: 1, bulge: 1, isWaiting: true };
    // Below the title and the news, also while it hangs up there.
    const highest = findChainPoint(count, 0, top, 0);
    expect(placeOf(0, highest.y + 0.2, highest.z).y).toBeGreaterThan(0.15);
    const lowest = placeOf(0, 0, chainShape.depth);
    // The cards of the players begin there.
    expect(lowest.y).toBeLessThan(0.86);
    for (const side of [-1, 1]) {
      // At least their faces. Nobody has to see all of a belly like that.
      const face = placeOf(side * (handX + 1.35), 3.5, 0);
      expect(face.x).toBeGreaterThan(0.03);
      expect(face.x).toBeLessThan(0.97);
    }
    const size = placeOf(0, 0, 0).y - placeOf(0, 1.8, 0).y;
    expect(size).toBeGreaterThan(count > 4 ? 0.15 : 0.18);
  },
);
