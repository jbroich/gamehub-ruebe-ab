import { type Bone, MathUtils, Vector3 } from "three";
import type { Row } from "../../../shared/minigames/sausage-rope.ts";
import {
  type ChainPoint,
  chainShape,
  findChainPoint,
  findHandX,
  findPlaceOf,
  sampleChain,
} from "../../minigames/sausage-rope/chain.ts";
import { cel, flat } from "../ink/paint.ts";
import { addDecal, addPart, layDown, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createBall, createCutout, createTube } from "../shapes/geometries.ts";

/** From knot to knot, in meters. Each of them is as long as a leg. */
const linkLength = 0.8;
/** A chain that swings is longer than one that hangs between two hands. */
const looks = [
  { colors: ["#c8472b", "#b03a26", "#dd5a34"], shine: "#ef8a64" },
  { colors: ["#e0963a", "#c97f2a", "#eeaa50"], shine: "#ffd08a" },
] as const;
const strokeDistance = 0.4;

interface Chain {
  readonly number: 0 | 1;
  readonly links: readonly Bone[];
  readonly strokes: readonly Bone[];
}

/** Both chains, link by link, and what they do to the light on the floor. */
export class Chains {
  readonly #row: Row;
  readonly #chains: readonly Chain[];
  readonly #handX: number;
  readonly #way = new Vector3();
  readonly #ahead = new Vector3(1, 0, 0);

  constructor(pieces: Pieces, shadows: Pieces, row: Row) {
    this.#row = row;
    this.#handX = findHandX(row.details.figureCount);
    const linkCount = Math.round((2 * this.#handX + 5.4) / linkLength);
    const strokeCount = Math.floor((2 * this.#handX) / strokeDistance);
    this.#chains = ([0, 1] as const).map((number) => ({
      number,
      links: Array.from({ length: linkCount }, (_, index) =>
        pieces.add((piece) => buildLink(piece, number, index)),
      ),
      strokes: Array.from({ length: strokeCount }, () =>
        shadows.add(buildStroke),
      ),
    }));
  }

  /** @returns where the cooks have their hands, for each of the chains. */
  show(step: number) {
    const { details } = this.#row;
    const { figureCount } = details;
    return this.#chains.map(({ number, links, strokes }) => {
      const place = findPlaceOf(details, number, step);
      const points = sampleChain(figureCount, number, place, links.length + 1);
      links.forEach((link, index) => {
        const [from, to] = [points[index], points[index + 1]];
        if (!from || !to) return;
        const way = this.#way.set(to.x - from.x, to.y - from.y, to.z - from.z);
        const length = way.length();
        link.position.set(
          (from.x + to.x) / 2,
          (from.y + to.y) / 2,
          (from.z + to.z) / 2,
        );
        link.quaternion.setFromUnitVectors(this.#ahead, way.normalize());
        // The whole chain stretches a bit when it swings.
        link.scale.set(length / linkLength, 1, 1);
      });
      const near = place.bulge * ((1 - place.height) / 2);
      strokes.forEach((stroke, index) => {
        const x = (index - (strokes.length - 1) / 2) * strokeDistance;
        const share = x / this.#handX;
        const { z } = findChainPoint(figureCount, number, place, share);
        // Nothing hangs above the floor there, so there is no shadow, either.
        if (place.bulge < 0.5) return hidePiece(stroke);
        stroke.position.set(x, 0.02 + number * 0.003, z);
        // High up, it is wide and pale. The closer it comes, the darker it is.
        stroke.scale.set(0.35 + 0.95 * near, 1, 1.5 - 0.75 * near);
      });
      const ends = [points[0], points.at(-1)] as [ChainPoint, ChainPoint];
      return {
        ends,
        grip: number === 0 ? 1 : MathUtils.smoothstep(place.bulge, 0.35, 0.9),
      };
    });
  }
}

/** Bent like a real one, with a knot at both ends. */
function buildLink(piece: Thing, chain: 0 | 1, index: number): void {
  const { colors, shine } = looks[chain];
  const { radius } = chainShape;
  const paint = cel(colors[index % colors.length] ?? colors[0]);
  const reach = linkLength / 2 - 0.13;
  const sag = index % 2 ? 0.05 : -0.04;
  const path = [-1, -0.5, 0, 0.5, 1].map(
    (share) => new Vector3(share * reach, sag * (1 - share * share), 0),
  );
  const skin = createTube(path, { radius, segments: 14, sides: 14 });
  addPart(piece, skin, paint);
  for (const side of [-1, 1]) {
    const end = createBall(radius, 14, 10);
    addPart(piece, end, paint, [side * reach, 0, 0]).scale.x = 0.7;
    const tip = createBall(0.07, 8, 6);
    addPart(piece, tip, cel("#7a2a1c"), [side * (linkLength / 2 - 0.02), 0, 0]);
  }
  const light = flat(shine, { isPulledForward: true });
  const gleam = createCutout([
    [-0.17, -0.022],
    [0.13, -0.03],
    [0.19, 0],
    [0.12, 0.03],
    [-0.16, 0.026],
  ]);
  const part = addDecal(piece, gleam, light, [
    0,
    radius * 0.62 + sag,
    radius * 0.8,
  ]);
  part.rotation.x = -0.65;
}

/** Shadows are made of strokes in here, like everywhere in the district. */
function buildStroke(piece: Thing): void {
  const ink = flat("#142a30", { isPulledForward: true });
  const shape = createCutout([
    [-0.2, -0.3],
    [0, -0.3],
    [0.2, 0.3],
    [0, 0.3],
  ]);
  layDown(addDecal(piece, shape, ink));
}
