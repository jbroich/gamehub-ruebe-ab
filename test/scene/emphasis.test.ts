import { Group, Vector3 } from "three";
import { expect, test } from "vitest";
import {
  districtCellOf,
  standingPlaceOn,
} from "../../src/client/scene/district-scene.ts";
import { clearPadSymbols } from "../../src/client/scene/district/clear-pad-symbols.ts";
import { buildDistrict } from "../../src/client/scene/district/district.ts";
import {
  createToneFinder,
  distanceToWay,
  emphases,
  rankAs,
  readClarity,
  zoneAt,
} from "../../src/client/scene/district/emphasis.ts";
import { Baker, mostThings } from "../../src/client/scene/ink/baker.ts";
import { Pennants } from "../../src/client/scene/district/pennants.ts";
import { cel } from "../../src/client/scene/ink/paint.ts";
import { addPart, addThing, Part } from "../../src/client/scene/ink/parts.ts";
import { createBlock } from "../../src/client/scene/shapes/geometries.ts";
import { district as pads } from "../../src/shared/map.ts";

const levels = Object.entries(emphases);

test("nobody gets another look than the approved one by accident", () => {
  expect(readClarity("")).toBe("TODAY");
  expect(readClarity("?clarity=LOUD")).toBe("TODAY");
  expect(readClarity("?ticket=1&clarity=CLEAR")).toBe("CLEAR");
});

test("every pad lies in the color of its own area", () => {
  for (const { x, y, z, area } of pads) {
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

test.each(levels)(
  "%s: scenery steps back further than landmarks, pads not at all",
  (_, emphasis) => {
    const toneOf = createToneFinder(emphasis);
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
    expect(toneOf(pad)).toBeUndefined();
  },
);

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

test.each(levels)(
  "%s: every pad shows its symbol and nobody stands in a sign",
  (_, emphasis) => {
    const { root } = buildDistrict(emphasis);
    root.updateMatrixWorld(true);
    const parts: Part[] = [];
    root.traverse((object) => {
      if (object instanceof Part) parts.push(object);
    });
    const place = new Vector3();
    const body = new Vector3();
    for (const [number, { kind }] of pads.entries()) {
      const middle = standingPlaceOn(number);
      const near = parts.filter(
        (part) => part.getWorldPosition(place).distanceTo(middle) < 2,
      );
      expect(
        near.some(({ paint }) => paint.drawing === clearPadSymbols[kind]),
        `symbol of pad ${number}`,
      ).toBe(true);
      const solid = near.filter(({ isDecal }) => !isDecal);
      const isHit = solid.some((part) => {
        part.geometry.computeBoundingBox();
        return [0.3, 0.7, 1.2].some((height) =>
          part.geometry.boundingBox?.containsPoint(
            part.worldToLocal(body.copy(middle).setY(middle.y + height)),
          ),
        );
      });
      expect(isHit, `on pad ${number}`).toBe(false);
    }
    // As few draw calls as today, see `district.test.ts`
    const batches = new Baker({ quietThings: 170 }).bake(root, {
      cellOf: districtCellOf,
      toneOf: createToneFinder(emphasis),
    });
    expect(batches.length).toBeLessThan(230);
  },
);
