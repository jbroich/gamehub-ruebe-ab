import { type Bone, MathUtils, Vector3 } from "three";
import {
  counters,
  hasServedLast,
  isComplete,
  lastOrder,
  type LastOrderDetails,
  listMissing,
} from "../../../shared/minigames/last-order.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createBox, createPanel } from "../shapes/geometries.ts";
import type { Pantry } from "./pantry.ts";

const { clamp, lerp } = MathUtils;

/** Above the head and above the name. */
const slipY = 1;
const slotWidth = 0.6;
const slipSize = { width: 1.95, height: 0.68 } as const;
/** Compared to how it was built. */
const slipScale = 0.82;
/** So long, something flies from one plate to the next. */
const flightSteps = 9;

interface Slip {
  readonly open: Bone;
  readonly complete: Bone;
  /** From the head to the slip, so that everybody knows whose it is. */
  readonly stick: Bone;
  /** How far it still hangs over, because its owner has just turned around. */
  lean: number;
  /** How far it is raised, so that it does not cover another one. */
  lift: number;
}

/**
 * The slips above everybody's heads. Whatever somebody already has is on them in
 * full color, and the rest only as a shape. That is all there is to know, and
 * everybody can read it.
 */
export class Orders {
  readonly #slips: readonly Slip[];
  readonly #heights: readonly number[];
  readonly #from = new Vector3();
  readonly #to = new Vector3();

  /** @param heights Of everybody, from the ground to the top of the head. */
  constructor(pieces: Pieces, heights: readonly number[], own: number) {
    this.#heights = heights;
    this.#slips = heights.map((_, position) => ({
      open: pieces.add((slip) => {
        buildSlip(
          slip,
          position === own ? "#fff3c4" : palette.bone,
          own === position,
        );
      }),
      complete: pieces.add((slip) =>
        buildSlip(slip, palette.acid, own === position),
      ),
      stick: pieces.add(buildStick),
      lean: 0,
      lift: 0,
    }));
  }

  /** @param tilt How far the camera looks down, so that everybody can read. */
  show(
    details: LastOrderDetails,
    pawns: readonly Pawn[],
    pantry: Pantry,
    { step, tilt, seconds }: { step: number; tilt: number; seconds: number },
  ): void {
    this.#spread(details, pawns, tilt, seconds);
    this.#slips.forEach((slip, position) => {
      const pawn = pawns[position];
      if (!pawn) return;
      const hasDone = hasServedLast(details, position);
      const isReady = isComplete(details, position);
      const share = 1 - Math.exp(-9 * seconds);
      slip.lean = lerp(slip.lean, -pawn.velocityX * 0.035, share);
      if (hasDone) {
        hidePiece(slip.open);
        hidePiece(slip.complete);
        hidePiece(slip.stick);
        return;
      }
      const [shown, hidden] = isReady
        ? [slip.complete, slip.open]
        : [slip.open, slip.complete];
      hidePiece(hidden);
      this.#placeOf(position, pawn, this.#to);
      shown.position.copy(this.#to);
      shown.rotation.order = "ZXY";
      const top = this.#heights[position] ?? 2;
      slip.stick.position.set(pawn.x, pawn.y + top - 0.12, pawn.z - 0.05);
      slip.stick.rotation.z = slip.lean;
      slip.stick.scale.set(1, slipY + slip.lift - 0.1, 1);
      const beat = isReady ? 0.05 * Math.sin(step * 0.5) : 0;
      shown.rotation.set(-tilt, 0, slip.lean + beat);
      shown.scale.setScalar(slipScale * (isReady ? 1.1 : 1));
      this.#fill(details, position, shown, pantry, step);
    });
  }

  /**
   * If several stand close together, whoever is further back holds their slip
   * higher, so that nobody's order is hidden.
   */
  #spread(
    details: LastOrderDetails,
    pawns: readonly Pawn[],
    tilt: number,
    seconds: number,
  ): void {
    const [sine, cosine] = [Math.sin(tilt), Math.cos(tilt)];
    const placed: { x: number; height: number }[] = [];
    const fromFront = [...pawns.keys()].toSorted(
      (one, other) => (pawns[other]?.z ?? 0) - (pawns[one]?.z ?? 0),
    );
    for (const position of fromFront) {
      const [slip, pawn] = [this.#slips[position], pawns[position]];
      if (!slip || !pawn || hasServedLast(details, position)) continue;
      const top = (this.#heights[position] ?? 2) + slipY;
      // How high it appears in the picture
      const seen = top * cosine - pawn.z * sine;
      let height = seen;
      for (const other of placed.toSorted(
        (one, next) => one.height - next.height,
      )) {
        const isBeside = Math.abs(other.x - pawn.x) > slipSize.width * 0.95;
        const distance = slipSize.height * slipScale + 0.12;
        if (isBeside || Math.abs(other.height - height) >= distance) continue;
        height = other.height + distance;
      }
      placed.push({ x: pawn.x, height });
      const goal = (height - seen) / cosine;
      const share = seconds > 0 ? 1 - Math.exp(-10 * seconds) : 1;
      slip.lift = lerp(slip.lift, goal, share);
    }
  }

  #fill(
    details: LastOrderDetails,
    position: number,
    slip: Bone,
    pantry: Pantry,
    step: number,
  ): void {
    const order = details.orders[position] ?? [];
    const missing = listMissing(details, position);
    order.forEach((kind, slot) => {
      const flight = details.flights.findLast(
        (one) => one.to === position && one.kind === kind,
      );
      const age = flight ? step - flight.step : Infinity;
      const isGhost = missing.includes(kind) || age < flightSteps;
      const food = pantry.take(kind, isGhost);
      if (!food) return;
      const across = (slot - (order.length - 1) / 2) * slotWidth;
      const isFresh = age < flightSteps + 6;
      food.position.set(across, 0, isGhost ? 0.045 : 0.1);
      slip.updateMatrix();
      food.position.applyMatrix4(slip.matrix);
      food.quaternion.copy(slip.quaternion);
      const size = isGhost ? 0.8 : isFresh ? 1.12 : 0.88;
      food.scale.set(size, size, isGhost ? 0.12 : size * 0.7);
      food.scale.multiplyScalar(slipScale);
    });
  }

  /** Once it is over, nobody wants to read anymore. */
  hide(): void {
    for (const { open, complete, stick } of this.#slips) {
      hidePiece(stick);
      hidePiece(open);
      hidePiece(complete);
    }
  }

  #placeOf(position: number, { x, y, z }: Pawn, target: Vector3): Vector3 {
    const lift = this.#slips[position]?.lift ?? 0;
    const height = this.#heights[position] ?? 2;
    return target.set(x, y + height + slipY + lift, z);
  }

  /** From a counter or somebody else's slip to whoever has it now. */
  showFlights(
    { flights }: LastOrderDetails,
    pawns: readonly Pawn[],
    pantry: Pantry,
    step: number,
  ): void {
    for (const { kind, step: started, from, to } of flights) {
      const share = (step - started) / flightSteps;
      const target = pawns[to];
      if (share < 0 || share >= 1 || !target) continue;
      this.#placeOf(to, target, this.#to);
      const victim = "pawn" in from ? pawns[from.pawn] : undefined;
      if ("pawn" in from && victim) {
        this.#placeOf(from.pawn, victim, this.#from);
      } else if ("counter" in from) {
        const { x, z } = counters[from.counter] ?? target;
        this.#from.set(x, lastOrder.counter.height + 0.3, z);
      }
      const food = pantry.take(kind);
      if (!food) continue;
      food.position.lerpVectors(this.#from, this.#to, share);
      food.position.y += 3.2 * share * (1 - share);
      food.rotation.set(-0.5, share * 7, share * 5);
      food.scale.setScalar(1.25);
    }
  }

  /** What is left on the counters. */
  showStock({ stock }: LastOrderDetails, pantry: Pantry): void {
    stock.forEach((count, kind) => {
      const counter = counters[kind];
      if (!counter) return;
      for (let item = 0; item < count; item++) {
        const food = pantry.take(kind);
        if (!food) return;
        const across = (item - (count - 1) / 2) * 0.72;
        food.position.set(
          counter.x + across,
          lastOrder.counter.height + 0.24,
          counter.z + 0.05,
        );
        food.rotation.set(-0.55, across * 0.25, 0);
        food.scale.setScalar(1.12);
      }
    });
  }

  showLoose({ loose }: LastOrderDetails, pantry: Pantry, step: number): void {
    for (const { id, kind, step: lost, from, x, z } of loose) {
      const food = pantry.take(kind);
      if (!food) continue;
      const share = clamp((step - lost) / lastOrder.landingSteps, 0, 1);
      food.position.set(
        lerp(from.x, x, share),
        0.16 + 1.9 * (1 - share) + 2.6 * share * (1 - share),
        lerp(from.z, z, share),
      );
      food.rotation.set(-1.1 + (1 - share) * 6, (1 - share) * 5, id * 0.9);
      food.scale.setScalar(1.05);
    }
  }
}

function buildSlip(slip: Thing, color: string, isOwn: boolean): void {
  const { width, height } = slipSize;
  const edge = createBox(width + 0.1, height + 0.1, 0.05, 0.02);
  addPart(slip, edge, cel(isOwn ? palette.red : palette.ink), [0, 0, -0.03]);
  const paper = createBox(width, height, 0.04, 0.01);
  addPart(slip, paper, flat(color), [0, 0, 0.005]).castShadow = false;
  for (const x of [-0.3, 0.3]) {
    const line = createPanel(0.025, height - 0.12);
    addDecal(slip, line, flat("#a8977a"), [x, 0, 0.028]);
  }
}

/** One meter long, from the bottom to the top. */
function buildStick(stick: Thing): void {
  const wood = createBox(0.07, 1, 0.05, 0.01);
  addPart(stick, wood, cel(palette.darkPlank), [0, 0.5, 0]);
}
