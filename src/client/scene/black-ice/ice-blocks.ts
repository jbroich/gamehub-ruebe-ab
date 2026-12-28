import type { Bone } from "three";
import {
  blackIce as rules,
  type IceBlock,
  type IceRink,
} from "../../../shared/minigames/black-ice.ts";
import { type Pawn, stepsPerSecond } from "../../../shared/movement.ts";
import { characterNames, colorOf } from "../../characters.ts";
import type { FigureName } from "../figures/cast.ts";
import { cel, flat } from "../ink/paint.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import type { Shower } from "../minigame/shower.ts";
import { createCylinder, createPanel } from "../shapes/geometries.ts";
import { addEmblem } from "./emblems.ts";
import type { Impact } from "./impacts.ts";

export const blockHeight = 0.44;
/** So long, a new block needs to fall into its place. */
const arrivalSteps = 0.3 * stepsPerSecond;
/** A change of speed that makes chips fly, in meters per second. */
const hardHit = 0.9;
/** Whatever was hit jumps for so long, */
const hopSeconds = 0.24;
/** and so high for every meter per second, but never higher than this. */
const hopHeight = 0.045;
const highestHop = 0.3;

/** Every block on the ice, and the ones that nobody has pushed yet. */
export class IceBlocks {
  /** By the figure, and by the turn in the game. */
  readonly #blocks: readonly (readonly Bone[])[];
  readonly #chips: Shower;
  readonly #splashes: Shower;
  /** How everything moved in the last frame. */
  #before = new Map<number, IceBlock>();
  /** Whatever was hit, by the block: since when, and how high it jumps. */
  readonly #hops = new Map<number, { age: number; height: number }>();

  constructor(
    pieces: Pieces,
    cast: readonly FigureName[],
    { chips, splashes }: { chips: Shower; splashes: Shower },
  ) {
    this.#chips = chips;
    this.#splashes = splashes;
    this.#blocks = cast.map((name) => {
      const color = colorOf(characterNames.indexOf(name));
      return Array.from({ length: rules.turnsPerGame }, () =>
        pieces.add((block) => buildBlock(block, name, color)),
      );
    });
  }

  #find(owner: number, turn: number): Bone | undefined {
    return this.#blocks[owner]?.[turn % rules.turnsPerGame];
  }

  hideAll(): void {
    for (const joint of this.#blocks.flat()) hidePiece(joint);
  }

  /** The block that somebody has not pushed yet. */
  showWaiting(rink: IceRink, pawn: Pawn, position: number, step: number): void {
    const turn = rink.findTurn(step);
    const joint = this.#find(position, turn);
    if (!joint) return;
    const { x, z } = rink.preparePush(pawn, position, Math.floor(step));
    const age = step - (rink.turns[turn]?.begins ?? 0);
    const share = turn === 0 ? 1 : Math.min(1, age / arrivalSteps);
    joint.position.set(x, 1.8 * (1 - share * share), z);
    joint.rotation.set(0, 0, 0);
    joint.scale.setScalar(1);
  }

  /**
   * @param tilt How far the plate leans over.
   * @returns what was hit since the last frame.
   */
  show(
    rink: IceRink,
    blocks: readonly IceBlock[],
    tilt: number,
    seconds: number,
  ): readonly Impact[] {
    const impacts: Impact[] = [];
    for (const block of blocks) {
      const turn = Math.floor(block.id / rink.figureCount);
      const joint = this.#find(block.owner, turn);
      if (!joint) continue;
      const hop = this.#hop(block.id, seconds);
      joint.position.set(block.x, block.y + hop, block.z);
      const sinking = tilt > 0 ? 0 : Math.max(0, -block.y);
      // Whatever tips over the edge does not come back.
      joint.rotation.set(tilt + Math.min(1, sinking * 0.9), 0, hop * 0.9);
      joint.scale.setScalar(1);
      const before = this.#before.get(block.id);
      if (!before) {
        this.#takeOff(block, tilt);
        continue;
      }
      if (before.y >= waterline && block.y < waterline) {
        const place = { x: block.x, y: 0, z: block.z };
        this.#splashes.burst(place, { count: 13, spread: 1.6, rise: 5 });
      }
      const impact = tilt === 0 && this.#chip(before, block);
      if (impact) impacts.push(impact);
    }
    this.#before = new Map(blocks.map((block) => [block.id, block]));
    return impacts;
  }

  /** How high somebody's block is above the ice because of a hit. */
  #hop(id: number, seconds: number): number {
    const hop = this.#hops.get(id);
    if (!hop) return 0;
    hop.age += seconds;
    const share = hop.age / hopSeconds;
    if (share < 1) return hop.height * 4 * share * (1 - share);
    this.#hops.delete(id);
    return 0;
  }

  /** Whoever pushes hard leaves a cloud of ice behind. */
  #takeOff({ x, z, velocityX, velocityZ }: IceBlock, tilt: number): void {
    const speed = Math.hypot(velocityX, velocityZ);
    if (tilt > 0 || speed < hardHit) return;
    const drift = { x: -velocityX * 0.35, z: -velocityZ * 0.35 };
    const count = Math.min(12, Math.round(speed * 1.6));
    const place = { x, y: 0.12, z };
    this.#chips.burst(place, { count, spread: 1.1, rise: 2.4, drift });
  }

  /** Chips fly where something was hit. */
  #chip(before: IceBlock, block: IceBlock): Impact | undefined {
    const change = Math.hypot(
      block.velocityX - before.velocityX,
      block.velocityZ - before.velocityZ,
    );
    if (change < hardHit || block.y < 0) return undefined;
    const place = { x: block.x, y: 0.25, z: block.z };
    const count = Math.min(16, Math.round(change * 3));
    this.#chips.burst(place, {
      count,
      spread: 2 + change * 0.3,
      rise: 2 + change * 0.5,
    });
    const height = Math.min(highestHop, change * hopHeight);
    this.#hops.set(block.id, { age: 0, height });
    return { x: block.x, y: 0, z: block.z, strength: change };
  }
}

const waterline = -0.3;

function buildBlock(block: Thing, name: FigureName, color: string): void {
  const { radius } = rules.block;
  // Sawed out of the ice, with eight sides. Almost as round as in the rules.
  const body = createCylinder(radius * 0.99, radius * 1.03, blockHeight, 8);
  const part = addPart(block, body, cel("#a5dcea"), [0, blockHeight / 2, 0]);
  part.rotation.y = Math.PI / 8;
  const band = createCylinder(radius * 1.045, radius * 1.05, 0.12, 8);
  const strap = addPart(block, band, cel(color), [0, 0.15, 0]);
  strap.rotation.y = Math.PI / 8;
  for (let side = 0; side < 4; side++) {
    const angle = (side * Math.PI) / 2;
    const glint = addDecal(block, createPanel(0.05, 0.16), flat("#ffffff"), [
      Math.sin(angle) * radius * 0.95 + Math.cos(angle) * -0.1,
      0.32,
      Math.cos(angle) * radius * 0.95 + Math.sin(angle) * 0.1,
    ]);
    glint.rotation.y = angle;
  }
  const emblem = { height: blockHeight, radius: radius * 0.7 };
  addEmblem(block, name, color, emblem);
}
