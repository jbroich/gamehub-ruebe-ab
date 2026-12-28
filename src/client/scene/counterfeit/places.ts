import { type Bone, MathUtils, type Object3D } from "three";
import {
  counterfeit,
  createSeatedPawns,
} from "../../../shared/minigames/counterfeit.ts";
import type { Pawn } from "../../../shared/movement.ts";
import type { Desk } from "../../minigames/counterfeit/desk.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, addThing, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createBlock,
  createBox,
  createCone,
  createCylinder,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { counter, goalX, goalZ, table } from "./measures.ts";
import { buildSmallNote } from "./notes.ts";

const { goal, sortSteps, penaltySteps } = counterfeit;
const dye = "#2f86e8";
const splashCount = 9;
const flameCount = 3;
const reach = 0.62;
const middleZ = (table.fromZ + table.toZ) / 2 + 0.02;

/** What everybody has in front of them, and what happens to it. */
export class Places {
  readonly #xs: readonly number[];
  readonly #stacks: readonly Bone[];
  readonly #flying: readonly Bone[];
  readonly #flames: readonly Bone[];
  readonly #bigFlames: readonly Bone[];
  readonly #splashes: readonly (readonly Bone[])[];

  constructor(room: Object3D, pieces: Pieces, places: readonly number[]) {
    this.#xs = createSeatedPawns(places).map(({ x }) => x);
    for (const x of this.#xs) addBowl(room, x);
    const forAll = (build: (piece: Thing) => void) =>
      this.#xs.map(() => pieces.add(build));
    this.#stacks = forAll((piece) => {
      // One meter high, so that its scale is its height.
      addPart(piece, createBlock(0.44, 1, 0.24), cel("#b9c795"), [0, 0.5, 0]);
      addPart(
        piece,
        createBlock(0.12, 1.01, 0.25),
        cel("#7f9a5c"),
        [0, 0.5, 0],
      );
    });
    this.#flying = forAll(buildSmallNote);
    this.#flames = this.#xs.flatMap(() =>
      Array.from({ length: flameCount }, (_, index) =>
        pieces.add((piece) => buildFlame(piece, 0.13, index)),
      ),
    );
    this.#bigFlames = Array.from({ length: 5 }, (_, index) =>
      pieces.add((piece) => buildFlame(piece, 0.3, index)),
    );
    this.#splashes = this.#xs.map(() =>
      Array.from({ length: splashCount }, (_, index) =>
        pieces.add((piece) => {
          const size = 0.07 + (index % 3) * 0.035;
          addPart(piece, createBall(size, 10, 7), cel(dye));
          addPart(piece, createBall(size * 0.6, 8, 6), cel(dye), [
            size,
            size * 0.7,
            0,
          ]);
        }),
      ),
    );
  }

  show(
    desk: Desk,
    pawns: readonly Pawn[],
    step: number,
    isCalm: boolean,
  ): void {
    this.#xs.forEach((x, position) => {
      const count = desk.counts[position] ?? 0;
      const stack = this.#stacks[position];
      stack?.position.set(x + reach, table.y, middleZ);
      stack?.scale.set(1, Math.max(0.001, (count / goal) * 0.62), 1);
      const pawn = pawns[position];
      if (!pawn) return;
      this.#throwNote(position, x, pawn, (count / goal) * 0.62);
      this.#splash(position, x, pawn);
      for (let index = 0; index < flameCount; index++) {
        const flame = this.#flames[position * flameCount + index];
        if (!flame) continue;
        flame.position.set(
          x - reach + (index - 1) * 0.1,
          table.y + 0.1,
          middleZ,
        );
        flicker(flame, step, position * 5 + index, isCalm);
      }
    });
    this.#bigFlames.forEach((flame, index) => {
      const x = -goalX + (index - 2) * 0.17;
      const z = goalZ + (index % 2 ? 0.12 : -0.08);
      flame.position.set(x, counter.y + 0.7, z);
      flicker(flame, step, 40 + index, isCalm);
    });
  }

  #throwNote(position: number, x: number, pawn: Pawn, height: number): void {
    const paper = this.#flying[position];
    if (!paper) return;
    const left = pawn.shoveCoolDownSteps;
    const lieStill = () => {
      paper.position.set(x, table.y + 0.02, middleZ + 0.1);
      paper.rotation.set(0, 0, 0);
      paper.scale.setScalar(pawn.staggerSteps > 0 ? 0 : 1);
    };
    if (left <= 1) return lieStill();
    const share = MathUtils.clamp((sortSteps - left + 1) / sortSteps, 0, 1);
    const side = pawn.facingX < 0 ? -1 : 1;
    const lift =
      Math.sin(share * Math.PI) * 0.35 + (side > 0 ? height * share : 0);
    paper.position.set(
      x + side * reach * share,
      table.y + 0.03 + lift,
      middleZ,
    );
    paper.rotation.set(0, share * 2, -side * share * 0.5);
    paper.scale.setScalar(1);
  }

  /** A bag of dye, as every bank has them between its notes. */
  #splash(position: number, x: number, pawn: Pawn): void {
    const age = (penaltySteps - pawn.staggerSteps) / 30;
    const drops = this.#splashes[position] ?? [];
    const { between } = createRandom(17 + position * 389);
    between(0, 1);
    for (const drop of drops) {
      const [across, rise, towards] = [
        between(-2.6, 2.6),
        between(2, 4.6),
        between(0.3, 2),
      ];
      const y = table.y + 0.25 + rise * age - 5.5 * age * age;
      if (pawn.staggerSteps === 0 || y < table.y) {
        hidePiece(drop);
        continue;
      }
      drop.position.set(x + across * age, y, middleZ + towards * age);
      drop.scale.setScalar(1.2);
    }
  }
}

function flicker(
  flame: Bone,
  step: number,
  number: number,
  isCalm: boolean,
): void {
  const wave = isCalm ? 0.5 : 0.5 + 0.5 * Math.sin(step * 0.55 + number * 2.1);
  flame.scale.set(0.85 + 0.2 * wave, 0.75 + 0.5 * wave, 1);
  flame.rotation.z = isCalm ? 0 : 0.18 * Math.sin(step * 0.37 + number);
}

function buildFlame(piece: Thing, size: number, index: number): void {
  const color = index % 2 ? "#ff9a1f" : "#ff6a1f";
  addPart(piece, createCone(size, size * 2.6, 10), flat(color), [
    0,
    size * 1.2,
    0,
  ]);
  addPart(piece, createCone(size * 0.55, size * 1.5, 8), flat("#ffe96a"), [
    0,
    size * 0.75,
    size * 0.6,
  ]);
}

/** Every place has its own little fire. Nobody has asked the fire brigade. */
function addBowl(room: Object3D, x: number): void {
  const bowl = addThing(room, [x - reach, table.y, middleZ]);
  addPart(
    bowl,
    createCylinder(0.27, 0.17, 0.15, 20),
    cel("#5a4a50"),
    [0, 0.075, 0],
  );
  const tray = addThing(room, [x + reach, table.y, middleZ]);
  addPart(
    tray,
    createBox(0.56, 0.05, 0.36, 0.01),
    cel(palette.rust),
    [0, 0.02, 0],
  );
}
