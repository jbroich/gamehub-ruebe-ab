import { Vector3 } from "three";
import { describe, expect, test } from "vitest";
import { MarketWatch } from "../../src/client/minigames/black-market/market-watch.ts";
import type { Moment } from "../../src/client/minigames/moment.ts";
import { createBlackMarketPlan } from "../../src/client/scene/black-market/black-market-scenery.ts";
import {
  crateSize,
  crateTopY,
  crateZ,
  stageY,
} from "../../src/client/scene/black-market/measures.ts";
import {
  figureDesigns,
  figureNames,
} from "../../src/client/scene/figures/cast.ts";
import { Figure } from "../../src/client/scene/figures/figure.ts";
import { Baker } from "../../src/client/scene/ink/baker.ts";
import { InkMaterials } from "../../src/client/scene/ink/ink-materials.ts";
import { MinigameCamera } from "../../src/client/scene/minigame/minigame-camera.ts";
import {
  type BlackMarketDetails,
  createBlackMarketPawns,
  findShowSteps,
} from "../../src/shared/minigames/black-market.ts";

/** The upper edge of the cards, as a share of the picture. */
const slotsBegin = 0.86;
/** The title is above this, and covers the left side. */
const titleEnds = 0.15;

const showSteps = findShowSteps({ hidden: ["STINK_BOMB", "RAT"] });

function openScene(figureCount: number) {
  const details: BlackMarketDetails = {
    figureCount,
    comesAt: 100 + showSteps,
    opensAt: 160 + showSteps,
    closesAt: 500,
    hasBid: Array.from({ length: figureCount }, () => false),
    log: [
      {
        step: 100,
        shown: ["SILVER"],
        hidden: ["STINK_BOMB", "RAT"],
        bids: Array.from({ length: figureCount }, (_, position) => position),
        buyer: figureCount - 1,
      },
    ],
  };
  const plan = createBlackMarketPlan(new MarketWatch(details), figureCount);
  const camera = new MinigameCamera(plan.fieldOfView);
  const cast = figureNames.slice(0, figureCount);
  const scenery = plan.build({
    baker: new Baker(),
    materials: new InkMaterials(),
    camera,
    cast,
    own: 0,
  });
  const figures = cast.map((name) => new Figure(figureDesigns[name]));
  const placeOf = (x: number, y: number, z: number) => {
    const place = { x: 0, y: 0 };
    camera.project(new Vector3(x, y, z), place);
    return place;
  };
  const show = (seenStep: number, phase: Moment["phase"] = "PLAYING") => {
    const moment: Moment = {
      phase,
      startsIn: 0,
      step: seenStep,
      seenStep,
      pawns: createBlackMarketPawns(figureCount),
      winners: phase === "RANKING" ? [0] : [],
    };
    figures.forEach((figure, position) => {
      scenery.direct?.(figure, position, moment);
      figure.advance(1 / 30, false);
    });
    scenery.advance(moment, 1 / 30, false);
    camera.show(scenery.shotFor(moment, 0));
    camera.advance(1 / 30, Infinity);
    return figures;
  };
  return { scenery, show, placeOf };
}

describe.each([2, 4, 6])("with %i figures", (figureCount) => {
  test("everybody and the crate fit between title and slots", () => {
    const { show, placeOf } = openScene(figureCount);
    for (const { position } of show(90)) {
      const head = placeOf(position.x, 1.75, position.z);
      const feet = placeOf(position.x, 0, position.z);
      expect(head.y).toBeGreaterThan(titleEnds);
      expect(feet.y).toBeLessThan(slotsBegin);
      for (const { x } of [head, feet]) {
        // Arms and money reach further than that.
        expect(x).toBeGreaterThan(0.08);
        expect(x).toBeLessThan(0.92);
      }
    }
    // The crate is above everybody, and whatever sticks out of it has to be seen.
    const front = crateZ + crateSize / 2;
    expect(placeOf(0, stageY + 0.1, front).y).toBeLessThan(0.45);
    expect(placeOf(0, crateTopY + 0.6, front).y).toBeGreaterThan(0.05);
  });

  test("everybody stands in one row, in the order of the cards", () => {
    const { show } = openScene(figureCount);
    const places = show(90).map(({ position }) => position.x);
    const gaps = places.slice(1).map((x, index) => x - (places[index] ?? 0));
    // Nobody stands closer to somebody than to anybody else, like a team would.
    for (const gap of gaps) expect(gap).toBeCloseTo(gaps[0] ?? 0);
  });

  test("everybody reacts, and nobody is happy about their own rat", () => {
    const { show } = openScene(figureCount);
    const actionsAt = (step: number) => show(step).map(({ action }) => action);
    const waiting = actionsAt(100 + showSteps + 20);
    expect(new Set(waiting)).toEqual(new Set(["STAND"]));
    const buyer = figureCount - 1;
    expect(actionsAt(105)[buyer]).toBe("CHEER");
    const reactions = actionsAt(100 + showSteps - 5);
    expect(reactions[buyer]).toBe("SULK");
    expect(new Set(reactions.slice(0, buyer))).toEqual(new Set(["CHEER"]));
  });
});

test("the dock does not cost more than two dozen draw calls", () => {
  const { scenery } = openScene(6);
  let drawCalls = 0;
  for (const object of scenery.objects) {
    object.traverse((child) => {
      if ("geometry" in child) drawCalls++;
    });
  }
  expect(drawCalls).toBeLessThanOrEqual(24);
});
