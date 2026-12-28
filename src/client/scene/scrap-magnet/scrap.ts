import type { Bone } from "three";
import {
  type ScrapKind,
  scrapKinds,
} from "../../../shared/minigames/scrap-magnet.ts";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBlock,
  createCylinder,
  createRing,
} from "../shapes/geometries.ts";

/** Enough for everything that lies around, is carried or hangs somewhere. */
const poolSize = 14;

const builders: Readonly<Record<ScrapKind, (piece: Thing) => void>> = {
  GEAR: buildGear,
  PIPE: buildPipe,
  CAN: buildCan,
  WHEEL: buildWheel,
};

/** All pieces of scrap, wherever they are right now. */
export class ScrapStock {
  readonly #pools: Readonly<Record<ScrapKind, readonly Bone[]>>;
  readonly #used: Record<ScrapKind, number> = {
    GEAR: 0,
    PIPE: 0,
    CAN: 0,
    WHEEL: 0,
  };

  constructor(pieces: Pieces) {
    const createPool = (kind: ScrapKind) =>
      Array.from({ length: poolSize }, () => pieces.add(builders[kind]));
    this.#pools = {
      GEAR: createPool("GEAR"),
      PIPE: createPool("PIPE"),
      CAN: createPool("CAN"),
      WHEEL: createPool("WHEEL"),
    };
  }

  /** Has to be called before anything is taken for a frame. */
  putAllBack(): void {
    for (const kind of scrapKinds) {
      this.#used[kind] = 0;
      for (const joint of this.#pools[kind]) hidePiece(joint);
    }
  }

  /** The joint of a piece that is visible in this frame. */
  take(kind: ScrapKind): Bone | undefined {
    const joint = this.#pools[kind][this.#used[kind]++];
    joint?.scale.setScalar(1);
    joint?.rotation.set(0, 0, 0);
    return joint;
  }
}

/** All of them lie flat on the ground, with their middle at the origin. */
function buildGear(gear: Thing): void {
  const steel = cel("#b9c6c9");
  addPart(gear, createCylinder(0.3, 0.3, 0.15, 20), steel);
  for (let tooth = 0; tooth < 8; tooth++) {
    const angle = (tooth * Math.PI) / 4;
    const place = [Math.cos(angle) * 0.33, 0, Math.sin(angle) * 0.33] as const;
    const part = addPart(gear, createBlock(0.15, 0.15, 0.13), steel, place);
    part.rotation.y = -angle;
  }
  addPart(gear, createCylinder(0.12, 0.12, 0.2, 14), cel(palette.slate));
}

function buildPipe(pipe: Thing): void {
  const lay = (radius: number, length: number, color: string, x: number) => {
    const shape = createCylinder(radius, radius, length, 14);
    addPart(pipe, shape, cel(color), [x, 0, 0]).rotation.z = Math.PI / 2;
  };
  lay(0.105, 0.86, "#3f9d95", 0);
  lay(0.15, 0.11, "#7cc9bd", -0.4);
  lay(0.15, 0.11, "#7cc9bd", 0.4);
  lay(0.07, 0.9, palette.ink, 0);
}

function buildCan(can: Thing): void {
  const lay = (radius: number, length: number, color: string, x: number) => {
    const shape = createCylinder(radius, radius, length, 18);
    addPart(can, shape, cel(color), [x, 0, 0]).rotation.z = Math.PI / 2;
  };
  lay(0.2, 0.5, palette.blue, 0);
  lay(0.215, 0.05, "#dbe7df", -0.23);
  lay(0.215, 0.05, "#dbe7df", 0.23);
  lay(0.205, 0.13, palette.bone, 0);
}

function buildWheel(wheel: Thing): void {
  // More rim than rubber, so that nobody takes it for one of the old tires.
  const tire = createRing(0.3, 0.075, 8, 20);
  addPart(wheel, tire, cel(palette.rubber)).rotation.x = Math.PI / 2;
  addPart(wheel, createCylinder(0.26, 0.26, 0.12, 18), cel("#dbe7df"));
  addPart(wheel, createCylinder(0.1, 0.1, 0.18, 10), cel(palette.red));
}
