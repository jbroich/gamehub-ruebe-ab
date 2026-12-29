import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Matrix3,
  Matrix4,
  type Object3D,
  Vector3,
} from "three";
import { type Grip, Jointed, mostPulls } from "./joints.ts";
import type { Drawing, Paint } from "./paint.ts";
import { Part, Thing } from "./parts.ts";
import type { Tone } from "./tone.ts";

/** Parts with the same kind of paint, merged into one geometry. */
export interface Batch {
  readonly geometry: BufferGeometry;
  /** The color of each part is in the geometry, everything else applies to all. */
  readonly paint: Paint;
  readonly isDecal: boolean;
  readonly castsShadow: boolean;
  /** Whether its points follow the joints of a skeleton. */
  readonly isJointed: boolean;
  /** Whether some of it steps back, see `Tone`. */
  readonly isToned?: boolean;
}

/** One byte in the picture holds the number of a thing. */
export const mostThings = 254;
/** The last one belongs to whoever has to stand out, see `InkRenderer`. */
export const outstandingThing = 255;
/** Two bytes hold the number of a part. This is the largest prime below them. */
const mostParts = 65521;

interface NumberedPart {
  part: Part;
  partNumber: number;
  thingNumber: number;
  gripAt?: Grip;
  /** Only while tones are used at all, even for whatever has none */
  tone?: Tone | "NONE";
}

/**
 * Merges parts into few batches, because every draw call costs time and the
 * district has thousands of parts. Each part and each thing gets a number that
 * the renderer writes into the picture: lines appear where the numbers differ.
 */
export class Baker {
  #quietThings: number;
  #parts = 0;
  #quietCount = 0;
  #loudCount = 0;
  #latestNumber = 0;
  readonly #things = new Map<Object3D, number>();
  readonly #drawings = new Map<Drawing, number>();

  constructor({ quietThings = 0 } = {}) {
    this.#quietThings = quietThings;
  }

  /** Up to this number, outlines are soft. Without any, all are the same. */
  get quietThings(): number {
    return this.#quietThings;
  }

  /** The same as in the constructor, for a scene that only finds out later. */
  reserveQuietThings(count: number): void {
    if (this.#things.size > 0) {
      throw new Error("Some things already have one of these numbers");
    }
    this.#quietThings = count;
  }

  /** How many things got a number so far. */
  get thingCount(): number {
    return this.#things.size;
  }

  /**
   * Bakes everything below `root`, in coordinates relative to it.
   * @param options.without Is left out, because it all moves on its own.
   * @param options.cellOf Splits the batches by place, so that only the visible
   * part of a large scene has to be drawn.
   * @param options.toneOf How far a part steps back. Costs a bit of memory.
   * @param options.isOutstanding Gives it the one number that gets a light rim.
   */
  bake(
    root: Object3D,
    options: {
      without?: readonly Object3D[];
      cellOf?: (position: Vector3) => string;
      toneOf?: (part: Part) => Tone | undefined;
      isOutstanding?: boolean;
    } = {},
  ): Batch[] {
    root.updateWorldMatrix(true, true);
    if (options.isOutstanding) {
      this.#things.set(root, outstandingThing);
      this.#loudCount++;
    }
    const batches = new Map<string, NumberedPart[]>();
    const place = new Vector3();
    const visit = (object: Object3D, outerGrip?: Grip): void => {
      if (options.without?.includes(object)) return;
      const gripAt = object instanceof Jointed ? object.gripAt : outerGrip;
      if (object instanceof Part) {
        const cell = options.cellOf?.(object.getWorldPosition(place)) ?? "";
        const tone = options.toneOf && (options.toneOf(object) ?? "NONE");
        const numbered = this.#number(object, gripAt, tone);
        const key = this.#batchKeyOf(numbered, cell);
        const batch = batches.get(key);
        if (batch) batch.push(numbered);
        else batches.set(key, [numbered]);
      }
      for (const child of object.children) visit(child, gripAt);
    };
    visit(root);
    const toRoot = root.matrixWorld.clone().invert();
    return [...batches.values()].map((parts) => mergeParts(parts, toRoot));
  }

  /** Of the thing that was baked last, for `InkRenderer.putRimAround`. */
  get latestNumber(): number {
    return this.#latestNumber;
  }

  #number(
    part: Part,
    gripAt: Grip | undefined,
    tone: Tone | "NONE" | undefined,
  ): NumberedPart {
    this.#parts++;
    const isQuiet = typeof tone === "object" && tone.isQuiet;
    return {
      part,
      gripAt,
      ...(tone && { tone }),
      partNumber: this.#parts,
      // Decals leave the numbers of what is below them untouched.
      thingNumber: part.isDecal ? 0 : this.#thingNumberOf(part, isQuiet),
    };
  }

  #thingNumberOf(part: Part, isQuiet: boolean): number {
    let thing: Object3D | null = part;
    while (thing && !(thing instanceof Thing)) thing = thing.parent;
    const key = thing ?? part;
    const known = this.#things.get(key);
    if (known !== undefined) return known;
    // Zero belongs to the sky. After the last number it starts again: two
    // things with the same number only lose the thick line where they touch.
    const { quietThings } = this;
    const next =
      quietThings > 0 && isQuiet
        ? (this.#quietCount++ % quietThings) + 1
        : quietThings + (this.#loudCount++ % (mostThings - quietThings)) + 1;
    this.#things.set(key, next);
    this.#latestNumber = next;
    return next;
  }

  #batchKeyOf(
    { part, partNumber, gripAt, tone }: NumberedPart,
    cell: string,
  ): string {
    const { paint, isDecal, castShadow } = part;
    // Transparent parts are drawn from back to front, so each needs its own.
    if (paint.opacity < 1) return `transparent ${partNumber}`;
    return [
      cell,
      paint.finish,
      this.#drawingNumberOf(paint.drawing),
      paint.isPulledForward,
      paint.isLight,
      isDecal,
      castShadow,
      gripAt !== undefined,
      tone !== undefined,
    ].join();
  }

  #drawingNumberOf(drawing: Drawing | undefined): number {
    if (!drawing) return 0;
    const number = this.#drawings.get(drawing) ?? this.#drawings.size + 1;
    this.#drawings.set(drawing, number);
    return number;
  }
}

function cornerCountOf(geometry: BufferGeometry): number {
  return geometry.index?.count ?? geometry.getAttribute("position").count;
}

function mergeParts(numbered: NumberedPart[], toRoot: Matrix4): Batch {
  const [first] = numbered;
  if (!first) throw new Error("There is nothing to merge");
  let pointCount = 0;
  let cornerCount = 0;
  for (const { part } of numbered) {
    pointCount += part.geometry.getAttribute("position").count;
    cornerCount += cornerCountOf(part.geometry);
  }
  const positions = new Float32Array(pointCount * 3);
  const normals = new Float32Array(pointCount * 3);
  const drawingPoints = new Float32Array(pointCount * 2);
  const colors = new Float32Array(pointCount * 3);
  const numbers = new Uint8Array(pointCount * 4);
  const corners = new Uint32Array(cornerCount);
  const joints = first.gripAt && new Uint8Array(pointCount * mostPulls);
  const shares = first.gripAt && new Float32Array(pointCount * mostPulls);
  const tones = first.tone && new Uint8Array(pointCount * 4);

  const vector = new Vector3();
  const color = new Color();
  const placement = new Matrix4();
  const normalPlacement = new Matrix3();
  let firstPoint = 0;
  let firstCorner = 0;
  for (const { part, partNumber, thingNumber, gripAt, tone } of numbered) {
    const { geometry, paint } = part;
    const position = geometry.getAttribute("position");
    const normal = geometry.getAttribute("normal");
    const uv = geometry.getAttribute("uv");
    placement.multiplyMatrices(toRoot, part.matrixWorld);
    normalPlacement.getNormalMatrix(placement);
    color.set(paint.color);
    // Neighbors have similar numbers. The prime spreads them, so that the
    // difference is large enough to be found in every one of the two bytes.
    const spreadNumber = (partNumber * 7919) % mostParts;
    const inkNumbers = [
      spreadNumber >> 8,
      spreadNumber & 255,
      thingNumber,
      Math.round(part.strokes * strokesOf(tone) * 255),
    ];
    const toneBytes = describeTone(tone);
    for (let point = 0; point < position.count; point++) {
      const target = firstPoint + point;
      vector
        .fromBufferAttribute(position, point)
        .applyMatrix4(placement)
        .toArray(positions, target * 3);
      if (gripAt && joints && shares) {
        gripAt(vector).forEach(([joint, share], pull) => {
          joints[target * mostPulls + pull] = joint;
          shares[target * mostPulls + pull] = share;
        });
      }
      vector
        .fromBufferAttribute(normal, point)
        .applyMatrix3(normalPlacement)
        .normalize()
        .toArray(normals, target * 3);
      if (uv) {
        drawingPoints[target * 2] = uv.getX(point);
        drawingPoints[target * 2 + 1] = uv.getY(point);
      }
      color.toArray(colors, target * 3);
      numbers.set(inkNumbers, target * 4);
      tones?.set(toneBytes, target * 4);
    }
    const partCorners = cornerCountOf(geometry);
    for (let corner = 0; corner < partCorners; corner++) {
      corners[firstCorner + corner] =
        firstPoint + (geometry.index?.getX(corner) ?? corner);
    }
    firstPoint += position.count;
    firstCorner += partCorners;
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new BufferAttribute(drawingPoints, 2));
  geometry.setAttribute("color", new BufferAttribute(colors, 3));
  geometry.setAttribute("inkNumbers", new BufferAttribute(numbers, 4, true));
  if (joints && shares) {
    // Three.js expects these names.
    geometry.setAttribute("skinIndex", new BufferAttribute(joints, mostPulls));
    geometry.setAttribute("skinWeight", new BufferAttribute(shares, mostPulls));
  }
  if (tones) {
    geometry.setAttribute("inkTone", new BufferAttribute(tones, 4, true));
  }
  geometry.setIndex(new BufferAttribute(corners, 1));
  return {
    geometry,
    paint: first.part.paint,
    isDecal: first.part.isDecal,
    castsShadow: first.part.castShadow,
    isJointed: first.gripAt !== undefined,
    isToned: tones !== undefined,
  };
}

function strokesOf(tone: Tone | "NONE" | undefined): number {
  return typeof tone === "object" ? tone.strokes : 1;
}

/** The color as it is seen, so that one byte is enough, and the strength. */
export function describeTone(tone: Tone | "NONE" | undefined): number[] {
  if (typeof tone !== "object") return [0, 0, 0, 0];
  const { r, g, b } = new Color(tone.color);
  return [r, g, b, tone.strength ** 2].map((share) =>
    Math.round(Math.sqrt(share) * 255),
  );
}
