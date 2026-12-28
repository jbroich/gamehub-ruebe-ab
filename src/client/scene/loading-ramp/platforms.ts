import { type Bone } from "three";
import {
  loadingRamp,
  type Ramp,
} from "../../../shared/minigames/loading-ramp.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBlock,
  createBox,
  createCutout,
  createCylinder,
  createPanel,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { deckThickness, roadY, seam } from "./measures.ts";

const { bayWidth, bayDepth } = loadingRamp;
const width = bayWidth - seam;
const steels = ["#8b9ea6", "#7e929c"] as const;
/** How high a platform jumps while its truck cannot wait any longer. */
const rattle = 0.022;

/** The ramp itself: loose platforms, and what blinks before one leaves. */
export class Platforms {
  readonly #platforms: readonly {
    deck: Bone;
    legs: Bone;
    warning: Bone;
    arrow: Bone;
  }[];

  constructor(pieces: Pieces, ramp: Ramp) {
    this.#platforms = Array.from({ length: ramp.bayCount }, (_, bay) => ({
      deck: pieces.add((piece) => buildDeck(piece, bay)),
      legs: pieces.add(buildLegs),
      warning: pieces.add(buildWarning),
      arrow: pieces.add(buildArrow),
    }));
  }

  show(ramp: Ramp, step: number, isCalm: boolean): void {
    this.#platforms.forEach(({ deck, legs, warning, arrow }, bay) => {
      const offset = ramp.offsetAt(bay, step);
      const urgency = ramp.findUrgency(bay, step);
      const x = ramp.findBayX(bay);
      if (offset === undefined) {
        for (const joint of [deck, legs, warning, arrow]) hidePiece(joint);
        return;
      }
      const isShaking = !isCalm && (urgency > 0.45 || offset > 0);
      const shake = isShaking ? rattle * Math.sin(step * 2.7 + bay) : 0;
      for (const joint of [deck, warning, arrow]) {
        joint.position.set(x, shake, offset);
      }
      deck.scale.setScalar(1);
      // Once the truck is below it, the platform needs its own legs no more.
      legs.position.set(x, 0, 0);
      legs.scale.setScalar(offset === 0 && urgency < 0.45 ? 1 : 0);
      // Faster and faster, and red for as long as it is dark.
      const pace = 0.16 + 0.24 * urgency;
      const isLit = urgency > 0 && Math.sin(step * pace * Math.PI) > -0.2;
      warning.scale.setScalar(isLit ? 1 : 0);
      if (urgency > 0) {
        arrow.scale.setScalar(1);
        arrow.position.z += isCalm ? 0 : 0.3 * ((step * 0.06) % 1);
      } else hidePiece(arrow);
    });
  }
}

/** Steel plates on a frame, and a front edge nobody can overlook. */
function buildDeck(deck: Thing, bay: number): void {
  const plate = createBox(width, 0.12, bayDepth, 0.02);
  addPart(deck, plate, cel(steels[bay % 2] ?? ""), [0, -0.06, 0]);
  const frame = createBlock(width - 0.12, deckThickness - 0.12, bayDepth - 0.1);
  const y = -0.12 - (deckThickness - 0.12) / 2;
  addPart(deck, frame, cel(palette.iron), [0, y, 0]);
  const front = createBlock(width, deckThickness, 0.1);
  const frontZ = bayDepth / 2 - 0.04;
  addPart(deck, front, cel(palette.acid), [0, -deckThickness / 2, frontZ]);
  const ink = flat(palette.ink, { isPulledForward: true });
  for (let stripe = 0; stripe < 5; stripe++) {
    const mark: FlatPoint[] = [
      [-0.16, -deckThickness / 2],
      [0.04, -deckThickness / 2],
      [0.2, deckThickness / 2],
      [0, deckThickness / 2],
    ];
    const x = (stripe - 2) * 0.43;
    addDecal(deck, createCutout(mark), ink, [
      x,
      -deckThickness / 2,
      frontZ + 0.055,
    ]);
  }
  const edge = flat(palette.acid, { isPulledForward: true });
  layDown(
    addDecal(deck, createPanel(width - 0.06, 0.14), edge, [
      0,
      0.004,
      frontZ - 0.12,
    ]),
  );
  // Small bars, so that nobody slips. In theory.
  const tread = flat("#6b7f8a", { isPulledForward: true });
  for (let row = 0; row < 7; row++) {
    for (let column = 0; column < 3; column++) {
      const bar = layDown(
        addDecal(deck, createPanel(0.3, 0.05), tread, [
          (column - 1) * 0.62 + (row % 2 ? 0.14 : -0.14),
          0.004,
          (row - 3.2) * 0.64,
        ]),
      );
      bar.rotation.z = row % 2 ? 0.7 : -0.7;
    }
  }
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) {
      const bolt = createCylinder(0.06, 0.06, 0.03, 8);
      addPart(deck, bolt, cel(palette.bone), [
        side * (width / 2 - 0.16),
        0.01,
        end * (bayDepth / 2 - 0.36),
      ]);
    }
  }
}

function buildLegs(legs: Thing): void {
  const height = -roadY - deckThickness;
  for (const side of [-1, 1]) {
    for (const z of [-1.9, 1.9]) {
      const leg = createBox(0.16, height, 0.16, 0.02);
      const place = [side * 0.84, roadY + height / 2, z] as const;
      addPart(legs, leg, cel(palette.iron), place);
      const foot = createBox(0.36, 0.08, 0.36, 0.02);
      addPart(legs, foot, cel(palette.iron), [place[0], roadY + 0.05, z]);
    }
  }
  const brace = createBlock(1.6, 0.12, 0.1);
  addPart(legs, brace, cel(palette.slate), [0, roadY + height * 0.45, 1.9]);
}

/** A red frame all around, and two bars across. */
function buildWarning(warning: Thing): void {
  const red = flat(palette.red, { isPulledForward: true });
  const lay = (wide: number, deep: number, x: number, z: number) =>
    layDown(addDecal(warning, createPanel(wide, deep), red, [x, 0.014, z]));
  const [halfWidth, halfDepth] = [width / 2 - 0.12, bayDepth / 2 - 0.36];
  for (const side of [-1, 1]) {
    lay(0.2, 2 * halfDepth, side * halfWidth, -0.12);
    lay(2 * halfWidth, 0.2, 0, side * halfDepth - 0.12);
  }
}

/** Points to where all of this will go. */
function buildArrow(arrow: Thing): void {
  const shape = (scale: number): FlatPoint[] =>
    [
      [0, -0.62],
      [0.56, 0.02],
      [0.24, 0.02],
      [0.24, 0.56],
      [-0.24, 0.56],
      [-0.24, 0.02],
      [-0.56, 0.02],
    ].map(([x = 0, y = 0]) => [x * scale, y * scale] as const);
  const ink = flat(palette.ink, { isPulledForward: true });
  const bone = flat(palette.bone, { isPulledForward: true });
  layDown(addDecal(arrow, createCutout(shape(1.16)), ink, [0, 0.02, 0.9]));
  layDown(addDecal(arrow, createCutout(shape(0.94)), bone, [0, 0.026, 0.9]));
}
