import { type Bone, MathUtils } from "three";
import { rattleSteps } from "../../minigames/undercover/show.ts";
import { buildBody } from "../district/vegetables.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { buildWordBoard } from "../minigame/word-board.ts";
import {
  createBlock,
  createCutout,
  createPanel,
} from "../shapes/geometries.ts";
import { windowSize, windowY } from "./measures.ts";

const { smoothstep } = MathUtils;
const { width, height } = windowSize;

/**
 * Whoever lives above the square and hears everything. First the shutters
 * rattle, then they fly open, light falls out, and everybody stands still.
 */
export class NosyNeighbor {
  readonly #shutters: readonly Bone[];
  readonly #glow: Bone;
  readonly #head: Bone;
  readonly #word: Bone;
  readonly #beam: Bone;
  readonly #z: number;

  constructor(pieces: Pieces, houseZ: number) {
    this.#z = houseZ;
    this.#glow = pieces.add((glow) => {
      addDecal(glow, createPanel(width, height), flat(palette.windowLight));
      const inner = createPanel(width * 0.7, height * 0.66);
      addDecal(glow, inner, flat(palette.lampCore), [0, -0.12, 0.01]);
    });
    this.#glow.position.set(0, windowY, houseZ + 0.05);
    this.#head = pieces.add((head) => buildBody(head, "GARLIC", ["HEADSCARF"]));
    this.#shutters = [-1, 1].map((side) => {
      const shutter = pieces.add((part) => buildShutter(part, side));
      shutter.position.set((side * width) / 2, windowY, houseZ + 0.14);
      return shutter;
    });
    this.#word = pieces.add((board) => {
      buildWordBoard(board, "STILL!", "STOP", 0.74);
    });
    this.#beam = pieces.add((beam) => {
      const light = createCutout([
        [-0.9, 0],
        [0.9, 0],
        [4.6, -8],
        [-4.6, -8],
      ]);
      addDecal(beam, light, flat(palette.lampLight, { opacity: 0.2 }));
    });
    this.#beam.position.set(0, 0.03, houseZ + 0.9);
    this.#beam.rotation.x = -Math.PI / 2;
  }

  /** @param age In steps since the rattling, `until` when it is over. */
  show(
    look: { readonly age: number; readonly length: number } | undefined,
    time: number,
    isCalm: boolean,
  ): void {
    const { age = -Infinity, length = 0 } = look ?? {};
    const isRattling = age >= 0 && age < rattleSteps;
    const opening = smoothstep(age, rattleSteps, rattleSteps + 5);
    const closing = smoothstep(age, length - 4, length);
    const open = opening * (1 - closing);
    const shake = isRattling && !isCalm ? 0.09 * Math.sin(age * 2.3) : 0;
    this.#shutters.forEach((shutter, index) => {
      const side = index ? 1 : -1;
      shutter.rotation.y = side * (2.55 * open + Math.abs(shake));
      shutter.position.y = windowY + shake * 0.35;
    });
    if (open === 0) {
      for (const piece of [this.#glow, this.#head, this.#beam]) {
        hidePiece(piece);
      }
    } else {
      this.#glow.scale.setScalar(1);
      this.#beam.scale.set(open, 1, 1);
      // Pops out from the dark, and looks around for whoever still moves.
      this.#head.scale.setScalar(1.75 * open);
      const sway = isCalm ? 0 : 0.35 * Math.sin(time * 1.7);
      this.#head.position.set(sway * 0.5, windowY - 1.02, this.#z + 0.22);
      this.#head.rotation.set(0.24, sway, 0);
    }
    const word = smoothstep(age, 1, 5) * (1 - closing);
    if (word === 0) return hidePiece(this.#word);
    const pop = isCalm ? 0 : 0.25 * Math.exp(-Math.max(0, age - 3) / 4);
    this.#word.position.set(3.35, windowY + 0.45, this.#z + 0.75);
    this.#word.rotation.set(-0.35, 0, 0.06 + shake);
    this.#word.scale.setScalar(word * (1 + pop));
  }
}

/** Hangs at its outer edge, so that it opens to the side. */
function buildShutter(part: Thing, side: number): void {
  const leaf = cel("#3f6b3a");
  const middle = (-side * width) / 4;
  addPart(part, createBlock(width / 2, height + 0.14, 0.07), leaf, [
    middle,
    0,
    0,
  ]);
  for (let slat = 0; slat < 7; slat++) {
    const board = createBlock(width / 2 - 0.2, 0.09, 0.05);
    addPart(part, board, cel(slat % 2 ? "#557f45" : "#4a7540"), [
      middle,
      (slat - 3) * 0.23,
      0.05,
    ]);
  }
}
