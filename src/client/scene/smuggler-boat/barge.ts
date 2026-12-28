import { type Bone, MathUtils } from "three";
import {
  smugglerBoat,
  type Hazard,
} from "../../../shared/minigames/smuggler-boat.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBox,
  createCutout,
  createCylinder,
  createPanel,
  createSlab,
  type FlatPoint,
} from "../shapes/geometries.ts";

/** So many of each kind are close to the camera at once, at most. */
const mostBarges = 3;
const mostBuoys = 8;
const visibleWay = 19;

/** Barges and buoys, exactly where the rules say they are. */
export class Hazards {
  readonly #barges: readonly Bone[];
  readonly #buoys: readonly Bone[];
  /** How far each buoy is pushed below the water, by its number. */
  readonly #sunk = new Map<number, number>();

  constructor(pieces: Pieces) {
    this.#barges = Array.from({ length: mostBarges }, () =>
      pieces.add(buildBarge),
    );
    this.#buoys = Array.from({ length: mostBuoys }, () =>
      pieces.add(buildBuoy),
    );
  }

  /**
   * @param x Where the camera looks.
   * @param isHit Whether a boat is right above a buoy.
   */
  show(
    hazards: readonly Hazard[],
    x: number,
    beat: number,
    seconds: number,
    isHit: (buoy: Hazard) => boolean,
  ): void {
    const near = hazards.filter((one) => Math.abs(one.x - x) < visibleWay);
    const barges = near.filter(({ kind }) => kind === "BARGE");
    this.#barges.forEach((joint, index) => {
      const barge = barges[index];
      if (!barge) return hidePiece(joint);
      joint.scale.setScalar(1);
      const swell = Math.sin(beat * 1.1 + barge.id);
      joint.position.set(barge.x, 0.03 * swell, barge.z);
      joint.rotation.set(0.012 * swell, 0, 0.008 * swell);
    });
    const buoys = near.filter(({ kind }) => kind === "BUOY");
    this.#buoys.forEach((joint, index) => {
      const buoy = buoys[index];
      if (!buoy) return hidePiece(joint);
      joint.scale.setScalar(1);
      const before = this.#sunk.get(buoy.id) ?? 0;
      const goal = isHit(buoy) ? 1 : 0;
      const sunk = before + (goal - before) * (1 - Math.exp(-9 * seconds));
      this.#sunk.set(buoy.id, sunk);
      const swell = Math.sin(beat * 2.3 + buoy.id * 1.7);
      joint.position.set(buoy.x, 0.05 * swell - sunk * 1.15, buoy.z);
      const lean = MathUtils.lerp(0.1 * swell, 1.1, sunk);
      joint.rotation.set(0.08 * swell, 0, -lean);
    });
  }
}

const { halfWidth, halfDepth } = smugglerBoat.barge;

/** Comes from the right and has never made way for anybody. */
function buildBarge(barge: Thing): void {
  const long = halfWidth;
  const side: FlatPoint[] = [
    [-long, 1.15],
    [-long + 0.75, -0.2],
    [long - 0.2, -0.2],
    [long, 1.05],
    [long - 1.2, 0.92],
    [-long + 1.5, 0.92],
  ];
  const width = 2 * halfDepth;
  const hull = createSlab(side, width);
  addPart(barge, hull, cel("#7a2f26"), [0, 0, -halfDepth]);
  const line = createBox(2 * long - 1.2, 0.16, width + 0.04, 0.02);
  addPart(barge, line, cel(palette.bone), [0.15, 0.62, 0]);
  const deck = createBox(2 * long - 1.6, 0.1, width - 0.2, 0.02);
  addPart(barge, deck, cel("#5b4a44"), [0, 0.95, 0]);
  const cabin = createBox(1.5, 1.25, 1.8, 0.06);
  addPart(barge, cabin, cel(palette.bone), [long - 1.35, 1.6, 0]);
  const roof = createBox(1.8, 0.14, 2.1, 0.04);
  addPart(barge, roof, cel(palette.darkRust), [long - 1.35, 2.28, 0]);
  const chimney = createCylinder(0.13, 0.13, 0.7, 12);
  addPart(barge, chimney, cel(palette.iron), [long - 0.9, 2.6, -0.4]);
  for (const z of [-0.45, 0.45]) {
    const pane = addDecal(
      barge,
      createPanel(0.62, 0.5),
      flat(palette.windowLight),
      [long - 2.11, 1.75, z],
    );
    pane.rotation.y = -Math.PI / 2;
  }
  addDecal(barge, createPanel(0.9, 0.5), flat(palette.windowLight), [
    long - 1.35,
    1.75,
    0.91,
  ]);
  const colors = [palette.orange, palette.darkOrange, "#e09a2c"];
  for (let pumpkin = 0; pumpkin < 15; pumpkin++) {
    const row = pumpkin % 3;
    const place = [
      -long + 1.65 + Math.floor(pumpkin / 3) * 0.72 + row * 0.12,
      1.2 + (pumpkin % 2) * 0.16,
      (row - 1) * 0.68,
    ] as const;
    const ball = createBall(0.38, 14, 9);
    const paint = cel(colors[pumpkin % 3] ?? palette.orange);
    addPart(barge, ball, paint, place).scale.y = 0.82;
  }
  // Two lamps, so that nobody can say they had not seen it.
  for (const [z, color] of [
    [-0.8, "#59d36b"],
    [0.8, "#ff5a3a"],
  ] as const) {
    const post = createCylinder(0.04, 0.04, 0.5, 8);
    addPart(barge, post, cel(palette.iron), [-long + 0.65, 1.3, z]);
    const lamp = createBall(0.13, 12, 8);
    addDecal(barge, lamp, flat(color), [-long + 0.65, 1.6, z]);
  }
  const tire = createCylinder(0.27, 0.27, 0.14, 16);
  for (const x of [-1.6, -0.2, 1.2]) {
    addPart(barge, tire, cel(palette.rubber), [
      x,
      0.42,
      halfDepth + 0.06,
    ]).rotation.x = Math.PI / 2;
  }
  // The wave it pushes along.
  const foam = flat("#8fc0c8", { isPulledForward: true });
  for (const edge of [-1, 1]) {
    const wave: FlatPoint[] = [
      [-long - 0.35, 0],
      [-long + 1.2, edge * (halfDepth + 0.45)],
      [-long + 3.4, edge * (halfDepth + 0.6)],
      [-long + 1.3, edge * (halfDepth + 0.05)],
      [-long + 0.1, 0],
    ];
    const points = edge > 0 ? wave.toReversed() : wave;
    layDown(addDecal(barge, createCutout(points), foam, [0, 0.03, 0]));
  }
}

function buildBuoy(buoy: Thing): void {
  const { half } = smugglerBoat.buoy;
  addPart(
    buoy,
    createCylinder(half, half * 0.9, 0.3, 18),
    cel(palette.rust),
    [0, 0.08, 0],
  );
  addPart(
    buoy,
    createCylinder(0.1, half * 0.85, 0.62, 16),
    cel(palette.bone),
    [0, 0.53, 0],
  );
  const band = createCylinder(0.16, 0.24, 0.18, 16);
  addPart(buoy, band, cel(palette.rust), [0, 0.56, 0]);
  addPart(
    buoy,
    createCylinder(0.1, 0.1, 0.06, 12),
    cel(palette.iron),
    [0, 0.87, 0],
  );
  addPart(buoy, createBall(0.1, 12, 8), flat(palette.fire), [0, 0.98, 0]);
}
