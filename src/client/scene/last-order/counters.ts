import { type Bone, Euler, MathUtils, Vector3 } from "three";
import {
  type Deed,
  hasLid,
  type Kitchen,
  lastOrder,
  type LastOrderDetails,
} from "../../../shared/minigames/last-order.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, addRod, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createBox, createPanel } from "../shapes/geometries.ts";
import type { Pantry } from "./pantry.ts";

const { clamp, lerp } = MathUtils;

const slotWidth = 0.72;
const slipSize = { width: 2.24, height: 0.86 } as const;
/** How far the slips lean back, so that everybody can read them. */
const lean = -0.55;
/** So long, something flies from the hands to its place. */
export const flightSteps = 7;
/** For a moment, everybody sees what was served. Then comes the next slip. */
const servedSteps = 24;
const nextSlipAfter = 14;
const slipInSteps = 6;
const wobbleSteps = 14;

interface Counter {
  readonly open: Bone;
  readonly complete: Bone;
  readonly lid: Bone;
}

/**
 * What everybody has to serve lies open on their counter: a slip with three
 * shapes on it, and on top of them whatever is already there.
 */
export class Counters {
  readonly #counters: readonly Counter[];
  readonly #kitchen: Kitchen;
  readonly #turn = new Euler(lean, 0, 0);

  constructor(pieces: Pieces, kitchen: Kitchen, own: number) {
    this.#kitchen = kitchen;
    this.#counters = kitchen.counters.map((_, position) => ({
      open: pieces.add((slip) =>
        buildSlip(slip, position === own ? "#fff3c4" : palette.bone),
      ),
      complete: pieces.add((slip) => buildSlip(slip, palette.acid)),
      lid: pieces.add(buildLid),
    }));
  }

  /** Where something lies on a counter, by its place on the slip. */
  placeOf(position: number, slot: number, target: Vector3): Vector3 {
    const { x = 0, z = 0 } = this.#kitchen.counters[position] ?? {};
    target.set((slot - (lastOrder.orderSize - 1) / 2) * slotWidth, 0, 0.12);
    target.applyEuler(this.#turn);
    target.x += x;
    target.y += lastOrder.counter.height + 0.42;
    target.z += z;
    return target;
  }

  show(details: LastOrderDetails, pantry: Pantry, step: number): void {
    this.#counters.forEach((counter, position) => {
      const { x = 0, z = 0 } = this.#kitchen.counters[position] ?? {};
      const find = (isIt: (deed: Deed) => boolean) =>
        step - (details.deeds.findLast(isIt)?.step ?? -Infinity);
      const sinceTheft = find(({ victim }) => victim === position);
      const finish = details.deeds.findLast(
        ({ by, what }) => by === position && what === "FINISH",
      );
      const sinceFinish = step - (finish?.step ?? -Infinity);
      const { open, complete, lid } = counter;
      const y = lastOrder.counter.height + 0.4;

      const arrival = clamp((sinceFinish - nextSlipAfter) / slipInSteps, 0, 1);
      open.position.set(x, y, z);
      // Never the sine of a theft that has not happened: that is no number.
      const fright = Math.min(wobbleSteps, sinceTheft);
      const swing = 0.16 * (1 - fright / wobbleSteps);
      open.rotation.set(lean, 0, swing * Math.sin(fright * 1.3));
      open.scale.setScalar(arrival);
      if (arrival > 0) {
        this.#fill(details, position, arrival, pantry, step);
      }

      if (finish && sinceFinish >= 0 && sinceFinish < servedSteps) {
        this.#serve(finish, position, sinceFinish, complete, pantry);
      } else hidePiece(complete);

      if (hasLid(details, position, step) && arrival === 1) {
        const drop = clamp(sinceTheft / 5, 0, 1);
        lid.position.set(x, y + 1.2 * (1 - drop), z);
        lid.rotation.set(lean, 0, 0);
        lid.scale.setScalar(1);
      } else hidePiece(lid);
    });
  }

  /** What is still missing is only a shape. */
  #fill(
    details: LastOrderDetails,
    position: number,
    size: number,
    pantry: Pantry,
    step: number,
  ): void {
    const served = details.served[position] ?? [];
    (details.orders[position] ?? []).forEach((kind, slot) => {
      const brought = details.deeds.findLast(
        ({ by, what, kind: which }) =>
          by === position && what === "BRING" && which === kind,
      );
      const age = step - (brought?.step ?? -Infinity) - flightSteps;
      const isThere = served.includes(kind) && age >= 0;
      const food = pantry.take(kind, !isThere);
      if (!food) return;
      this.placeOf(position, slot, food.position);
      food.rotation.set(lean, 0, 0);
      const pop = isThere ? 0.35 * Math.max(0, 1 - age / 7) : 0;
      const theft = details.thefts.find(
        (one) => one?.victim === position && one.kind === kind,
      );
      if (isThere && theft) {
        // Everybody sees whose hands are on it, and how long it still holds on.
        const share = clamp((step - theft.step) / lastOrder.stealSteps, 0, 1);
        food.position.y += 0.4 * share;
        food.position.z -= 0.3 * share;
        food.rotation.z = (0.12 + 0.3 * share) * Math.sin(step * 1.4);
      }
      if (isThere) food.scale.setScalar(size * (1.18 + pop));
      else food.scale.set(size * 1.05, size * 1.05, size * 0.12);
    });
  }

  /** All three of them jump off the counter, and off to the guests. */
  #serve(
    { order = [] }: Deed,
    position: number,
    age: number,
    slip: Bone,
    pantry: Pantry,
  ): void {
    const isLanded = age >= flightSteps;
    const share = clamp(
      (age - flightSteps) / (servedSteps - flightSteps),
      0,
      1,
    );
    const height = 1.5 * share * share;
    const size = isLanded ? 1.12 * (1 - share ** 4) : 1;
    const { x = 0, z = 0 } = this.#kitchen.counters[position] ?? {};
    slip.position.set(x, lastOrder.counter.height + 0.4 + height, z);
    slip.rotation.set(lean, 0, 0.1 * Math.sin(age));
    slip.scale.setScalar(size);
    order.forEach((kind, slot) => {
      const food = pantry.take(kind);
      if (!food) return;
      this.placeOf(position, slot, food.position);
      food.position.x = lerp(x, food.position.x, size);
      food.position.y += height;
      food.rotation.set(lean, 0, 0.3 * Math.sin(age + slot));
      food.scale.setScalar(1.25 * size);
    });
  }

  hide(): void {
    for (const { open, complete, lid } of this.#counters) {
      hidePiece(open);
      hidePiece(complete);
      hidePiece(lid);
    }
  }
}

function buildSlip(slip: Thing, color: string): void {
  const { width, height } = slipSize;
  const edge = createBox(width + 0.1, height + 0.1, 0.06, 0.02);
  addPart(slip, edge, cel(palette.ink), [0, 0, -0.03]);
  const paper = createBox(width, height, 0.04, 0.01);
  addPart(slip, paper, flat(color), [0, 0, 0.005]).castShadow = false;
  for (const side of [-1, 1]) {
    const line = createPanel(0.03, height - 0.14);
    const x = (side * slotWidth) / 2;
    addDecal(slip, line, flat("#a8977a"), [x, 0, 0.028]);
  }
}

/** Bars, because everybody still has to see what is behind them. */
function buildLid(lid: Thing): void {
  const iron = cel(palette.iron);
  const [width, height] = [slipSize.width + 0.14, slipSize.height + 0.14];
  for (const side of [-1, 1]) {
    const beam = createBox(width, 0.09, 0.09, 0.02);
    addPart(lid, beam, iron, [0, (side * height) / 2, 0.36]);
    const post = createBox(0.09, height, 0.09, 0.02);
    addPart(lid, post, iron, [(side * width) / 2, 0, 0.36]);
  }
  for (let bar = -3; bar <= 3; bar++) {
    const x = (bar * width) / 8;
    const from = new Vector3(x, -height / 2, 0.36);
    addRod(lid, from, new Vector3(x, height / 2, 0.36), 0.026, iron);
  }
  const lock = createBox(0.3, 0.26, 0.14, 0.03);
  addPart(lid, lock, cel(palette.acid), [0, -height / 2, 0.46]);
}
