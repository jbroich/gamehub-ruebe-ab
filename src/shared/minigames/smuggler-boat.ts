// Schmugglerboot: two rowing boats in a canal at night. There is one beat for
// everybody, and a ring that closes around the boat shows it. Whoever pulls when
// it touches the hull pulls well, and if the whole crew does, the boat flies.

import {
  createPawn,
  stepsPerSecond,
  type MovePawns,
  type Pawn,
} from "../movement.ts";
import { drawInteger, type Random } from "../random.ts";
import { packKeys, placeOn, roundVehicle, unpackKeys } from "../vehicle.ts";
import type { MinigameRules, MinigameStart } from "./rules.ts";

/** Every number of the rules. Meters and seconds, times in steps. */
export const smugglerBoat = {
  /** From the start to the hiding place. Both row to the east. */
  length: 102,
  halfDepth: 5.1,
  /** How far each boat stays away from the middle of the canal. */
  lane: 2.6,
  beat: {
    /** The first one, so that everybody sees the ring coming. */
    first: 54,
    /** From one to the next in the beginning, and at the end. */
    slowest: 40,
    fastest: 26,
    /** So many of them it takes to get there. */
    quickensFor: 28,
  },
  /** So many steps before and after the beat a stroke still is that good. */
  timing: {
    GOOD: { before: 4, after: 5 },
    FAIR: { before: 9, after: 10 },
  },
  /** What a stroke adds to the speed, as a share of `stroke`. */
  worth: { GOOD: 1, FAIR: 0.6, POOR: 0.3 },
  /** If the whole crew pulls like this. Everybody has their part of it. */
  stroke: 1.7,
  /** On top of that, once all of them have pulled well at the same beat. */
  together: 0.95,
  /** The share of speed that the water takes away, per second. */
  drag: 0.8,
  /** The canal flows. Nobody ever stands still. */
  drift: 1.05,
  /**
   * A gate closes the canal before the last sprint. Every stroke of a boat that
   * leans against it pushes it open, for both.
   */
  gate: { x: 64, halfWidth: 0.25, perStep: 0.012, perStroke: 0.2 },
  /** After the first boat arrived, everybody has seen who won. */
  runOut: stepsPerSecond,
  longest: 60 * stepsPerSecond,
} as const;

/** From the middle of a boat to its bow. */
export const bowLength = 1.75;
/** Where everybody sits, compared to the middle of the boat. */
export const benchPlaces = [0.55, -0.3, -1.15] as const;

export interface SmugglerBoatDetails {
  /** Who sits in both boats, by position and from the bow to the stern. */
  readonly crews: readonly (readonly number[])[];
}

export type StrokeQuality = "GOOD" | "FAIR" | "POOR";
const qualities: readonly StrokeQuality[] = ["GOOD", "FAIR", "POOR"];

/** The last time somebody pulled. */
export interface Stroke {
  /** Which beat it was meant for. */
  readonly beat: number;
  readonly quality: StrokeQuality;
  readonly step: number;
}

/** What everybody can see of a boat. */
export interface BoatState {
  /** From the bow to the stern. Nothing for whoever has not pulled yet. */
  readonly strokes: readonly (Stroke | undefined)[];
  /** The last beat at which all of them pulled well, or -1. */
  readonly togetherAt: number;
}

/** When everybody should pull, faster and faster. */
export const beats: readonly number[] = createBeats();

function createBeats(): number[] {
  const { first, slowest, fastest, quickensFor } = smugglerBoat.beat;
  const steps: number[] = [first];
  for (let step = first; step < smugglerBoat.longest + slowest;) {
    const share = Math.min(1, (steps.length - 1) / quickensFor);
    step += Math.round(slowest + (fastest - slowest) * share);
    steps.push(step);
  }
  return steps;
}

/** Which beat is the closest one. */
export function findBeat(step: number): number {
  const next = beats.findIndex((beat) => beat >= step);
  if (next < 0) return beats.length - 1;
  const [before = -Infinity, after = Infinity] = [beats[next - 1], beats[next]];
  return after - step <= step - before ? next : next - 1;
}

/** How good it is to pull in this step. */
export function rateStroke(step: number): StrokeQuality {
  const late = step - (beats[findBeat(step)] ?? 0);
  const { GOOD, FAIR } = smugglerBoat.timing;
  if (late >= -GOOD.before && late <= GOOD.after) return "GOOD";
  return late >= -FAIR.before && late <= FAIR.after ? "FAIR" : "POOR";
}

/** Which boat somebody is in, and on which bench. */
export function findBench(
  { crews }: SmugglerBoatDetails,
  position: number,
): { team: number; bench: number } {
  const team = crews.findIndex((crew) => crew.includes(position));
  const bench = crews[team]?.indexOf(position) ?? -1;
  if (bench < 0) throw new RangeError(`Nobody has the position ${position}`);
  return { team, bench };
}

const noKeys = packKeys({ x: 0, z: 0, jump: false, shove: false });

function packStroke(stroke: Stroke | undefined): number[] {
  if (!stroke) return [0, 0, 0];
  const { beat, quality, step } = stroke;
  return [beat + 1, qualities.indexOf(quality), step];
}

function readStroke(pawn: Pawn | undefined): Stroke | undefined {
  const [, beat = 0, quality = 0, step = 0] = pawn?.ride?.marks ?? [];
  if (beat === 0) return undefined;
  return { beat: beat - 1, quality: qualities[quality] ?? "POOR", step };
}

/** The canal with both boats. Everything follows from the pawns. */
export class Canal {
  readonly details: SmugglerBoatDetails;

  constructor(details: SmugglerBoatDetails) {
    this.details = details;
  }

  /** The pawn that carries what belongs to the whole boat. */
  leadOf(pawns: readonly Pawn[], team: number): Pawn | undefined {
    return pawns[this.details.crews[team]?.[0] ?? -1];
  }

  readBoat(pawns: readonly Pawn[], team: number): BoatState {
    const crew = this.details.crews[team] ?? [];
    const [, , , , together = 0] = this.leadOf(pawns, team)?.ride?.marks ?? [];
    return {
      strokes: crew.map((position) => readStroke(pawns[position])),
      togetherAt: together - 1,
    };
  }

  /** How far the gate is open, from 0 to 1. */
  readGate(pawns: readonly Pawn[]): number {
    return this.leadOf(pawns, 0)?.ride?.gauges[0] ?? 0;
  }

  readonly move: MovePawns = (pawns, inputs, step) => {
    const { crews } = this.details;
    const { gate, stroke, together, drag, drift, worth } = smugglerBoat;
    const beat = findBeat(step);
    let opened = this.readGate(pawns);
    const second = 1 / stepsPerSecond;

    const boats = crews.map((crew, team) => {
      const lead = this.leadOf(pawns, team) as Pawn;
      const state = this.readBoat(pawns, team);
      const keys = crew.map(
        (position) =>
          inputs[position] ??
          unpackKeys(pawns[position]?.ride?.marks[0] ?? noKeys),
      );
      let push = 0;
      const strokes = crew.map((position, bench) => {
        const last = state.strokes[bench];
        const { jump: wasPulling } = unpackKeys(
          pawns[position]?.ride?.marks[0] ?? noKeys,
        );
        const isPulling = keys[bench]?.jump && !wasPulling;
        // Only the first stroke for each beat counts, so hammering is no use.
        if (!isPulling || last?.beat === beat) return last;
        const quality = rateStroke(step);
        push += worth[quality] / crew.length;
        return { beat, quality, step };
      });
      const areTogether =
        state.togetherAt !== beat &&
        strokes.every((one) => one?.beat === beat && one.quality === "GOOD");
      const velocity =
        lead.velocityX +
        push * stroke +
        (areTogether ? together : 0) -
        (lead.velocityX - drift) * drag * second;
      let [x, velocityX] = [lead.x + velocity * second, velocity];
      const highest = gate.x - gate.halfWidth - bowLength;
      if (opened < 1 && x >= highest) {
        // Whoever leans against it opens it, and pulling helps.
        opened +=
          gate.perStep + (push + (areTogether ? 1 : 0)) * gate.perStroke;
        [x, velocityX] = [highest, 0];
      }
      const togetherAt = areTogether ? beat : state.togetherAt;
      return { lead, x, velocityX, keys, strokes, togetherAt };
    });

    const moved = [...pawns];
    crews.forEach((crew, team) => {
      const boat = boats[team];
      if (!boat) return;
      const { x, velocityX, togetherAt } = boat;
      crew.forEach((position, bench) => {
        const isLead = bench === 0;
        const place = { ...boat.lead, x, velocityX };
        moved[position] = {
          ...place,
          ...(isLead ? {} : placeOn(place, benchOffset(bench))),
          ride: {
            gauges: isLead && team === 0 ? [Math.min(1, opened)] : [],
            marks: [
              packKeys(boat.keys[bench] ?? unpackKeys(noKeys)),
              ...packStroke(boat.strokes[bench]),
              ...(isLead ? [togetherAt + 1] : []),
            ],
          },
        };
      });
    });
    return moved.map(roundVehicle);
  };

  /** Whether the bow has reached the hiding place. */
  hasArrived(pawns: readonly Pawn[], team: number): boolean {
    const boat = this.leadOf(pawns, team);
    return boat !== undefined && boat.x + bowLength >= smugglerBoat.length;
  }
}

/** The pawn of the first one is in the middle of the boat, all others sit. */
function benchOffset(bench: number): number {
  return benchPlaces[bench] ?? 0;
}

function drawCrews(figureCount: number, random: Random): number[][] {
  const size = figureCount / 2;
  return [0, 1].map((team) => {
    const first = drawInteger(random, 0, size - 1);
    return Array.from(
      { length: size },
      (_, index) => ((index + first) % size) + team * size,
    );
  });
}

export function createBoats({ crews }: SmugglerBoatDetails): Pawn[] {
  const pawns: Pawn[] = [];
  crews.forEach((crew, team) => {
    const boat: Pawn = {
      ...createPawn(0, (team === 0 ? -1 : 1) * smugglerBoat.lane),
      facingX: 1,
      facingZ: 0,
    };
    crew.forEach((position, bench) => {
      const isLead = bench === 0;
      pawns[position] = {
        ...boat,
        ...(isLead ? {} : placeOn(boat, benchOffset(bench))),
        ride: {
          gauges: isLead && team === 0 ? [0] : [],
          marks: [noKeys, 0, 0, 0, ...(isLead ? [0] : [])],
        },
      };
    });
  });
  return pawns;
}

export function createSmugglerBoatRules({
  figureCount,
  random,
}: MinigameStart): MinigameRules & { canal: Canal } {
  const details: SmugglerBoatDetails = {
    crews: drawCrews(figureCount, random),
  };
  const canal = new Canal(details);
  const pawns = createBoats(details);
  let latest: readonly Pawn[] = pawns;
  let endsAt = Infinity;
  let isOver = false;

  return {
    canal,
    details,
    pawns,
    step: (before, inputs, step) => {
      const moved = canal.move(before, inputs, step);
      if (isOver) return moved;
      // From the moment on in which somebody arrives, nothing changes anymore.
      if (endsAt === Infinity) latest = moved;
      const isDecided = [0, 1].some((team) => canal.hasArrived(moved, team));
      if (isDecided && endsAt === Infinity) endsAt = step + smugglerBoat.runOut;
      isOver = step >= endsAt || step >= smugglerBoat.longest;
      return moved;
    },
    get isOver() {
      return isOver;
    },
    rank: () => {
      const [left = [], right = []] = details.crews.map((crew) =>
        crew.toSorted((one, other) => one - other),
      );
      const [first = 0, second = 0] = [0, 1].map(
        (team) => canal.leadOf(latest, team)?.x,
      );
      if (first === second) return [[...left, ...right]];
      return first > second ? [left, right] : [right, left];
    },
  };
}
