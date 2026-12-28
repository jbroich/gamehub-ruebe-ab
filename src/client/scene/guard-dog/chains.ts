import { type Bone, MathUtils, Vector3 } from "three";
import {
  distanceBetween,
  guardDog,
  type Yard,
} from "../../../shared/minigames/guard-dog.ts";
import type { Spot } from "../../../shared/minigames/leash.ts";
import { bodyRadius, type Pawn } from "../../../shared/movement.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createPanel, createRing } from "../shapes/geometries.ts";
import { collarY, trunkRadius } from "./measures.ts";

const { lerp, clamp, smoothstep } = MathUtils;

const linkLength = 0.21;
/** What nobody needs at the moment lies in a heap next to the kennel. */
const heap = { radius: 0.3, linksPerRound: 9, height: 0.05 };
/** So much of the slack lies on the ground in bends instead. */
const looseLength = 0.75;
/** How high a chain hangs that is off the ground. */
const tautY = 0.26;
const groundY = 0.05;

const dashCount = 44;
const dashLength = 0.34;
const dashColors = [palette.acid, palette.neonOrange];

interface ShownChain {
  readonly links: readonly Bone[];
  readonly dashes: readonly Bone[];
}

/**
 * The chains, and a dashed line around whatever a dog can still get to. It gets
 * smaller as soon as the chain catches on something, so everybody sees at once
 * who has just made a mistake.
 */
export class Chains {
  readonly #yard: Yard;
  readonly #chains: readonly ShownChain[];
  readonly #path: Vector3[] = [];
  readonly #place = new Vector3();
  readonly #next = new Vector3();

  constructor(pieces: Pieces, yard: Yard) {
    this.#yard = yard;
    const linkCount = Math.ceil(yard.plan.chainLength / linkLength);
    this.#chains = Array.from({ length: yard.dogCount }, (_, dog) => ({
      links: Array.from({ length: linkCount }, () => pieces.add(buildLink)),
      dashes: Array.from({ length: dashCount }, () =>
        pieces.add((dash) => buildDash(dash, dashColors[dog] ?? palette.acid)),
      ),
    }));
  }

  /** @param isRunning Nobody needs to know the range before the start. */
  show(pawns: readonly Pawn[], isRunning: boolean): void {
    this.#chains.forEach((chain, dog) => {
      const pawn = pawns[dog];
      if (!pawn) return;
      this.#showLinks(chain.links, dog, pawn);
      this.#showRange(chain.dashes, dog, pawn, isRunning);
    });
  }

  #showLinks(links: readonly Bone[], dog: number, pawn: Pawn): void {
    const yard = this.#yard;
    const slack = yard.slackOf(dog, pawn);
    const heaped = Math.max(0, slack - looseLength);
    const loose = slack - heaped;
    const tension = 1 - smoothstep(slack, 0.1, guardDog.tautSlack);
    this.#tracePath(yard.chainOf(dog, pawn), pawn);
    const length = this.#measurePath();
    const anchor = yard.anchorOf(dog);
    const total = links.length * linkLength;
    /** Of the part that does not lie in the heap. */
    const stretch = length / Math.max(linkLength, total - heaped);
    links.forEach((link, index) => {
      const at = index * linkLength;
      if (at < heaped) {
        // Later links lie on top of earlier ones.
        const angle = (index / heap.linksPerRound) * 2 * Math.PI;
        const radius = heap.radius * (1 - 0.25 * ((index % 4) / 4));
        const round = Math.floor(index / heap.linksPerRound);
        link.position.set(
          anchor.x + Math.cos(angle) * radius,
          groundY + round * heap.height,
          anchor.z + Math.sin(angle) * radius,
        );
        link.rotation.set(0, -angle, (index % 2) * 0.5);
        link.scale.setScalar(1);
        return;
      }
      const along = (at - heaped) * stretch;
      this.#pointAt(along, this.#place);
      this.#pointAt(along + 0.05, this.#next);
      const wayX = this.#next.x - this.#place.x;
      const wayZ = this.#next.z - this.#place.z;
      const heading = Math.atan2(wayX, wayZ);
      const left = length - along;
      const share = along / Math.max(0.1, length);
      const wave =
        Math.sin(share * Math.PI * 4) *
        Math.min(0.34, 0.36 * Math.sqrt(loose)) *
        smoothstep(left, 0, 0.8) *
        (1 - tension);
      const low = lerp(groundY, tautY, tension * smoothstep(along, 0, 0.6));
      const high = collarY + pawn.y;
      // From the collar, it falls down to where the rest of it is.
      const fall = Math.exp(-left / lerp(0.24, 0.62, tension));
      const y = lerp(low, high, fall);
      link.position.set(
        this.#place.x + Math.cos(heading) * wave,
        y,
        this.#place.z - Math.sin(heading) * wave,
      );
      const slope = ((high - low) * fall) / lerp(0.24, 0.62, tension);
      link.rotation.order = "YXZ";
      link.rotation.set(
        -Math.atan(slope),
        heading + wave * 0.9,
        (index % 2) * (Math.PI / 2) + 0.35,
      );
      link.scale.setScalar(1);
    });
  }

  /** Around the trunks, not through them. */
  #tracePath(corners: readonly Spot[], pawn: Pawn): void {
    const path = this.#path;
    path.length = 0;
    const { leash = [] } = pawn;
    corners.forEach(({ x, z }, index) => {
      const bend = leash[index - 1];
      if (!bend || bend.side === 0) {
        path.push(new Vector3(x, 0, z));
        return;
      }
      const before = corners[index - 1] as Spot;
      const after = corners[index + 1] as Spot;
      const start = Math.atan2(before.x - x, before.z - z);
      const end = Math.atan2(after.x - x, after.z - z);
      const reach = trunkRadius + 0.05;
      // It touches the trunk a quarter of a turn away from where it comes from.
      const from = start - (bend.side * Math.PI) / 2;
      const to = end + (bend.side * Math.PI) / 2;
      const turn = to - from;
      // Always the way around on which it got there.
      const sign = -bend.side;
      const once = ((sign * turn) % (2 * Math.PI)) + 2 * Math.PI;
      const rounds = Math.floor(bend.halfTurns / 2) * 2 * Math.PI;
      const angle = (once % (2 * Math.PI)) + rounds;
      const steps = Math.max(1, Math.ceil(angle / 0.7));
      // Whatever has not caught on yet would go around once more otherwise.
      const isGrazing = angle > 1.9 * Math.PI && bend.halfTurns === 0;
      for (let step = 0; step <= (isGrazing ? 0 : steps); step++) {
        const at = from + (sign * angle * step) / steps;
        path.push(
          new Vector3(x + Math.sin(at) * reach, 0, z + Math.cos(at) * reach),
        );
      }
    });
  }

  #measurePath(): number {
    return this.#path
      .slice(1)
      .reduce(
        (sum, point, index) =>
          sum + point.distanceTo(this.#path[index] as Vector3),
        0,
      );
  }

  #pointAt(along: number, target: Vector3): void {
    let left = along;
    for (let index = 1; index < this.#path.length; index++) {
      const from = this.#path[index - 1] as Vector3;
      const to = this.#path[index] as Vector3;
      const length = from.distanceTo(to);
      const isLast = index === this.#path.length - 1;
      if (left <= length || isLast) {
        target.lerpVectors(from, to, length > 0 ? left / length : 0);
        return;
      }
      left -= length;
    }
  }

  #showRange(
    dashes: readonly Bone[],
    dog: number,
    pawn: Pawn,
    isRunning: boolean,
  ): void {
    const { halfWidth, halfDepth } = this.#yard.plan;
    const { x, z, radius } = this.#yard.rangeOf(dog, pawn);
    // To where its body reaches, not only its middle
    const reach = radius + bodyRadius;
    const needed = Math.floor((2 * Math.PI * reach) / (1.9 * dashLength));
    const count = Math.min(dashCount, needed);
    dashes.forEach((dash, index) => {
      const angle = (index / count) * 2 * Math.PI;
      const [atX, atZ] = [
        x + Math.sin(angle) * reach,
        z + Math.cos(angle) * reach,
      ];
      const isInside =
        index < count &&
        Math.abs(atX) < halfWidth + 0.5 &&
        atZ > -halfDepth - 0.1 &&
        atZ < halfDepth + 0.5;
      if (!isRunning || !isInside) return hidePiece(dash);
      dash.position.set(atX, 0.014, atZ);
      dash.rotation.y = angle;
      dash.scale.setScalar(1);
    });
  }
}

/** How close a dog is to where its chain ends, from 0 to 1. */
export function tensionOf(yard: Yard, dog: number, pawn: Pawn): number {
  const { x, z, radius } = yard.rangeOf(dog, pawn);
  return clamp(distanceBetween({ x, z }, pawn) / radius, 0, 1);
}

/** Upright and along z, so that the next one can be turned by a quarter. */
function buildLink(link: Thing): void {
  const ring = createRing(0.085, 0.034, 6, 12);
  const part = addPart(link, ring, cel("#c4d2d6"));
  part.rotation.y = Math.PI / 2;
  part.scale.set(1.55, 0.95, 1);
}

function buildDash(dash: Thing, color: string): void {
  for (const [width, depth, paint, height] of [
    [dashLength + 0.07, 0.17, palette.ink, 0],
    [dashLength, 0.1, color, 0.004],
  ] as const) {
    const decal = flat(paint, { isPulledForward: true });
    const panel = createPanel(width, depth);
    layDown(addDecal(dash, panel, decal, [0, height, 0]));
  }
}
