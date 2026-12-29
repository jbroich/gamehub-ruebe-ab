import { type Bone, MathUtils, Vector3 } from "three";
import { findFlatSteps } from "../../../shared/minigames/bulky-waste.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { figureDesigns, type FigureName } from "../figures/cast.ts";
import type { Figure } from "../figures/figure.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { minigameScale } from "../minigame/sizes.ts";
import {
  createBall,
  createBox,
  createCone,
  createCylinder,
  createRing,
} from "../shapes/geometries.ts";

const height = 0.29;
/** Things that look out of a basket, and how many points there are for each. */
const filling = [1, 2, 4, 7, 10] as const;
const places: readonly (readonly [x: number, y: number, z: number])[] = [
  [-0.17, 0.3, 0.06],
  [0.17, 0.32, -0.02],
  [0, 0.42, 0.12],
  [-0.12, 0.62, -0.05],
  [0.12, 0.72, 0.02],
];

interface Basket {
  readonly wicker: Bone;
  readonly things: readonly Bone[];
  /** From the joint of the crown to where it stands. */
  readonly rise: number;
  readonly lean: Vector3;
}

/** Everybody balances one on the head, and one sees who has a lot. */
export class Baskets {
  readonly #baskets: readonly Basket[];
  readonly #place = new Vector3();
  readonly #way = new Vector3();

  constructor(pieces: Pieces, cast: readonly FigureName[]) {
    this.#baskets = cast.map((name, position) => {
      const { crown, size } = figureDesigns[name];
      return {
        wicker: pieces.add(buildBasket),
        things: places.map((_, index) =>
          pieces.add((piece) => buildFilling(piece, index + position)),
        ),
        rise: crown.length * size * minigameScale[name] * 0.62,
        lean: new Vector3(),
      };
    });
  }

  /** Where something ends up that somebody catches. Writes into `place`. */
  findOpening(position: number, place: Vector3): Vector3 {
    const basket = this.#baskets[position];
    return basket ? place.copy(basket.wicker.position) : place;
  }

  /** Once the figure is where it belongs. */
  show(
    position: number,
    figure: Figure,
    pawn: Pawn,
    options: { points: number; time: number; seconds: number },
  ): void {
    const basket = this.#baskets[position];
    if (!basket) return;
    const { points, time, seconds } = options;
    const { wicker, things, rise, lean } = basket;
    const isLying = findFlatSteps(pawn) > 0;
    const share = 1 - Math.exp(-6 * seconds);
    const sway = 0.014 * Math.min(8, points) * Math.sin(time * 4.8 + position);
    lean.x += (-pawn.velocityX * 0.028 + sway - lean.x) * share;
    lean.z += (-pawn.velocityZ * 0.028 - lean.z) * share;
    const place = figure.placeOf("crown", this.#place);
    if (isLying) place.y = Math.max(0.2, place.y);
    else place.y += rise;
    const heading = figure.object.rotation.y;
    wicker.position.copy(place);
    // On its side next to its owner, until they have both their legs again.
    if (isLying) wicker.rotation.set(-1.35, heading, 0, "YXZ");
    else wicker.rotation.set(lean.z * 0.5, heading, -lean.x * 0.5, "YXZ");
    wicker.scale.setScalar(1);
    things.forEach((thing, index) => {
      const spot = places[index];
      if (!spot || points < (filling[index] ?? Infinity)) {
        hidePiece(thing);
        return;
      }
      this.#way.set(...spot).applyEuler(wicker.rotation);
      thing.position.copy(place).add(this.#way);
      thing.position.x += lean.x * spot[1];
      thing.position.z += lean.z * spot[1];
      thing.rotation.copy(wicker.rotation);
      thing.rotation.z += MathUtils.lerp(-0.3, 0.3, (index * 0.4) % 1);
      thing.scale.setScalar(1);
    });
  }
}

function buildBasket(piece: Thing): void {
  const wicker = cel(palette.palePlank);
  const wall = createCylinder(0.37, 0.27, height, 20);
  addPart(piece, wall, wicker, [0, height / 2, 0]);
  const inside = createCylinder(0.32, 0.32, 0.02, 20);
  addPart(piece, inside, cel(palette.oldWood), [0, height - 0.004, 0]);
  for (const [y, radius] of [
    [0.07, 0.3],
    [0.17, 0.34],
    [height, 0.37],
  ] as const) {
    const band = createRing(radius, 0.035, 6, 22);
    addPart(piece, band, cel(palette.darkPlank), [0, y, 0]).rotation.x =
      Math.PI / 2;
  }
  for (const side of [-1, 1]) {
    const handle = createRing(0.11, 0.028, 6, 14);
    addPart(piece, handle, cel(palette.darkPlank), [
      side * 0.41,
      0.22,
      0,
    ]).rotation.y = 0.2;
  }
}

/** Small, but each of them is known from the yard. */
function buildFilling(piece: Thing, number: number): void {
  switch (number % 5) {
    case 0:
      addPart(piece, createCone(0.13, 0.32, 12), cel(palette.red), [0, 0.1, 0]);
      addPart(piece, createBall(0.11, 12, 8), cel("#f0b48a"), [0, -0.07, 0.02]);
      return;
    case 1:
      addPart(piece, createBox(0.36, 0.24, 0.16, 0.03), cel("#d9641a"));
      return;
    case 2: {
      const shade = createCylinder(0.09, 0.18, 0.2, 14);
      addPart(piece, shade, flat(palette.lampLight), [0, 0.08, 0]);
      const stand = createCylinder(0.025, 0.025, 0.2, 8);
      addPart(piece, stand, cel("#c48a4a"), [0, -0.08, 0]);
      return;
    }
    case 3:
      addPart(piece, createCylinder(0.13, 0.11, 0.24, 14), cel("#7fc4d6"));
      addPart(piece, createBall(0.09, 10, 8), cel("#ffcb1f"), [0, 0.15, 0]);
      return;
    default:
      addPart(piece, createBall(0.15, 12, 8), cel(palette.teal));
      addPart(
        piece,
        createCylinder(0.06, 0.06, 0.2, 10),
        cel(palette.bone),
        [0, 0.12, 0],
      );
  }
}
