import { Euler, MathUtils, Quaternion, Vector3 } from "three";
import type { FigureName } from "../figures/cast.ts";
import type { Figure } from "../figures/figure.ts";
import { popsAt } from "./throw-acts.ts";

const { smoothstep } = MathUtils;

/** How a die looks in the picture. Written anew for every frame. */
export interface DiePlace {
  readonly position: Vector3;
  readonly quaternion: Quaternion;
  readonly scale: Vector3;
}

/** What somebody does with a die that they did not choose. */
export interface Rejection {
  /** From 0, still in front of the player, to 1, gone for good */
  readonly share: number;
  /** Where the die was when somebody chose another one. */
  readonly from: Readonly<DiePlace>;
  /** Where its middle would be if it lay on the ground. */
  readonly ground: Vector3;
  /** How it was turned when it lay there. */
  readonly lying: Quaternion;
  /** On which side of the others it lies. */
  readonly side: -1 | 1;
  readonly figure: Figure;
  readonly camera: Vector3;
}

const spin = new Euler();
const turn = new Quaternion();
const goal = new Vector3();
const up = new Vector3();

/** Starts where it was, so that nothing jumps. */
function tumble(
  { quaternion }: DiePlace,
  x: number,
  y: number,
  z: number,
): void {
  quaternion.premultiply(turn.setFromEuler(spin.set(x, y, z)));
}

type Reject = (die: DiePlace, rejection: Rejection) => void;

/** `die` still is where it was when somebody chose another one. */
export const rejections: Readonly<Record<FigureName, Reject>> = {
  /** Hammered into the ground, as flat as a coaster. */
  KNARZ(die, { share, ground, from, lying }) {
    const fall = Math.min(1, share / 0.25) ** 2;
    die.quaternion.slerp(lying, fall);
    die.position.y = MathUtils.lerp(from.position.y, ground.y, fall);
    const flat = smoothstep(share, 0.2, 0.28);
    const gone = 1 - smoothstep(share, 0.8, 1);
    const wide = (1 + 0.45 * flat) * gone;
    // Its lying side depends on how it was turned.
    up.set(0, 1, 0).applyQuaternion(turn.copy(die.quaternion).invert());
    for (const axis of ["x", "y", "z"] as const) {
      const isUp = Math.abs(up[axis]) > 0.6;
      die.scale[axis] *= isUp ? MathUtils.lerp(1, 0.1, flat) * gone : wide;
    }
    die.position.y -= 0.32 * flat;
  },
  /** Still too hot. It takes off like a rocket on New Year's Eve. */
  ZUNDER(die, { share, side }) {
    const rise = Math.max(0, share - 0.2) / 0.8;
    const trembling = share < 0.2 ? 0.05 * Math.sin(share * 150) : 0;
    die.position.x += trembling + side * rise * 0.7;
    die.position.y += 9 * rise ** 2;
    tumble(die, 0, rise * 16, -side * rise * 0.6);
  },
  /** Over the shoulder. Somebody else may clean that up. */
  BARON(die, { share, side }) {
    die.position.x += side * share * 1.6;
    die.position.y += 11 * share * (1 - share) - share * 0.4;
    die.position.z -= 5.5 * share;
    tumble(die, -share * 12, 0, -side * share * 3);
    die.scale.multiplyScalar(1 - smoothstep(share, 0.75, 1));
  },
  /** Straight into the audience, just past the ears. */
  SPLITTER(die, { share, side, camera }) {
    goal.copy(camera);
    goal.x += side * 4.2;
    goal.y += 0.6;
    die.position.lerp(goal, share ** 1.6);
    die.position.y += 2.4 * share * (1 - share);
    tumble(die, share * 13, side * share * 5, 0);
    // From here on, it could hide everything.
    if (share > 0.86) die.scale.setScalar(0);
  },
  /** Back into the bag. Nothing is ever thrown away. */
  LOCKE(die, { share, figure }) {
    figure.placeOf("leftHand", goal);
    const eased = smoothstep(share, 0, 0.85);
    die.position.lerp(goal, eased);
    die.position.y += 5 * eased * (1 - eased);
    tumble(die, 0, eased * 7, eased * 5);
    die.scale.multiplyScalar(1 - 0.75 * eased);
    if (share > 0.85) die.scale.multiplyScalar((1 - share) / 0.15);
  },
  /** One last grain. */
  KOLBEN(die, { share }) {
    const heat = Math.min(1, share / popsAt);
    die.scale.multiplyScalar(1 + 0.5 * heat ** 2);
    tumble(die, 0, 0, 0.16 * heat * Math.sin(share * 90));
    if (share >= popsAt) die.scale.setScalar(0);
  },
};
