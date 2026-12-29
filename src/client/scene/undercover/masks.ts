import type { Bone } from "three";
import { undercover } from "../../../shared/minigames/undercover.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import { chip, cloud, Debris } from "../minigame/debris.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { Shower } from "../minigame/shower.ts";
import {
  createBall,
  createCutout,
  createDisc,
  type FlatPoint,
} from "../shapes/geometries.ts";

const skin = "#94714a";

/** The two halves of every costume, and what flies around when it bursts. */
export class Masks {
  readonly #halves: readonly (readonly [Bone, Bone])[];
  readonly #angers: readonly Bone[];
  readonly #scraps: Shower;
  readonly #smoke: Debris;

  constructor(pieces: Pieces, figureCount: number) {
    const half = (side: number) => {
      const piece = pieces.add((part) => buildHalf(part, side));
      hidePiece(piece);
      return piece;
    };
    this.#halves = Array.from({ length: figureCount }, () => [
      half(-1),
      half(1),
    ]);
    this.#angers = Array.from({ length: figureCount }, () => {
      const anger = pieces.add(buildAnger);
      hidePiece(anger);
      return anger;
    });
    this.#scraps = new Shower(pieces, {
      shapes: [
        chip(0.22, 0.16, skin, 0.04),
        chip(0.16, 0.12, "#d9cfae", 0.04),
        chip(0.13, 0.2, "#7a5a38", 0.04),
      ],
      count: 36,
      gravity: 12,
      seconds: 0.9,
      lowestY: 0.03,
    });
    this.#smoke = new Debris(pieces, {
      shapes: [cloud(0.3, "#b9c4c2"), cloud(0.24, "#d9e2d6")],
      count: 30,
      life: 0.6,
      gravity: -1.5,
      size: [0.7, 1.5],
      spin: 0.3,
    });
  }

  burst(x: number, z: number): void {
    this.#scraps.burst({ x, y: 0.8, z }, { count: 9, spread: 2.6, rise: 4 });
  }

  /** Where somebody dives in, and an ordinary potato comes out. */
  puff(x: number, z: number): void {
    this.#smoke.burst([x, 0.5, z], 7, [0, 0.8, 0.2], 1.5);
  }

  /** The halves fall over to both sides of whoever has just been found. */
  showHalves(
    position: number,
    place: { x: number; z: number; age: number } | undefined,
  ): void {
    const halves = this.#halves[position];
    halves?.forEach((half, index) => {
      if (!place) return hidePiece(half);
      const side = index ? 1 : -1;
      const share = Math.min(1, Math.max(0, place.age / 9));
      const fall = share * share;
      half.position.set(
        place.x + side * (0.12 + 0.62 * share),
        0.5 * (1 - fall) + 0.55 * Math.sin(share * Math.PI),
        place.z + 0.1,
      );
      half.rotation.set(0, 0, -side * 1.45 * fall);
      half.scale.setScalar(1.36);
    });
  }

  /** What everybody sees who is angry. Up to one for each player. */
  showAngers(
    places: readonly { x: number; z: number; age: number }[],
    isCalm: boolean,
  ): void {
    this.#angers.forEach((anger, index) => {
      const place = places[index];
      if (!place) return hidePiece(anger);
      const shake = isCalm ? 0 : 0.09 * Math.sin(place.age * 1.7);
      const left = undercover.punished - place.age;
      anger.position.set(place.x + 0.5, 2.05 + shake, place.z + 0.2);
      anger.rotation.set(-0.5, 0, 0.2 + shake);
      anger.scale.setScalar(Math.min(1, place.age / 4, left / 5));
    });
  }

  advance(seconds: number): void {
    this.#scraps.advance(seconds);
    this.#smoke.advance(seconds);
  }
}

/** One half of a hollow potato, as seen from the front. */
function buildHalf(part: Thing, side: number): void {
  const shell = createBall(0.34, 9, 7);
  const half = addPart(part, shell, cel(skin), [side * 0.1, 0.42, 0]);
  half.scale.set(0.62, 1.24, 0.9);
  const inside = createDisc(0.3, 14);
  const rim = addDecal(part, inside, cel("#d9cfae"), [-side * 0.115, 0.42, 0]);
  rim.rotation.y = (-side * Math.PI) / 2;
  rim.scale.set(0.9, 1.24, 1);
}

/** Four strokes that say that somebody is about to explode. */
function buildAnger(anger: Thing): void {
  const stroke: FlatPoint[] = [
    [0.07, 0.07],
    [0.36, 0.1],
    [0.34, 0.2],
    [0.18, 0.18],
    [0.2, 0.34],
    [0.1, 0.36],
  ];
  const back = createDisc(0.46, 20);
  addPart(anger, back, flat(palette.bone)).castShadow = false;
  for (let quarter = 0; quarter < 4; quarter++) {
    const part = addDecal(
      anger,
      createCutout(stroke),
      flat(palette.red),
      [0, 0, 0.012],
    );
    part.rotation.z = (quarter * Math.PI) / 2;
  }
}
