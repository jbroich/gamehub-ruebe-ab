import { Color } from "three";

/**
 * A picture painted by code. It is only drawn once a graphics card needs it,
 * so the scene can also be built where there is no canvas, as in tests.
 */
export interface Drawing {
  readonly width: number;
  readonly height: number;
  readonly draw: (context: CanvasRenderingContext2D) => void;
}

/** What a part of the scene is painted with. */
export interface Paint {
  /** Cel paint shows light and shadow in hard steps, flat paint shines by itself. */
  readonly finish: "CEL" | "FLAT";
  readonly color: string;
  readonly drawing?: Drawing;
  /** Below 1, whatever is behind shines through. */
  readonly opacity: number;
  /** Paint on a curved surface has to win against the surface below it. */
  readonly isPulledForward: boolean;
  /** Light adds to whatever is behind it and hides nothing. */
  readonly isLight: boolean;
}

type PaintOptions = Partial<Omit<Paint, "finish" | "color">>;

const defaults = { opacity: 1, isPulledForward: false, isLight: false };

export function cel(color: string, options: PaintOptions = {}): Paint {
  return { ...defaults, ...options, finish: "CEL", color };
}

export function flat(color: string, options: PaintOptions = {}): Paint {
  return { ...defaults, ...options, finish: "FLAT", color };
}

/**
 * Light of this color, for pools on the ground and for a glow around lamps. Only
 * for decals. Its strength is part of the color, so all lights share one batch.
 */
export function light(
  color: string,
  strength: number,
  drawing?: Drawing,
): Paint {
  const dimmed = new Color(color).multiplyScalar(strength);
  return flat(`#${dimmed.getHexString()}`, {
    isLight: true,
    ...(drawing && { drawing }),
  });
}
