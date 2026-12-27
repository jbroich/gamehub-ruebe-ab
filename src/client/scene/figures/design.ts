import type { Object3D } from "three";
import type { Drawing } from "../ink/paint.ts";
import type { Position } from "../ink/parts.ts";
import type { FlatPoint } from "../shapes/geometries.ts";
import type { Body, BodyShape } from "./body.ts";
import type { Expression } from "./face-brush.ts";
import type { BootLook, FistLook, Limb, LimbRadii, Side } from "./limbs.ts";
import type { Stance } from "./pose.ts";
import type { Temperament } from "./temperament.ts";

/** What clothes and leaves can hang on. Each of them moves in its own way. */
export interface Hooks {
  /** Bends with the body. */
  readonly trunk: Object3D;
  /** Sways on top of the body. */
  readonly crown: Object3D;
  /** Is pulled along by the thighs. */
  readonly trousers: Object3D;
  /** Hangs down from the waist and swings around the legs. */
  readonly coat: Object3D;
}

/** Everything that makes a member of the gang look and move like nobody else. */
export interface FigureDesign {
  /** Compared to the size in which all of them were drawn. */
  readonly size: number;
  readonly stance: Stance;
  readonly temperament: Temperament;
  readonly body: BodyShape;
  /** The heights between which the body bends. */
  readonly waist: { readonly from: number; readonly to: number };
  /** Where the part starts that sways on top, and how long it is. */
  readonly crown: { readonly at: Position; readonly length: number };
  readonly trousers?: {
    /** The heights between which they start to follow the thighs. */
    readonly from: number;
    readonly to: number;
    /** How wide the place in the middle is that belongs to both legs. */
    readonly gap: number;
    /** How far thighs move in, and trousers out, once the legs move. */
    readonly spread: number;
  };
  /** The heights between which a coat swings freely. */
  readonly coat?: { readonly hinge: number; readonly hem: number };
  readonly face: {
    readonly width: number;
    readonly height: number;
    /** Where on the body its middle is. */
    readonly at: number;
    readonly paint: (expression: Expression) => Drawing;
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
  readonly dress: (hooks: Hooks, body: Body) => void;
  readonly dressArm?: (forearm: Object3D, arm: Limb, side: Side) => void;
}
