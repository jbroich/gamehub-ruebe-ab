import type { Bone } from "three";
import {
  crosscut,
  findTop,
  type Mallet,
  type Saw,
} from "../../../shared/minigames/crosscut.ts";
import { stepsPerSecond } from "../../../shared/movement.ts";
import type { FigureName } from "../figures/cast.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, type Thing } from "../ink/parts.ts";
import { Debris, puff } from "../minigame/debris.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { ropePlaces } from "../minigame/rope-places.ts";
import {
  createBox,
  createCylinder,
  createRing,
  createSlab,
} from "../shapes/geometries.ts";
import { stationOf } from "./measures.ts";

/** How far both fists go down in `HAUL`, in meters. */
const strokes: Readonly<Record<FigureName, number>> = {
  KNARZ: 0.36,
  ZUNDER: 0.74,
  BARON: 0.66,
  SPLITTER: 0.66,
  LOCKE: 0.38,
  KOLBEN: 0.5,
};
/** The times of that movement: down, rest and up again. */
const down = 0.09;
const upFrom = 0.2;
const upUntil = 0.42;
/** From the middle of a wedge to its upper side. */
const wedgeTop = 0.375;

/** Where in the movement of somebody a blow is, in seconds since it began. */
export function findBlowSeconds(
  { busySteps, isStuck }: Mallet,
  fraction: number,
): number {
  if (busySteps === 0) return Infinity;
  const { hitSteps, missSteps } = crosscut.mallet;
  const whole = isStuck ? missSteps : hitSteps;
  const since = (whole - busySteps + fraction) / stepsPerSecond;
  if (!isStuck) return since;
  // It stays down there until it finally comes loose.
  const left = busySteps / stepsPerSecond;
  const back = upUntil - upFrom;
  return left > back ? Math.min(since, upFrom) : upUntil - left;
}

/** How far down a rammer is at that time, from 0 to 1. */
function findDown(seconds: number): number {
  if (seconds < down) return (seconds / down) ** 2;
  if (seconds < upFrom) return 1;
  if (seconds > upUntil) return 0;
  const share = (upUntil - seconds) / (upUntil - upFrom);
  return share * share * (3 - 2 * share);
}

/** A wedge in a cut, and what whoever stands above it hits it with. */
export class Rammer {
  readonly #name: FigureName;
  readonly #team: number;
  readonly #tool: Bone;
  readonly #wedges: Readonly<Record<"LIT" | "DARK", Bone>>;
  readonly #ring: Bone;
  readonly #splinters: Debris;
  #hits = 0;

  constructor(pieces: Pieces, team: number, name: FigureName) {
    this.#name = name;
    this.#team = team;
    this.#tool = pieces.add(buildTool);
    this.#wedges = {
      LIT: pieces.add((wedge) => buildWedge(wedge, palette.acid)),
      DARK: pieces.add((wedge) => buildWedge(wedge, "#6d6a78")),
    };
    this.#ring = pieces.add((ring) => {
      const line = createRing(0.34, 0.045, 6, 36);
      const part = addPart(ring, line, flat(palette.acid));
      part.rotation.x = Math.PI / 2;
      part.castShadow = false;
    });
    this.#splinters = new Debris(pieces, {
      shapes: [puff(0.05, "#f7e6b8"), puff(0.07, palette.acid)],
      count: 14,
      life: 0.5,
      gravity: 9,
    });
  }

  /** @param pinch Smoothed, or the wedge would jump. */
  show(
    mallet: Mallet,
    saw: Saw,
    pinch: number,
    {
      fraction,
      seconds,
      isCalm,
      isWorking,
    }: {
      fraction: number;
      seconds: number;
      isCalm: boolean;
      isWorking: boolean;
    },
  ): void {
    const place = ropePlaces[this.#name];
    const x = stationOf(this.#team) + place.x;
    const z = crosscut.topZ + place.z;
    const y = findTop(saw.depth) - 0.24 + 0.14 * pinch;
    const isApart = saw.depth >= 1;
    const isLit = mallet.litSteps > 0 && isWorking;
    const { LIT, DARK } = this.#wedges;
    for (const wedge of [LIT, DARK]) {
      wedge.position.set(x, y, 0);
      const isShown = !isApart && (wedge === LIT) === isLit;
      wedge.scale.setScalar(isShown ? 1 : 0);
    }
    const top = y + wedgeTop;
    if (isLit && !isApart) {
      // Gets as small as the wedge, and then it is too late.
      const share = mallet.litSteps / crosscut.mallet.litSteps;
      this.#ring.position.set(x, top + 0.02, 0);
      this.#ring.scale.setScalar(0.7 + 0.9 * share);
    } else hidePiece(this.#ring);

    if (isWorking && !isApart) {
      const blow = findBlowSeconds(mallet, fraction);
      const height = strokes[this.#name] * (1 - findDown(blow));
      const isShaking = mallet.isStuck && mallet.busySteps > 6 && !isCalm;
      const shake = isShaking ? 0.02 * Math.sin(mallet.busySteps * 2.1) : 0;
      this.#tool.position.set(x + shake, top + height, z);
      this.#tool.scale.setScalar(1);
    } else hidePiece(this.#tool);
    if (mallet.hits > this.#hits && isWorking) {
      this.#splinters.burst([x, top, 0.1], 10, [0, 2.6, 0.8], 1.6);
    }
    this.#hits = mallet.hits;
    this.#splinters.advance(seconds);
  }
}

/** Its lower side is the origin. */
function buildTool(tool: Thing): void {
  const block = createBox(0.3, 0.2, 0.3, 0.03);
  addPart(tool, block, cel(palette.iron), [0, 0.1, 0]);
  const band = createBox(0.32, 0.05, 0.32, 0.015);
  addPart(tool, band, cel("#e8321e"), [0, 0.16, 0]);
  const pole = createCylinder(0.04, 0.045, 1.35, 10);
  addPart(tool, pole, cel("#b98a52"), [0, 0.85, 0]);
}

function buildWedge(wedge: Thing, color: string): void {
  const shape = createSlab(
    [
      [-0.13, 0.34],
      [0.13, 0.34],
      [0, -0.28],
    ],
    0.42,
  );
  // Lies in the cut, so that its edge points along the blade.
  addPart(wedge, shape, cel("#b98a52"), [-0.21, 0, 0]).rotation.y = Math.PI / 2;
  const iron = createBox(0.46, 0.08, 0.32, 0.02);
  addPart(wedge, iron, flat(color), [0, 0.335, 0]);
}
