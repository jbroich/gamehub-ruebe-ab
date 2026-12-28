import type { Bone } from "three";
import {
  type Flaw,
  flaws,
  wearCount,
} from "../../../shared/minigames/counterfeit.ts";
import type {
  FlyingNote,
  LyingNote,
} from "../../minigames/counterfeit/desk.ts";
import {
  drawNote,
  drawWear,
  noteSize,
} from "../../minigames/counterfeit/draw-note.ts";
import { type Drawing, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createBlock, createPanel } from "../shapes/geometries.ts";
import { goalX, goalZ, note as place } from "./measures.ts";

function createDrawing(
  draw: (context: CanvasRenderingContext2D) => void,
): Drawing {
  return { ...noteSize, draw };
}

export const realNote = createDrawing((context) => drawNote(context));

/** One leaves while the next one is already turned over. */
const copyCount = 2;
/** So long, a note leans against its little stand. */
const tilt = -0.14;

type Look = Flaw | "REAL";

/** The notes of the player, large enough to find every mistake. */
export class LargeNotes {
  readonly #looks: ReadonlyMap<Look, readonly Bone[]>;
  /** What happened to a note on its way here, by the number of its wear. */
  readonly #wear: readonly (readonly Bone[])[];
  readonly #papers: readonly Bone[];

  constructor(pieces: Pieces) {
    const { width, height } = place;
    const createCopies = (drawing: Drawing, distance: number, opacity = 1) =>
      Array.from({ length: copyCount }, () =>
        pieces.add((piece) => {
          const isPulledForward = true;
          const paint = flat("#ffffff", { drawing, isPulledForward, opacity });
          const face = createPanel(width, height);
          addDecal(piece, face, paint, [0, 0, distance]);
        }),
      );
    this.#papers = Array.from({ length: copyCount }, () =>
      pieces.add((piece) => {
        const paper = createBlock(width + 0.03, height + 0.03, 0.03);
        addPart(piece, paper, flat("#d3dcb0"));
        // Nobody has printed the back yet, which should tell people something.
        const back = createPanel(width - 0.25, height - 0.25);
        const face = addDecal(piece, back, flat("#9dae78"), [0, 0, -0.02]);
        face.rotation.y = Math.PI;
      }),
    );
    const drawings: [Look, Drawing][] = [
      ["REAL", realNote],
      ...flaws.map((flaw): [Look, Drawing] => [
        flaw,
        createDrawing((context) => drawNote(context, flaw)),
      ]),
    ];
    this.#looks = new Map(
      drawings.map(([look, drawing]) => [look, createCopies(drawing, 0.017)]),
    );
    this.#wear = Array.from({ length: wearCount }, (_, wear) =>
      createCopies(
        createDrawing((context) => drawWear(context, wear)),
        0.019,
        // Whatever is not opaque comes last and hides nothing below it.
        0.99,
      ),
    );
  }

  /** Shows a real one without a stain, so that everybody knows how it looks. */
  showSample(): void {
    this.#hideAll();
    this.#put(0, "REAL", undefined, (joint) => {
      joint.position.set(0, place.y, place.z);
      joint.rotation.set(tilt, 0, 0);
      joint.scale.setScalar(1);
    });
  }

  show(lying: LyingNote | undefined, flying: FlyingNote | undefined): void {
    this.#hideAll();
    if (lying) {
      const { note, turnedShare } = lying;
      this.#put(
        note.number % copyCount,
        note.flaw ?? "REAL",
        note.wear,
        (joint) => {
          const lift = Math.sin(turnedShare * Math.PI) * 0.3;
          joint.position.set(0, place.y + lift, place.z);
          // Comes up from its back, like a card.
          joint.rotation.set(tilt, (1 - turnedShare) * Math.PI, 0);
          joint.scale.setScalar(1);
        },
      );
    }
    if (flying) {
      const { note, side, share } = flying;
      this.#put(
        note.number % copyCount,
        note.flaw ?? "REAL",
        note.wear,
        (joint) => {
          const lift = Math.sin(share * Math.PI) * 0.75;
          joint.position.set(
            side * goalX * share,
            place.y + lift - share * 0.25,
            place.z + (goalZ - place.z) * share,
          );
          joint.rotation.set(tilt, 0, -side * share * 0.9);
          joint.scale.setScalar(1 - 0.78 * share);
        },
      );
    }
  }

  #put(
    copy: number,
    look: Look,
    wear: number | undefined,
    move: (joint: Bone) => void,
  ): void {
    const joints = [
      this.#papers[copy],
      this.#looks.get(look)?.[copy],
      wear === undefined ? undefined : this.#wear[wear]?.[copy],
    ];
    for (const joint of joints) if (joint) move(joint);
  }

  #hideAll(): void {
    const all = [this.#papers, ...this.#looks.values(), ...this.#wear];
    for (const joint of all.flat()) hidePiece(joint);
  }
}

/** So small that nobody can read them, for everybody else at the table. */
export function buildSmallNote(piece: Thing): void {
  addPart(piece, createBlock(0.42, 0.02, 0.21), flat("#d3dcb0"));
  addPart(piece, createBlock(0.34, 0.024, 0.14), flat("#8fa36c"));
  addPart(
    piece,
    createBlock(0.07, 0.03, 0.09),
    flat(palette.ink),
    [-0.08, 0, 0],
  );
}
