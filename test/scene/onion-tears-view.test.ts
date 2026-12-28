import { type Object3D, Vector3 } from "three";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Moment } from "../../src/client/minigames/moment.ts";
import {
  type Look,
  OnionWatch,
} from "../../src/client/minigames/onion-tears/onion-watch.ts";
import {
  figureDesigns,
  type FigureName,
  figureNames,
} from "../../src/client/scene/figures/cast.ts";
import { Figure } from "../../src/client/scene/figures/figure.ts";
import { Baker } from "../../src/client/scene/ink/baker.ts";
import { InkMaterials } from "../../src/client/scene/ink/ink-materials.ts";
import { MinigameCamera } from "../../src/client/scene/minigame/minigame-camera.ts";
import { minigameScale } from "../../src/client/scene/minigame/sizes.ts";
import { EyeFilm } from "../../src/client/scene/onion-tears/eye-film.ts";
import {
  buildOnionTearsScenery,
  fieldOfView,
} from "../../src/client/scene/onion-tears/onion-tears-scenery.ts";
import {
  createOnionTearsPawns,
  type OnionTearsDetails,
} from "../../src/shared/minigames/onion-tears.ts";

/** Films over the eyes are painted on a canvas, and here is none. */
beforeEach(() => {
  const paper = new Proxy({}, { get: () => () => undefined, set: () => true });
  vi.stubGlobal("document", {
    createElement: () => ({ getContext: () => paper }),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const details: OnionTearsDetails = {
  opensAt: 142,
  cuts: [169],
  faces: [1, 1],
  log: [
    {
      step: 100,
      endings: ["CLOSED", "HELD"],
      cuts: [28, 52, 75, 97],
      faces: [3, 1],
    },
  ],
};

function createFigure(name: FigureName): Figure {
  const original = figureDesigns[name];
  const size = original.size * minigameScale[name];
  return new Figure({ ...original, size });
}

function openScene(cast: FigureName[] = ["KNARZ", "SPLITTER"]) {
  const camera = new MinigameCamera(fieldOfView);
  const scenery = buildOnionTearsScenery(new OnionWatch(details))({
    baker: new Baker(),
    materials: new InkMaterials(),
    camera,
    cast,
    own: 0,
  });
  const figures = cast.map(createFigure);
  const show = (seenStep: number, phase: Moment["phase"] = "PLAYING") => {
    const moment: Moment = {
      phase,
      startsIn: 0,
      step: seenStep,
      seenStep,
      pawns: createOnionTearsPawns(),
      winners: [],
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
  const placeOf = (point: Vector3) => {
    const place = { x: 0, y: 0 };
    camera.project(point, place);
    return place;
  };
  return { scenery, show, placeOf };
}

describe.each(figureNames)("the eyes of %s", (name) => {
  test("are where its film is, and turned to the camera", () => {
    const { show, placeOf } = openScene([name, name]);
    const [left, right] = show(60);
    for (const figure of [left, right]) {
      if (!figure) throw new Error("Nobody is there");
      const film = new EyeFilm(
        {
          baker: new Baker(),
          materials: new InkMaterials(),
          camera: new MinigameCamera(fieldOfView),
          cast: [name],
          own: 0,
        },
        name,
      );
      film.show(figure, 3);
      figure.object.updateMatrixWorld(true);
      for (const side of [0, 1] as const) {
        const eye = film.placeOf(side, new Vector3());
        const place = placeOf(eye);
        // Between the news at the top and the own eyes at the bottom.
        expect(place.y).toBeGreaterThan(0.1);
        expect(place.y).toBeLessThan(0.72);
        expect(eye.z).toBeGreaterThan(-0.1);
      }
    }
  });
});

test("only one film lies on a face", () => {
  const film = new EyeFilm(
    {
      baker: new Baker(),
      materials: new InkMaterials(),
      camera: new MinigameCamera(fieldOfView),
      cast: ["BARON"],
      own: 0,
    },
    "BARON",
  );
  const figure = createFigure("BARON");
  const chest = figure.rig.jointOf("chest");
  const jointCount = chest.children.length;
  const countVisible = (look: Look) => {
    film.show(figure, look);
    return chest.children.slice(jointCount).filter(isVisible).length;
  };
  const isVisible = ({ visible }: Object3D) => visible;
  expect(countVisible(0)).toBe(0);
  for (const look of [1, 2, 3, "SHUT", "WEEPING"] as const) {
    expect(countVisible(look)).toBe(1);
  }
  // It is glued on once, however many frames there are.
  expect(chest.children).toHaveLength(jointCount + 5);
});

describe("both", () => {
  test("stare until the end, and then only one of them rubs their eyes", () => {
    const { show } = openScene();
    const actionsAt = (step: number) => show(step).map(({ action }) => action);
    expect(actionsAt(99)).toEqual(["STARE", "STARE"]);
    expect(actionsAt(101)).toEqual(["WEEP", "CHEER"]);
    expect(actionsAt(150)).toEqual(["STARE", "STARE"]);
  });

  test("stand next to the explanation and to the ranking", () => {
    for (const phase of ["EXPLAINING", "RANKING"] as const) {
      const { show, placeOf } = openScene();
      for (const { position } of show(300, phase)) {
        const { x } = placeOf(position.clone());
        expect(x).toBeGreaterThan(0.36);
        expect(x).toBeLessThan(0.98);
      }
    }
  });
});

test("the kitchen does not cost more than two dozen draw calls", () => {
  const { scenery } = openScene();
  let drawCalls = 0;
  for (const object of scenery.objects) {
    object.traverse((child) => {
      if ("geometry" in child) drawCalls++;
    });
  }
  expect(drawCalls).toBeLessThanOrEqual(24);
});
