import { Vector3 } from "three";
import { describe, expect, test } from "vitest";
import { FeintWatch } from "../../src/client/minigames/feint/feint-watch.ts";
import type { Moment } from "../../src/client/minigames/moment.ts";
import {
  buildFeintScenery,
  fieldOfView,
} from "../../src/client/scene/feint/feint-scenery.ts";
import {
  figureDesigns,
  type FigureName,
} from "../../src/client/scene/figures/cast.ts";
import { Figure } from "../../src/client/scene/figures/figure.ts";
import { Baker } from "../../src/client/scene/ink/baker.ts";
import { InkMaterials } from "../../src/client/scene/ink/ink-materials.ts";
import { MinigameCamera } from "../../src/client/scene/minigame/minigame-camera.ts";
import {
  createFeintPawns,
  feint,
  type FeintDetails,
} from "../../src/shared/minigames/feint.ts";

/** The upper edge of the cards with the players, as a share of the picture. */
const cardsBegin = 0.86;
/** The tallest one, with the name above. */
const nameY = 2;

const details: FeintDetails = {
  opensAt: 142,
  closesAt: 214,
  hasChosen: [false, false],
  // As bad as it gets: the one on the right flies as far as possible.
  log: [{ step: 100, moves: ["FEINT", "BLOCK"], losses: [0, 3] }],
};

function openScene() {
  const camera = new MinigameCamera(fieldOfView);
  const cast: FigureName[] = ["KNARZ", "SPLITTER"];
  const scenery = buildFeintScenery(new FeintWatch(details))({
    baker: new Baker(),
    materials: new InkMaterials(),
    camera,
    cast,
    own: 0,
  });
  const figures = cast.map((name) => new Figure(figureDesigns[name]));
  const show = (seenStep: number, phase: Moment["phase"] = "PLAYING") => {
    const moment: Moment = {
      phase,
      startsIn: 0,
      step: seenStep,
      seenStep,
      pawns: createFeintPawns(),
      winners: phase === "RANKING" ? [0] : [],
    };
    figures.forEach((figure, position) => {
      if (scenery.direct?.(figure, position, moment)) return;
      figure.position.set((position === 0 ? -1 : 1) * feint.homeX, 0, 0);
    });
    scenery.advance(moment, 1 / 30, false);
    camera.show(scenery.shotFor(moment, 0));
    camera.advance(1 / 30, Infinity);
    return figures.map(({ position, action }) => {
      const placeOf = (y: number) => {
        const place = { x: 0, y: 0 };
        camera.project(new Vector3(position.x, y, 0), place);
        return place;
      };
      return { action, x: position.x, feet: placeOf(0), name: placeOf(nameY) };
    });
  };
  return { scenery, show };
}

describe("both fighters", () => {
  test("stay in the picture, whatever hits them", () => {
    const { show } = openScene();
    for (let step = 90; step <= 100 + feint.showSteps; step++) {
      for (const { feet, name } of show(step)) {
        expect(feet.y).toBeLessThan(cardsBegin + 0.03);
        expect(name.y).toBeGreaterThan(-0.02);
        // Teeth and moves have the outer fifth on both sides.
        expect(feet.x).toBeGreaterThan(0.15);
        expect(feet.x).toBeLessThan(0.85);
      }
    }
  });

  test("stand next to the explanation and to the ranking", () => {
    const { show } = openScene();
    for (const phase of ["EXPLAINING", "RANKING"] as const) {
      for (const { feet } of show(phase === "RANKING" ? 500 : 0, phase)) {
        expect(feet.x).toBeGreaterThan(0.37);
        expect(feet.x).toBeLessThan(0.97);
      }
    }
  });

  test("do what they have chosen, and only once everybody knows", () => {
    const { show } = openScene();
    const actionsAt = (step: number) => show(step).map(({ action }) => action);
    expect(actionsAt(99)).toEqual(["GUARD", "GUARD"]);
    expect(actionsAt(105)).toEqual(["FEINT", "BLOCK"]);
    expect(actionsAt(118)).toEqual(["SHOVE", "STAGGER"]);
    expect(actionsAt(100 + feint.showSteps)).toEqual(["GUARD", "GUARD"]);
    const [left, right] = show(118);
    expect((right?.x ?? 0) - (left?.x ?? 0)).toBeLessThan(1.5);
  });
});

test("the yard does not cost more than the belt of Häcksler", () => {
  const { scenery } = openScene();
  let drawCalls = 0;
  for (const object of scenery.objects) {
    object.traverse((child) => {
      if ("geometry" in child) drawCalls++;
    });
  }
  expect(drawCalls).toBeLessThanOrEqual(24);
});
