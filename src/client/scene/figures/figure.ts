import { Group, Matrix4, type Vector3 } from "three";
import type { FigureDesign } from "./design.ts";
import { baron } from "./baron.ts";
import { knarz } from "./knarz.ts";
import { splitter } from "./splitter.ts";
import { zunder } from "./zunder.ts";

export type FigureName = "KNARZ" | "ZUNDER" | "BARON" | "SPLITTER";

export const figureDesigns: Record<FigureName, FigureDesign> = {
  KNARZ: knarz,
  ZUNDER: zunder,
  BARON: baron,
  SPLITTER: splitter,
};

/** What a figure can show so far. Movement of its joints follows in 1.1. */
export type Posture = "STANDING" | "LEAPING";

/**
 * A member of the gang on the stage. Whoever moves it only sets where it is and
 * what it does, how that looks is decided in here.
 */
export class Figure {
  /** Belongs into the scene. */
  readonly object = new Group();
  posture: Posture = "STANDING";
  /** Angle around the vertical axis, at 0 the figure looks south. */
  heading = 0;
  /** Leans to the side, as an angle. */
  tilt = 0;
  /** Presses the figure together, for example when it lands. */
  squash = 0;

  readonly #size: number;
  readonly #postures: Record<Posture, Group>;
  readonly #shown = new Matrix4();
  #shownPosture: Posture | undefined;
  #time = 0;

  constructor(size: number, postures: Record<Posture, Group>) {
    this.#size = size;
    this.#postures = postures;
    this.object.add(postures.STANDING, postures.LEAPING);
    this.object.rotation.order = "YXZ";
  }

  /** Where the feet are. */
  get position(): Vector3 {
    return this.object.position;
  }

  /** Returns whether the figure looks different than before. */
  advance(seconds: number, isCalm: boolean): boolean {
    this.#time += seconds;
    const isStanding = this.posture === "STANDING";
    const breath = isCalm || !isStanding ? 0 : this.#breathe();
    const squash = this.squash + breath;
    this.object.rotation.set(0, this.heading, this.tilt);
    this.object.scale
      .set(1 + squash, 1 - squash * 1.4, 1 + squash)
      .multiplyScalar(this.#size);
    this.#postures.STANDING.visible = isStanding;
    this.#postures.LEAPING.visible = !isStanding;

    this.object.updateMatrix();
    const hasChanged =
      this.posture !== this.#shownPosture ||
      !this.object.matrix.equals(this.#shown);
    this.#shown.copy(this.object.matrix);
    this.#shownPosture = this.posture;
    return hasChanged;
  }

  #breathe(): number {
    // The size shifts the rhythm, so that the gang does not breathe in step.
    return -0.012 * Math.sin(this.#time * 2.4 + this.#size * 40);
  }
}
