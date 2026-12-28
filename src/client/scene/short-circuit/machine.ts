import { type Bone, MathUtils } from "three";
import {
  type CircuitRound,
  findGoalSide,
  findSchedule,
  floorHalfWidth,
  roomHalfDepth,
  shortCircuit,
} from "../../../shared/minigames/short-circuit.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBox,
  createCutout,
  createCylinder,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { createArc } from "./bolt.ts";
import { stepHeight, wallZ } from "./measures.ts";
import { insulatorTop, insulatorZ } from "./room.ts";

const leverPlace = { x: -3.7, y: stepHeight + 1.15, z: wallZ + 1.5 };
const leverAngles = { off: -0.85, on: 0.95 };
const chevronCount = 3;
const ladderCount = 4;

/** Everything on the machine that moves: who throws the switch, nobody knows. */
export class Machine {
  readonly #lever: Bone;
  readonly #lamps: readonly { off: Bone; on: Bone }[];
  /** Arrows on the mat where everybody has to go. */
  readonly #chevrons: readonly Bone[];
  readonly #ladder: readonly Bone[];

  constructor(pieces: Pieces) {
    const socket = pieces.add((piece) => {
      addPart(piece, createBox(0.8, 1.5, 0.35, 0.05), cel("#7c8794"));
      addPart(
        piece,
        createBox(0.8, 0.9, 0.5, 0.05),
        cel(palette.iron),
        [0, -1, 0],
      );
      for (const y of [-0.45, 0.45]) {
        const jaw = createBox(0.42, 0.12, 0.2, 0.02);
        addPart(piece, jaw, cel("#d98a3a"), [0, y, 0.24]);
      }
    });
    socket.position.set(leverPlace.x, leverPlace.y, leverPlace.z);
    this.#lever = pieces.add((piece) => {
      for (const side of [-1, 1]) {
        const blade = createBox(0.07, 1, 0.07, 0.01);
        addPart(piece, blade, cel("#d98a3a"), [side * 0.17, 0.45, 0]);
      }
      const bar = createCylinder(0.05, 0.05, 0.44, 10);
      addPart(piece, bar, cel(palette.iron), [0, 0.95, 0]).rotation.z =
        Math.PI / 2;
      const grip = createCylinder(0.09, 0.09, 0.42, 14);
      addPart(piece, grip, cel(palette.red), [0, 1.16, 0]);
      addPart(piece, createBall(0.12, 14, 10), cel(palette.red), [0, 1.4, 0]);
    });
    this.#lever.position.set(
      leverPlace.x,
      leverPlace.y - 0.05,
      leverPlace.z + 0.3,
    );
    this.#lamps = shortCircuit.rounds.map((_, index) => {
      const place = (lamp: Bone) => {
        const x = (index - (shortCircuit.rounds.length - 1) / 2) * 0.52;
        lamp.position.set(x, stepHeight + 2.02, wallZ + 2.12);
        return lamp;
      };
      const build = (color: string) =>
        place(
          pieces.add((piece) => {
            const glass = createBall(0.17, 14, 10);
            addPart(piece, glass, flat(color));
            const base = createCylinder(0.13, 0.15, 0.12, 12);
            addPart(piece, base, cel(palette.rubber), [0, -0.17, 0]);
          }),
        );
      return { off: build("#4a3a3a"), on: build("#ffb52e") };
    });
    this.#chevrons = Array.from({ length: chevronCount }, () =>
      pieces.add((piece) => {
        for (const [size, color, height] of [
          [1.22, palette.ink, 0],
          [1, palette.acid, 0.006],
        ] as const) {
          const shape = createCutout([
            [-0.28 * size, -0.55 * size],
            [0.02 * size, -0.55 * size],
            [0.34 * size, 0],
            [0.02 * size, 0.55 * size],
            [-0.28 * size, 0.55 * size],
            [0.04, 0],
          ]);
          const paint = flat(color, { isPulledForward: true });
          layDown(addDecal(piece, shape, paint, [0, height, 0]));
        }
      }),
    );
    this.#ladder = Array.from({ length: ladderCount }, (_, index) =>
      pieces.add((piece) => {
        const turns =
          index % 2
            ? [0, 0.14, -0.12, 0.1, -0.05]
            : [0, -0.12, 0.13, -0.1, 0.06];
        const outer = createCutout(createArc(1.55, 0.17, turns));
        addPart(piece, outer, flat(palette.neonBlue));
        const core = createCutout(createArc(1.4, 0.07, turns));
        addDecal(
          piece,
          core,
          flat("#ffffff", { isPulledForward: true }),
          [0, 0.04, 0.012],
        );
      }),
    );
  }

  /**
   * @param step Of the own figure, for everything it has to keep up with.
   * @param isOn Whether there is current on the floor that everybody can see.
   */
  show(
    round: CircuitRound,
    step: number,
    isOn: boolean,
    isOff: boolean,
    isCalm: boolean,
  ): void {
    const { startsAt } = round;
    const { darkAt, opensAt } = findSchedule(round);
    const on = MathUtils.smoothstep(step, startsAt - 5, startsAt);
    const off = MathUtils.smoothstep(step, darkAt, darkAt + 8);
    const share = isOff ? 0 : on - off;
    this.#lever.rotation.x = MathUtils.lerp(
      leverAngles.off,
      leverAngles.on,
      share,
    );
    this.#lamps.forEach((lamp, index) => {
      const isLit = index <= round.number && step >= startsAt;
      lamp.on.scale.setScalar(isLit ? 1 : 0);
      lamp.off.scale.setScalar(isLit ? 0 : 1);
    });

    const goalSide = findGoalSide(round);
    const isWalking = !isOff && step > opensAt - 12 && step <= round.endsAt;
    this.#chevrons.forEach((chevron, index) => {
      if (!isWalking) return hidePiece(chevron);
      const beat = isCalm
        ? 0
        : Math.max(0, Math.sin(step * 0.35 - index)) * 0.14;
      const row = (index - (chevronCount - 1) / 2) * (roomHalfDepth * 0.62);
      chevron.position.set(goalSide * (floorHalfWidth + 1.35), 0.03, row);
      chevron.rotation.y = goalSide > 0 ? 0 : Math.PI;
      chevron.scale.setScalar(1.15 + beat);
    });

    const beat = isCalm ? 0 : Math.floor(step / 3);
    this.#ladder.forEach((arc, index) => {
      if (!isOn) return hidePiece(arc);
      const { between } = createRandom(5 + index * 97 + beat * 3571);
      between(0, 1);
      const side = index % 2 ? 1 : -1;
      arc.position.set(side * 0.14, insulatorTop + 0.02, insulatorZ + 0.05);
      arc.rotation.z = -side * (Math.PI / 2) + between(-0.2, 0.2);
      arc.scale.set(between(0.8, 1.3), between(0.9, 1.05), 1);
    });
  }
}
