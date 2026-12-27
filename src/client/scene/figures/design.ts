import type { Object3D } from "three";
import type { Drawing } from "../ink/paint.ts";
import type { FlatPoint } from "../shapes/geometries.ts";
import type { Body, BodyShape } from "./body.ts";
import type { BootLook, FistLook, Limb, LimbRadii, Side } from "./limbs.ts";
import type { Mood, Stance } from "./poses.ts";

/** Everything that makes a member of the gang look like nobody else. */
export interface FigureDesign {
  /** Compared to the size in which all of them were drawn. */
  readonly size: number;
  readonly stance: Stance;
  readonly body: BodyShape;
  readonly face: {
    readonly width: number;
    readonly height: number;
    /** Where on the body its middle is. */
    readonly at: number;
    readonly paint: (mood: Mood) => Drawing;
  };
  /** Distance from the middle of the body and height above the ground. */
  readonly shoulder: FlatPoint;
  readonly hip: FlatPoint;
  readonly armLengths: readonly [upper: number, lower: number];
  readonly armRadii: LimbRadii;
  readonly armColor: string;
  readonly legLengths: readonly [upper: number, lower: number];
  readonly legRadii: LimbRadii;
  readonly legColor: string;
  /** Only given if something shows through a hole in the trousers. */
  readonly bareKneeColor?: string;
  readonly fist: FistLook;
  readonly boot: BootLook;
  /** Leaves, clothes and everything else on the body. */
  readonly dress: (figure: Object3D, body: Body) => void;
  readonly dressArm?: (figure: Object3D, arm: Limb, side: Side) => void;
}
