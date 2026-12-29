import {
  Box3,
  Group,
  type Material,
  Mesh,
  Ray,
  ShaderLib,
  Vector3,
  type WebGLProgramParametersWithUniforms,
  type WebGLRenderer,
} from "three";
import { expect, test } from "vitest";
import { findLooks } from "../../src/client/scene/board/looks.ts";
import {
  arrangeDice,
  arrangeFigures,
} from "../../src/client/scene/board/placement.ts";
import {
  groundBelow,
  standingPlaceOn,
} from "../../src/client/scene/district-scene.ts";
import {
  createToneFinder,
  distanceToWay,
  rankAs,
  toneOfProps,
  zoneAt,
} from "../../src/client/scene/district/emphasis.ts";
import { Baker, mostThings } from "../../src/client/scene/ink/baker.ts";
import { buildRing } from "../../src/client/scene/board/props.ts";
import {
  buildPads,
  padHeight,
  padRadius,
} from "../../src/client/scene/district/pads.ts";
import {
  buildPennant,
  Pennants,
  placeOfPennant,
} from "../../src/client/scene/district/pennants.ts";
import { InkMaterials } from "../../src/client/scene/ink/ink-materials.ts";
import { cel } from "../../src/client/scene/ink/paint.ts";
import {
  addGroup,
  addPart,
  addThing,
  Part,
} from "../../src/client/scene/ink/parts.ts";
import {
  createBlock,
  createBox,
} from "../../src/client/scene/shapes/geometries.ts";
import { View } from "../../src/client/scene/view.ts";
import { district as pads, startPad } from "../../src/shared/map.ts";

test("every pad lies in the color of its own area", () => {
  for (const { x, y, z, area, kind } of pads) {
    // The gang gets off a barge in the canal, to begin in the market.
    if (kind === "START") continue;
    // Bridges reach a bit into the areas on both sides.
    if (area === "CANAL" && y < 0.05) continue;
    // North of the canal, some lie on the ground of the area next to theirs.
    const isAtBorder = [-11.75, 11].some((border) => Math.abs(x - border) < 2);
    if (z < 7 && isAtBorder) continue;
    expect(zoneAt(x, z), `${x} ${z}`).toBe(area);
  }
});

test("the way is where the pads are, and between them", () => {
  const [first, second] = pads;
  if (!first || !second) throw new Error("There are no pads");
  expect(distanceToWay(first.x, first.z)).toBe(0);
  const middle = [(first.x + second.x) / 2, (first.z + second.z) / 2] as const;
  expect(distanceToWay(...middle)).toBeCloseTo(0);
  expect(distanceToWay(-18, -5)).toBeGreaterThan(4);
});

function buildCrate(x: number, z: number): Part {
  return addPart(new Group(), createBlock(1, 1, 1), cel("#ff0000"), [x, 0, z]);
}

test("scenery steps back further than landmarks, pads not at all", () => {
  const toneOf = createToneFinder();
  const landmark = rankAs(buildCrate(0, 0), "LANDMARK");
  const pad = rankAs(buildCrate(0, 0), "PAD");
  const [beside, far] = [buildCrate(0, 2.6), buildCrate(-20, -6)];
  for (const part of [landmark, pad, beside, far]) {
    part.updateWorldMatrix(true, false);
  }
  const strengths = [landmark, beside, far].map(
    (part) => toneOf(part)?.strength ?? 0,
  );
  expect(strengths).toEqual(strengths.toSorted((one, other) => one - other));
  expect(new Set(strengths).size).toBe(3);
  expect(toneOf(pad)?.strength).toBe(0);
});

test("quiet things and loud ones never share a number", () => {
  const baker = new Baker({ quietThings: 5 });
  const numbersOf = (isQuiet: boolean) => {
    const root = new Group();
    for (let thing = 0; thing < 7; thing++) {
      addPart(addThing(root), createBlock(1, 1, 1), cel("#ffffff"));
    }
    const tone = { color: "#336699", strength: 0.5, strokes: 0.5, isQuiet };
    return baker.bake(root, { toneOf: () => tone }).flatMap(({ geometry }) => {
      const numbers = geometry.getAttribute("inkNumbers").array;
      return Array.from(numbers).filter((_, index) => index % 4 === 2);
    });
  };
  expect(Math.max(...numbersOf(true))).toBe(5);
  const loud = numbersOf(false);
  expect(Math.min(...loud)).toBe(6);
  expect(Math.max(...loud)).toBeLessThanOrEqual(mostThings);
});

test("a tone weakens the strokes and is stored for every point", () => {
  const root = new Group();
  addPart(root, createBlock(1, 1, 1), cel("#ffffff"));
  const tone = { color: "#ffffff", strength: 0.8, strokes: 0.4, isQuiet: true };
  const [toned] = new Baker().bake(root, { toneOf: () => tone });
  expect(toned?.isToned).toBe(true);
  const tones = toned?.geometry.getAttribute("inkTone").array.slice(0, 4);
  expect([...(tones ?? [])]).toEqual([255, 255, 255, 204]);
  expect(toned?.geometry.getAttribute("inkNumbers").array[3]).toBe(102);
  const [usual] = new Baker().bake(root);
  expect(usual?.isToned).toBe(false);
  expect(usual?.geometry.hasAttribute("inkTone")).toBe(false);
});

test("only turfs that nobody owns have a white flag", () => {
  const pennants = new Pennants();
  const kinds = [...pads.keys()].filter((pad) => pads[pad]?.kind === "TURF");
  const [first = 0] = kinds;
  const measure = () => pennants.sizes;
  expect(measure()).toEqual(kinds.map(() => 1));
  pennants.show(first, false);
  expect(measure().filter((size) => size === 0)).toHaveLength(1);
  pennants.show(first, true);
  expect(measure()).toEqual(kinds.map(() => 1));
});

/** What stands on the pads, together with the plates below it */
function buildSigns(): { parts: Part[]; plates: Part[] } {
  const root = new Group();
  buildPads(root);
  for (const pad of pads.filter(({ kind }) => kind === "TURF")) {
    const pole = addGroup(root);
    pole.position.copy(placeOfPennant(pad));
    buildPennant(pole, pad);
  }
  root.updateMatrixWorld(true);
  const all: Part[] = [];
  root.traverse((object) => {
    if (object instanceof Part && !object.isDecal) all.push(object);
  });
  const isPlate = (part: Part) => {
    part.geometry.computeBoundingBox();
    const top = part.geometry.boundingBox?.max.y ?? 0;
    return top <= 0.151;
  };
  return {
    parts: all.filter((part) => !isPlate(part)),
    plates: all.filter(isPlate),
  };
}

/** Whether something is in the way between a point and the camera */
function createBlockTest(parts: readonly Part[]) {
  const solids = parts.map((part) => {
    part.geometry.computeBoundingBox();
    const box = part.geometry.boundingBox ?? new Box3();
    return { box, toPart: part.matrixWorld.clone().invert() };
  });
  const ray = new Ray();
  return (point: Vector3, camera: Vector3) =>
    solids.some(({ box, toPart }) => {
      ray.origin.copy(point);
      ray.direction.copy(camera).sub(point).normalize();
      return ray.applyMatrix4(toPart).intersectsBox(box);
    });
}

function cameraAt(pad: number): Vector3 {
  const view = new View();
  view.focusOn(standingPlaceOn(pad));
  view.advance();
  return view.camera.position.clone();
}

test("no sign on a pad hides a figure, and hardly ever any dice", () => {
  const isBlocked = createBlockTest(buildSigns().parts);
  const looks = findLooks([0]);
  let dice = 0;
  let hiddenDice = 0;
  for (const [number] of pads.entries()) {
    const camera = cameraAt(number);
    const feet = standingPlaceOn(number);
    // From the hips to the leaves. In front of the boots, something may stand.
    for (const height of [1, 1.4, 1.9]) {
      const body = feet.clone().setY(feet.y + height);
      expect(isBlocked(body, camera), `pad ${number}, ${height} m`).toBe(false);
    }
    const [offset] = arrangeFigures([number], looks);
    if (!offset) throw new Error("Nobody stands there");
    for (const { x, z } of arrangeDice(number, offset, true)) {
      dice++;
      const top = groundBelow(number).add(new Vector3(x, 0.9, z));
      if (isBlocked(top, camera)) hiddenDice++;
    }
  }
  expect(hiddenDice / dice).toBeLessThan(0.02);
});

test("no sign hides the symbol of another pad", () => {
  const { parts } = buildSigns();
  const hidden = [...pads.keys()].filter((number) => {
    // It is a deck without a symbol, and its sign stands on the wheelhouse.
    if (number === startPad) return false;
    const camera = cameraAt(number);
    const middle = standingPlaceOn(number);
    const { x, y, z } = middle;
    const place = new Vector3();
    const isBlocked = createBlockTest(
      parts.filter(
        (part) => part.getWorldPosition(place).distanceTo(middle) > 1.1,
      ),
    );
    const points = [-0.35, 0, 0.35].flatMap((across) =>
      [-0.2, 0.25].map((along) => new Vector3(x + across, y, z + along)),
    );
    // A part of it may be behind a flag or an arrow.
    return points.filter((point) => isBlocked(point, camera)).length > 3;
  });
  expect(hidden).toEqual([]);
});

test("nobody stands in a sign, not even in a crowd", () => {
  const signs = buildSigns().parts.map((part) => ({
    box: part.geometry.boundingBox ?? new Box3(),
    toPart: part.matrixWorld.clone().invert(),
    place: part.getWorldPosition(new Vector3()),
  }));
  const looks = findLooks([0, 1, 2, 3, 4, 5]);
  const crowds = [[0], [1, 4], [0, 1, 2], [2, 3, 4, 5], [0, 1, 2, 3, 4, 5]];
  const point = new Vector3();
  const hits: string[] = [];
  for (const [number] of pads.entries()) {
    for (const crowd of crowds) {
      const offsets = arrangeFigures(
        looks.map((_, figure) =>
          crowd.includes(figure) ? number : pads.length + figure,
        ),
        looks,
      );
      for (const figure of crowd) {
        const feet = groundBelow(number);
        feet.x += offsets[figure]?.x ?? 0;
        feet.z += offsets[figure]?.z ?? 0;
        const near = signs.filter(({ place }) => place.distanceTo(feet) < 2.5);
        const isHit = near.some(({ box, toPart }) =>
          // Above the boots, which may stand between the teeth of a trap
          [0.6, 0.9, 1.3].some((height) => {
            point.copy(feet).setY(feet.y + height);
            return box.distanceToPoint(point.applyMatrix4(toPart)) < 0.05;
          }),
        );
        if (isHit) hits.push(`${figure} of ${crowd} on pad ${number}`);
      }
    }
  }
  expect(hits).toEqual([]);
});

/** What the shader gets that belongs to a material */
function compile(material: Material) {
  const { toon } = ShaderLib;
  if (!toon) throw new Error("There is no such shader");
  const shader = { ...toon, uniforms: {} as Record<string, unknown> };
  material.onBeforeCompile(
    shader as unknown as WebGLProgramParametersWithUniforms,
    undefined as unknown as WebGLRenderer,
  );
  return shader;
}

test("only what has a tone steps back far away from the camera", () => {
  const materials = new InkMaterials();
  const shaderOf = (isToned: boolean) => {
    const root = new Group();
    addPart(addThing(root), createBox(1, 1, 1, 0.01), cel("#ff0000"));
    const group = materials.createGroup(
      new Baker().bake(root, isToned ? { toneOf: toneOfProps } : {}),
    );
    const [mesh] = group.children;
    if (!(mesh instanceof Mesh)) throw new Error("Nothing was baked");
    return compile(mesh.material);
  };
  const toned = shaderOf(true);
  // It is the same object, so all of them follow the camera at once.
  expect(toned.uniforms["inkFocus"]).toBe(materials.focus);
  expect(toned.vertexShader).toContain("inkFocus");
  expect(shaderOf(false).vertexShader).not.toContain("inkFocus");
});

test("figures stand equally high on every pad, also on cash", () => {
  for (const number of pads.keys()) {
    const height = standingPlaceOn(number).y - groundBelow(number).y;
    expect(height).toBeCloseTo(padHeight);
  }
});

test("what shines around a pad starts at its edge and reaches no other pad", () => {
  const { min, max } = new Box3().setFromObject(buildRing(), true);
  // The flat sides of both octagons face each other, more or less.
  const reach = (max.x - min.x) / 2;
  const flatSide = Math.cos(Math.PI / 8);
  expect(reach).toBeGreaterThan(padRadius * flatSide);
  expect(max.y).toBeLessThan(padHeight);
  for (const pad of pads) {
    const nearest = Math.min(
      ...pads
        .filter((other) => other !== pad)
        .map((other) => Math.hypot(other.x - pad.x, other.z - pad.z)),
    );
    // It pulses, too, see `Rings`.
    expect(reach * 1.06 + padRadius * flatSide).toBeLessThan(nearest);
  }
});
