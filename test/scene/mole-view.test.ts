import { type Bone, Vector3 } from "three";
import { describe, expect, test } from "vitest";
import { MoleWatch } from "../../src/client/minigames/mole/mole-watch.ts";
import type { Moment } from "../../src/client/minigames/moment.ts";
import {
  figureDesigns,
  figureNames,
} from "../../src/client/scene/figures/cast.ts";
import { Figure } from "../../src/client/scene/figures/figure.ts";
import { Baker } from "../../src/client/scene/ink/baker.ts";
import { InkMaterials } from "../../src/client/scene/ink/ink-materials.ts";
import { MinigameCamera } from "../../src/client/scene/minigame/minigame-camera.ts";
import { minigameScale } from "../../src/client/scene/minigame/sizes.ts";
import {
  buildMoleScenery,
  fieldOfView,
} from "../../src/client/scene/mole/mole-scenery.ts";
import { safeZ, walkingSpeed } from "../../src/client/scene/mole/measures.ts";
import { frameHeight } from "../../src/client/scene/mole/tunnel.ts";
import {
  createMolePawns,
  mole,
  type MoleDetails,
  type MolePrivateDetails,
  type PassedGate,
  type Side,
} from "../../src/shared/minigames/mole.ts";

const crashAt = (step: number): PassedGate => ({
  step,
  rotten: 1,
  isCrash: true,
  pulls: [1, 1, 0, 0],
});
const secrets: MolePrivateDetails = {
  isMole: false,
  partners: [],
  crack: { gate: 0, side: 1 },
};
/** The title ends here, and the cards begin there, as shares of the height. */
const [titleEnds, cardsBegin] = [0.15, 0.86];
/** Of a name and an arrow, which are as large at any distance. */
const tagHeight = 0.08;
/** Below this line, texts cover the floor. */
const textsBegin = 0.75;

function openScene(
  figureCount: number,
  details: Partial<MoleDetails> = {},
  privateDetails?: MolePrivateDetails,
) {
  const camera = new MinigameCamera(fieldOfView);
  camera.setAspect(16 / 9);
  const cast = figureNames.slice(0, figureCount);
  const watch = new MoleWatch(
    { figureCount, gates: [], ...details },
    privateDetails,
  );
  const materials = new InkMaterials();
  const scenery = buildMoleScenery(watch)({
    baker: new Baker(),
    materials,
    camera,
    cast,
    own: 0,
  });
  const figures = cast.map((name) => {
    const original = figureDesigns[name];
    const size = original.size * minigameScale[name];
    return new Figure({ ...original, size });
  });
  function show(
    step: number,
    { safeX = 0, pull = 0 as Side, accused = -1, phase = "PLAYING" } = {},
  ): Figure[] {
    const pawns = createMolePawns(figureCount).map((pawn) => ({
      ...pawn,
      x: pawn.x + safeX,
      ride: { gauges: [], marks: [pull, accused] },
    }));
    const moment: Moment = {
      phase: phase as Moment["phase"],
      startsIn: 0,
      step,
      seenStep: step,
      pawns,
      winners: [],
    };
    scenery.advance(moment, 1 / 30, false);
    figures.forEach((figure, position) => {
      scenery.direct?.(figure, position, moment);
      figure.advance(1 / 30, false);
    });
    camera.show(scenery.shotFor(moment, 0));
    camera.advance(1 / 30, Infinity);
    return figures;
  }
  const placeOf = (x: number, y: number, z: number) => {
    const place = { x: 0, y: 0 };
    camera.project(new Vector3(x, y, z), place);
    return place;
  };
  /** Where every piece is, and how large. */
  const listPieces = () => {
    const places: number[][] = [];
    for (const object of scenery.objects) {
      object.traverse((child) => {
        if (!(child as Bone).isBone) return;
        places.push([...child.position.toArray(), child.scale.x]);
      });
    }
    return places;
  };
  return { scenery, show, placeOf, listPieces };
}

describe.each([4, 6])("with %i figures", (figureCount) => {
  test("everybody stays between title and cards, wherever the safe is", () => {
    const { show, placeOf } = openScene(figureCount);
    for (const safeX of [-mole.reach, 0, mole.reach]) {
      for (const { position } of show(60, { safeX })) {
        // Above the head, there is still a name with an arrow on top of it.
        const arrow = placeOf(position.x, 2.1, position.z);
        const feet = placeOf(position.x, 0, position.z);
        expect(arrow.y).toBeGreaterThan(titleEnds + tagHeight);
        expect(feet.y).toBeLessThan(cardsBegin);
        for (const { x } of [arrow, feet]) {
          expect(x).toBeGreaterThan(0.04);
          expect(x).toBeLessThan(0.96);
        }
      }
    }
  });

  test("no beam of the tunnel is between the camera and everybody", () => {
    const { scenery } = openScene(figureCount);
    const moment = { phase: "PLAYING", pawns: createMolePawns(figureCount) };
    const { position } = scenery.shotFor(moment as unknown as Moment, 0);
    expect(position[1]).toBeLessThan(frameHeight - 0.3);
  });

  test("the next planks are in the picture for two seconds", () => {
    const { show, placeOf } = openScene(figureCount);
    show(60);
    const ahead = safeZ + 2 * walkingSpeed;
    expect(placeOf(0, 0, ahead).y).toBeLessThan(textsBegin);
  });

  test("everybody carries, stumbles, points and gets what they deserve", () => {
    const gates = [138, 249, 360].map(crashAt);
    const verdict = {
      step: 600,
      moles: [0],
      accused: createMolePawns(figureCount).map(() => 0),
      hasCrewWon: true,
    };
    const { show } = openScene(figureCount, {
      gates,
      accusingAt: 402,
      verdict,
    });
    const actionsAt = (step: number, accused = -1) =>
      new Set(show(step, { accused }).map(({ action }) => action));
    expect(actionsAt(60)).toEqual(new Set(["HEAVE"]));
    // First it only creaks, and nobody knows yet.
    expect(actionsAt(150)).toEqual(new Set(["HEAVE"]));
    expect(actionsAt(160)).toEqual(new Set(["STAGGER"]));
    expect(actionsAt(230)).toEqual(new Set(["HEAVE"]));
    expect(actionsAt(395)).toEqual(new Set(["STAND"]));
    expect(actionsAt(440, 1)).toEqual(new Set(["ACCUSE"]));
    const [first, ...others] = show(610).map(({ action }) => action);
    expect(first).toBe("SULK");
    expect(new Set(others)).toEqual(new Set(["CHEER"]));
  });
});

test("whoever points turns to the one it is about", () => {
  const { show } = openScene(4, { accusingAt: 100 });
  const headings = show(120, { accused: 2 }).map(({ heading }) => heading);
  expect(headings[0]).toBeGreaterThan(0.5);
  expect(headings[3]).toBeLessThan(-0.5);
});

test("a mole sees the same picture as anybody else with this crack", () => {
  const [honest, sneaky, onlooker] = [
    secrets,
    { ...secrets, isMole: true, partners: [3], insight: 1 as const },
    undefined,
  ].map((own) => {
    const scene = openScene(6, {}, own);
    scene.show(80);
    return scene.listPieces();
  });
  expect(sneaky).toEqual(honest);
  // Whoever only watches does not see any cracks.
  expect(onlooker).not.toEqual(honest);
});

test("the tunnel does not cost more than two dozen draw calls", () => {
  const { scenery } = openScene(6);
  let drawCalls = 0;
  for (const object of scenery.objects) {
    object.traverse((child) => {
      if ("geometry" in child) drawCalls++;
    });
  }
  expect(drawCalls).toBeLessThanOrEqual(24);
});
