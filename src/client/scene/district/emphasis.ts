import { type Object3D, Vector3 } from "three";
import { type Area, district as pads } from "../../../shared/map.ts";
import type { Part } from "../ink/parts.ts";
import type { Tone } from "../ink/tone.ts";

/**
 * How strictly the board sorts what matters from what does not. `TODAY` is the
 * look without any of it, in which everything is equally loud.
 */
export const clarities = ["TODAY", "CLEAR", "VERY_CLEAR"] as const;

export type Clarity = (typeof clarities)[number];

/**
 * What everybody gets who does not ask for anything else. The owner decides
 * whether that changes, see "The Look Is Binding" in CLAUDE.md.
 */
export const usualClarity: Clarity = "TODAY";

/**
 * Lets somebody try the others on their own page, with `?clarity=CLEAR`.
 * @param search The part of the address after the question mark
 */
export function readClarity(search: string): Clarity {
  const wanted = new URLSearchParams(search).get("clarity");
  return clarities.find((clarity) => clarity === wanted) ?? usualClarity;
}

/**
 * What something is for whoever plays, from loud to quiet. Everything without a
 * rank is scenery.
 */
export type Rank =
  /** The pads, and whatever says what happens there */
  | "PAD"
  /** The clean ground below the pads */
  | "STRIP"
  /** Planks and bridges that somebody walks on */
  | "WAY"
  /** One thing per area that tells everybody where they are */
  | "LANDMARK"
  | "SCENERY"
  /** The town and the streets behind the district */
  | "TOWN";

type Zone = Area | "TOWN";

/** One color per area, so that everybody knows at a glance where that is. */
const zoneColors: Record<Zone, string> = {
  COLD_STORE: "#4f7488",
  MARKET: "#6e4037",
  PORT: "#225860",
  GREENHOUSE: "#495e2d",
  FOOD_ALLEY: "#543c6c",
  SCRAPYARD: "#6a5126",
  CANAL: "#234558",
  TOWN: "#3c2d4a",
};

export interface Emphasis {
  /** How far scenery steps back, right beside the way and away from it */
  readonly scenery: { readonly beside: number; readonly far: number };
  readonly town: number;
  readonly landmark: number;
  readonly way: number;
  readonly neighbors: number;
  /** Compared to how large they are today */
  readonly neighborSize: number;
  readonly sky: number;
  /** Outlines of whatever is quiet, compared to all others */
  readonly quietLines: { readonly width: number; readonly strength: number };
  /** What is left of the hatching right beside the way, and far away */
  readonly strokes: { readonly beside: number; readonly far: number };
  /**
   * Of the strip that connects the pads, with a darker edge. Shadows on it are
   * paler with more `evenness`, or they would cut it into pieces.
   */
  readonly strip: {
    readonly color: string;
    readonly edge: string;
    readonly evenness: number;
  };
  /** Whoever has the turn gets a light rim of this width. */
  readonly rimWidth: number;
}

export const emphases: Record<Exclude<Clarity, "TODAY">, Emphasis> = {
  CLEAR: {
    scenery: { beside: 0.5, far: 0.66 },
    town: 0.7,
    landmark: 0.3,
    way: 0.3,
    neighbors: 0.5,
    neighborSize: 0.88,
    sky: 0.45,
    quietLines: { width: 0.7, strength: 0.65 },
    strokes: { beside: 0.4, far: 0.25 },
    strip: { color: "#a89d85", edge: "#4a4642", evenness: 0.5 },
    rimWidth: 5.5,
  },
  VERY_CLEAR: {
    scenery: { beside: 0.8, far: 0.92 },
    town: 0.95,
    landmark: 0.5,
    way: 0.3,
    neighbors: 0.82,
    neighborSize: 0.8,
    sky: 0.75,
    quietLines: { width: 0.55, strength: 0.42 },
    strokes: { beside: 0.15, far: 0 },
    strip: { color: "#bdb298", edge: "#3d3a3a", evenness: 0.7 },
    rimWidth: 7,
  },
};

const ranks = new WeakMap<Object3D, Rank>();

/** Says what something is. Whatever is built into it is the same. */
export function rankAs<Kind extends Object3D>(object: Kind, rank: Rank): Kind {
  ranks.set(object, rank);
  return object;
}

function rankOf(part: Object3D): Rank {
  for (let own: Object3D | null = part; own; own = own.parent) {
    const rank = ranks.get(own);
    if (rank) return rank;
  }
  return "SCENERY";
}

/** The canal and the edges of the areas are where `ground.ts` has them. */
export function zoneAt(x: number, z: number): Zone {
  if (z > 7.2 && z < 12.4) return "CANAL";
  if (z < -8 || z > 23.1 || x < -28.2 || x > 30.3) return "TOWN";
  if (z < 10) return x < -11.75 ? "COLD_STORE" : x < 11 ? "MARKET" : "PORT";
  return x < -10.45 ? "GREENHOUSE" : x < 10.65 ? "FOOD_ALLEY" : "SCRAPYARD";
}

const ways = pads.flatMap((from) =>
  from.next.flatMap(({ to }) => {
    const target = pads[to];
    return target ? [[from, target] as const] : [];
  }),
);

/** In meters on the map, to the middle of the nearest way between two pads */
export function distanceToWay(x: number, z: number): number {
  let nearest = Infinity;
  for (const [from, to] of ways) {
    const [alongX, alongZ] = [to.x - from.x, to.z - from.z];
    const length = alongX ** 2 + alongZ ** 2;
    const share = ((x - from.x) * alongX + (z - from.z) * alongZ) / length;
    const place = Math.min(1, Math.max(0, share));
    const distance = Math.hypot(
      x - from.x - alongX * place,
      z - from.z - alongZ * place,
    );
    nearest = Math.min(nearest, distance);
  }
  return nearest;
}

/** Closer than this, something is beside the way, in meters. */
const besideReach = 1.6;
const farReach = 5;

/** Decides how far each part of the district steps back. */
export function createToneFinder(
  emphasis: Emphasis,
): (part: Part) => Tone | undefined {
  const place = new Vector3();
  return (part) => {
    const rank = rankOf(part);
    if (rank === "PAD") return undefined;
    if (rank === "STRIP") {
      const { evenness } = emphasis.strip;
      const { color } = part.paint;
      return { color, strength: evenness, strokes: 0, isQuiet: true };
    }
    // Some are built where they belong, and their origin is somewhere else.
    part.geometry.boundingBox ?? part.geometry.computeBoundingBox();
    part.geometry.boundingBox?.getCenter(place);
    part.localToWorld(place);
    const { x, z } = place;
    const zone = rank === "TOWN" ? "TOWN" : zoneAt(x, z);
    const isTown = zone === "TOWN";
    const { scenery, strokes } = emphasis;
    const distance = (distanceToWay(x, z) - besideReach) / farReach;
    const farness = Math.min(1, Math.max(0, distance));
    const mix = ({ beside, far }: { beside: number; far: number }) =>
      beside + (far - beside) * farness;
    const strengths = {
      LANDMARK: emphasis.landmark,
      WAY: emphasis.way,
      SCENERY: isTown ? emphasis.town : mix(scenery),
      TOWN: emphasis.town,
    };
    return {
      color: zoneColors[zone],
      strength: strengths[rank],
      strokes: rank === "LANDMARK" ? 0.6 : isTown ? strokes.far : mix(strokes),
      isQuiet: rank !== "LANDMARK",
    };
  };
}

/** The same for the neighbors, who all are somewhere in one area. */
export function findNeighborTone(
  { neighbors, strokes }: Emphasis,
  x: number,
  z: number,
): Tone {
  return {
    color: zoneColors[zoneAt(x, z)],
    strength: neighbors,
    strokes: strokes.beside,
    isQuiet: true,
  };
}

export function findSkyTone({ sky }: Emphasis): Tone {
  return { color: "#8a4a4a", strength: sky, strokes: 0, isQuiet: true };
}
