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
  /** Leaves around the neck, whose tips have a life of their own. */
  readonly collar: Object3D;
  /** Dangles from a hand or around the neck. */
  readonly pendulum: Object3D;
  /**
   * Small things that fly off the head for a moment. They are built where they
   * are in the middle of their flight.
   */
  readonly burst: Object3D;
}

/** Something that hangs down and swings along, like a bag or a chain. */
export interface PendulumPlan {
  /**
   * A thing in the left hand hangs straight down wherever the arm goes. A thing
   * around the neck lies on the belly and only comes off it to the front.
   */
  readonly hangsOn: "LEFT_HAND" | "NECK";
  /** Where it hangs in the stance. */
  readonly at: Position;
  /** From there to its lowest point */
  readonly length: number;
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
  readonly crown: {
    readonly at: Position;
    readonly length: number;
    /**
     * An angle, for leaves so long and stiff that they would stick out of
     * whatever lies on the head. Below a load, they fold back by that much.
     */
    readonly foldsBack?: number;
  };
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
  /**
   * Leaves that grow out of the body at a distance of `radius` from its middle
   * and end `length` further outside.
   */
  readonly collar?: {
    readonly at: Position;
    readonly radius: number;
    readonly length: number;
    /** How much the tips sway, compared to what sways on top of the body. */
    readonly sway: number;
    /** How far they fly up when a coat would be blown back all the way. */
    readonly lift: number;
  };
  readonly pendulum?: PendulumPlan;
  /** Inside of the head, where whatever bursts off it comes from. */
  readonly burst?: Position;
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
  /** Rings and the like. Is called for the fist and for the open fingers. */
  readonly dressHand?: (hand: Object3D, side: Side, isOpen: boolean) => void;
}

/** Enough to build somebody who does not belong to the gang and never walks. */
export type FigureLook = Omit<FigureDesign, "temperament">;
