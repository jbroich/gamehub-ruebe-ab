import type { Bone, Object3D } from "three";
import {
  findPlateCenter,
  shortCircuit,
} from "../../../shared/minigames/short-circuit.ts";
import { cel, type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addThing, layDown } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBox,
  createCutout,
  createCylinder,
  createPanel,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { boltSign, createArc } from "./bolt.ts";

const { plateSize, columnCount, rowCount } = shortCircuit;
const plateCount = columnCount * rowCount;
/** Between two plates, one can see into the pit. */
const gap = 0.09;
const width = plateSize - gap;
const arcsPerPlate = 2;

/** The pattern every sheet of steel has that somebody has to walk on. */
const treads: Drawing = {
  width: 512,
  height: 512,
  draw(context) {
    context.clearRect(0, 0, 512, 512);
    context.lineCap = "round";
    context.lineWidth = 9;
    context.strokeStyle = "rgba(18, 13, 24, 0.34)";
    const distance = 512 / 8;
    for (let row = 0; row < 8; row++) {
      for (let column = 0; column < 8; column++) {
        const x = (column + 0.5) * distance;
        const y = (row + 0.5) * distance;
        const lean = (row + column) % 2 ? 1 : -1;
        context.beginPath();
        context.moveTo(x - 13, y - 13 * lean);
        context.lineTo(x + 13, y + 13 * lean);
        context.stroke();
      }
    }
  },
};

/** All of them look harmless. That is the idea. */
export function addPlates(room: Object3D): void {
  const random = createRandom(23);
  for (let plate = 0; plate < plateCount; plate++) {
    const { x, z } = findPlateCenter(plate);
    const thing = addThing(room, [x, -0.07, z]);
    const isDark = (plate + Math.floor(plate / columnCount)) % 2 === 0;
    const steel = cel(isDark ? "#7d8f9c" : "#92a5ae");
    addPart(thing, createBox(width, 0.14, width, 0.03), steel);
    const sheet = createPanel(width - 0.34, width - 0.34);
    const paint = cel("#ffffff", { drawing: treads });
    layDown(addDecal(thing, sheet, paint, [0, 0.074, 0]));
    for (const [sideX, sideZ] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ] as const) {
      const bolt = createCylinder(0.05, 0.05, 0.03, 8);
      const reach = width / 2 - 0.11;
      addPart(thing, bolt, cel("#5b6b78"), [
        sideX * reach,
        0.08,
        sideZ * reach,
      ]);
    }
    // Somebody has been here before.
    if (random.between(0, 1) < 0.4) {
      const stain = createPanel(random.between(0.3, 0.7), 0.05);
      const scratch = layDown(
        addDecal(thing, stain, cel("#5f707c"), [
          random.between(-0.4, 0.4),
          0.078,
          random.between(-0.4, 0.4),
        ]),
      );
      scratch.rotation.z = random.between(0, 3);
    }
  }
}

/** What the plates show for a moment, and what jumps out of them. */
export class LivePlates {
  readonly #signs: readonly Bone[];
  readonly #arcs: readonly Bone[];

  constructor(pieces: Pieces) {
    this.#signs = Array.from({ length: plateCount }, (_, plate) => {
      const sign = pieces.add((piece) => {
        // Shines by itself, so it is not only another color, but the brightest
        // thing far and wide, with a sign on it.
        const light = flat("#ffe03a");
        addPart(
          piece,
          createBox(width - 0.03, 0.05, width - 0.03, 0.02),
          light,
        );
        const rim = createPanel(width - 0.24, width - 0.24);
        const forward = { isPulledForward: true };
        layDown(addDecal(piece, rim, flat(palette.ink, forward), [0, 0.03, 0]));
        const inside = createPanel(width - 0.38, width - 0.38);
        layDown(
          addDecal(piece, inside, flat("#fff3a0", forward), [0, 0.034, 0]),
        );
        const bolt = layDown(
          addDecal(
            piece,
            createCutout(boltSign),
            flat(palette.ink, forward),
            [0, 0.038, 0],
          ),
        );
        bolt.scale.setScalar(1.18);
      });
      const { x, z } = findPlateCenter(plate);
      sign.position.set(x, 0.01, z);
      return sign;
    });
    this.#arcs = Array.from({ length: plateCount * arcsPerPlate }, (_, index) =>
      pieces.add((piece) => {
        const turns =
          index % 2 ? [0, 0.17, -0.13, 0.1] : [0, -0.18, 0.12, -0.12];
        const outer = createCutout(createArc(1.25, 0.32, turns));
        addPart(piece, outer, flat(palette.neonBlue));
        const core = createCutout(createArc(1.05, 0.16, turns));
        addDecal(
          piece,
          core,
          flat("#ffffff", { isPulledForward: true }),
          [0, 0.02, 0.012],
        );
      }),
    );
  }

  /**
   * @param lit Which plates show that they are live.
   * @param sparking Which ones have sparks. After a round, that is all of them.
   */
  show(
    lit: ReadonlySet<number>,
    sparking: ReadonlySet<number>,
    step: number,
    isCalm: boolean,
  ): void {
    // Sparks jump ten times per second, so that nobody sees a flicker.
    const beat = isCalm ? 0 : Math.floor(step / 3);
    this.#signs.forEach((sign, plate) => {
      sign.scale.setScalar(lit.has(plate) ? 1 : 0);
    });
    this.#arcs.forEach((arc, index) => {
      const plate = Math.floor(index / arcsPerPlate);
      if (!sparking.has(plate)) return hidePiece(arc);
      const { between } = createRandom(1 + index * 131 + beat * 7717);
      between(0, 1);
      const { x, z } = findPlateCenter(plate);
      const reach = width / 2 - 0.12;
      arc.position.set(
        x + between(-reach, reach),
        0,
        z + between(-reach, reach),
      );
      arc.rotation.set(0, between(-0.6, 0.6), between(-0.35, 0.35));
      arc.scale.set(1, between(0.45, 1.15), 1);
    });
  }
}
