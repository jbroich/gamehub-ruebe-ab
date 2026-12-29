import { type Object3D, Vector3 } from "three";
import { type Area, district as pads } from "../../../shared/map.ts";
import type { Part } from "../ink/parts.ts";
import type { Tone } from "../ink/tone.ts";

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

/**
 * On the board, whoever has the turn comes first, then the way with its pads,
 * then everybody else. All of these numbers let the rest step back behind them,
 * see "The Look Is Binding" in CLAUDE.md. Strengths are the ones of a `Tone`.
 */
export const emphasis = {
  /** Right beside the way, and far away from it */
  scenery: { beside: 0.5, far: 0.66 },
  town: 0.7,
  landmark: 0.3,
  /** Planks and bridges */
  way: 0.3,
  neighbors: 0.5,
  sky: 0.45,
  /** Outlines of whatever is quiet, compared to all others */
  quietLines: { width: 0.7, strength: 0.65 },
  /** What is left of the hatching, right beside the way and far from it */
  strokes: { beside: 0.4, far: 0.25 },
  /**
   * The strip that connects the pads, with a darker edge. Shadows on it are pale
   * because of its strength, or the stalls would cut it into pieces.
   */
  strip: { color: "#bdb298", edge: "#3d3a3a", strength: 0.88 },
} as const;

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

/** Only steps back where the camera is far away from it, see `tone.ts`. */
const untouched: Tone = {
  color: zoneColors.TOWN,
  strength: 0,
  strokes: 1,
  isQuiet: false,
};
export const toneOfProps = (): Tone => untouched;

/** Decides how far each part of the district steps back. */
export function createToneFinder(): (part: Part) => Tone | undefined {
  const place = new Vector3();
  return (part) => {
    const rank = rankOf(part);
    if (rank === "STRIP") {
      const { strength } = emphasis.strip;
      const { color } = part.paint;
      return { color, strength, strokes: 0, isQuiet: true };
    }
    // Some are built where they belong, and their origin is somewhere else.
    part.geometry.boundingBox ?? part.geometry.computeBoundingBox();
    part.geometry.boundingBox?.getCenter(place);
    part.localToWorld(place);
    const { x, z } = place;
    const zone = rank === "TOWN" ? "TOWN" : zoneAt(x, z);
    if (rank === "PAD") return { ...untouched, color: zoneColors[zone] };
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
export function findNeighborTone(x: number, z: number): Tone {
  return {
    color: zoneColors[zoneAt(x, z)],
    strength: emphasis.neighbors,
    strokes: emphasis.strokes.beside,
    isQuiet: true,
  };
}

export const skyTone: Tone = {
  color: "#8a4a4a",
  strength: emphasis.sky,
  strokes: 0,
  isQuiet: true,
};
