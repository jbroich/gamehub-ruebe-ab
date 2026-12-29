import type { Bone } from "three";
import {
  type BulkyWasteDetails,
  type Drop,
  findRadius,
  isJunk,
} from "../../../shared/minigames/bulky-waste.ts";
import { isVisible, poseDrop } from "../../minigames/bulky-waste/flight.ts";
import { flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, layDown, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createCutout,
  createDisc,
  createPanel,
  type FlatPoint,
} from "../shapes/geometries.ts";

const count = { good: 9, bad: 11 } as const;
/** Of the round mark below something good, in meters. */
const goodRadius = 0.68;
const spikes = 15;

/** Where something comes down, what kind of thing it is, and how soon. */
export class Marks {
  readonly #good: readonly Mark[];
  readonly #bad: readonly Mark[];

  constructor(pieces: Pieces) {
    const create = (length: number, builders: readonly Build[]): Mark[] =>
      Array.from({ length }, () => {
        const [edge, shadow, sign] = builders.map((build) => pieces.add(build));
        if (!edge || !shadow || !sign) throw new Error("A mark is missing");
        return { edge, shadow, sign };
      });
    this.#good = create(count.good, [buildRing, buildGoodShadow, buildStar]);
    this.#bad = create(count.bad, [buildSpikes, buildBadShadow, buildCross]);
  }

  show({ drops, figureCount }: BulkyWasteDetails, step: number): void {
    const falling = drops.filter(
      (drop) => isVisible(drop, step) && step < drop.landsAt,
    );
    const place = (marks: readonly Mark[], mine: readonly Drop[]) => {
      marks.forEach((mark, index) => {
        const drop = mine[index];
        if (drop) {
          placeMark(mark, drop, step, figureCount);
          return;
        }
        for (const joint of [mark.edge, mark.shadow, mark.sign]) {
          hidePiece(joint);
        }
      });
    };
    place(
      this.#good,
      falling.filter(({ kind }) => !isJunk(kind)),
    );
    place(
      this.#bad,
      falling.filter(({ kind }) => isJunk(kind)),
    );
  }
}

type Build = (piece: Thing) => void;

interface Mark {
  readonly edge: Bone;
  /** Grows until it fills the edge. Then it is there. */
  readonly shadow: Bone;
  readonly sign: Bone;
}

function placeMark(
  { edge, shadow, sign }: Mark,
  drop: Drop,
  step: number,
  figureCount: number,
): void {
  const { kind, x, z, id } = drop;
  const radius = isJunk(kind) ? findRadius(kind, figureCount) : goodRadius;
  const { share } = poseDrop(drop, step, figureCount);
  // Opens quickly, so that everybody sees at once how large it is.
  const open = Math.min(1, share * 9);
  // Two that overlap must not flicker, and the star has to win.
  const lift = 0.01 + (id % 4) * 0.02 + (isJunk(kind) ? 0 : 0.08);
  edge.position.set(x, lift, z);
  shadow.position.set(x, lift + 0.011, z);
  sign.position.set(x, lift + 0.016, z);
  edge.scale.setScalar(radius * open);
  shadow.scale.setScalar(radius * (0.24 + 0.72 * share) * open);
  const pulse = 1 + 0.08 * Math.sin(step * 0.55);
  sign.scale.setScalar(
    (isJunk(kind) ? Math.min(1.5, radius) : radius) * open * pulse,
  );
}

function burst(corners: number, dent: number, reach: number): FlatPoint[] {
  return Array.from({ length: 2 * corners }, (_, corner) => {
    const angle = (Math.PI * corner) / corners + Math.PI / 2;
    const radius = reach * (corner % 2 ? dent : 1);
    return [Math.cos(angle) * radius, Math.sin(angle) * radius] as const;
  });
}

const paint = (color: string) => flat(color, { isPulledForward: true });

/** Everything has a radius of one meter and is scaled to what it needs. */
function buildRing(piece: Thing): void {
  layDown(addDecal(piece, createDisc(1.1, 36), paint(palette.ink)));
  const inside = createDisc(1.02, 36);
  layDown(addDecal(piece, inside, paint(palette.acid), [0, 0.004, 0]));
  const hole = createDisc(0.86, 36);
  layDown(addDecal(piece, hole, paint("#8d86a0"), [0, 0.008, 0]));
}

function buildGoodShadow(piece: Thing): void {
  layDown(addDecal(piece, createDisc(1, 30), paint("#f7dd5a")));
}

function buildStar(piece: Thing): void {
  const star = createCutout(burst(5, 0.45, 0.66));
  layDown(addDecal(piece, star, paint(palette.ink)));
}

function buildSpikes(piece: Thing): void {
  const edge = createCutout(burst(spikes, 0.86, 1.03));
  layDown(addDecal(piece, edge, paint(palette.ink)));
  const hole = createCutout(burst(spikes, 0.86, 0.94));
  layDown(addDecal(piece, hole, paint("#5a4f68"), [0, 0.004, 0]));
}

function buildBadShadow(piece: Thing): void {
  const shadow = createCutout(burst(spikes, 0.86, 1));
  layDown(addDecal(piece, shadow, paint("#1d1626")));
}

function buildCross(piece: Thing): void {
  for (const turn of [-1, 1]) {
    for (const [length, wide, color, y] of [
      [1.1, 0.28, palette.ink, 0],
      [1.02, 0.2, palette.bone, 0.004],
    ] as const) {
      const bar = createPanel(length, wide);
      const part = layDown(addDecal(piece, bar, paint(color), [0, y, 0]));
      part.rotation.z = (turn * Math.PI) / 4;
    }
  }
}
