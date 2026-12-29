import { type Bone, Vector3 } from "three";
import {
  findGlow,
  hotPotato,
  type HotPotatoDetails,
  type Potato,
} from "../../../shared/minigames/hot-potato.ts";
import type { Pawn } from "../../../shared/movement.ts";
import {
  countBeats,
  findPotatoPlace,
} from "../../minigames/hot-potato/flight.ts";
import type { Figure } from "../figures/figure.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown, type Thing } from "../ink/parts.ts";
import { cloud, Debris, puff } from "../minigame/debris.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createCone,
  createCutout,
  createDisc,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";

/** From fresh out of the fire to what nobody wants to hold any longer. */
const stages = [
  { skin: "#a5753c", crack: "#ef7d1a", isLit: false },
  { skin: "#c26a2a", crack: "#ffb02a", isLit: false },
  { skin: "#e5541c", crack: "#ffd23a", isLit: false },
  { skin: "#ff8a1f", crack: "#fff0a8", isLit: true },
  { skin: "#ffd23a", crack: "#ffffff", isLit: true },
] as const;
const radius = 0.4;
/** Between the hands and the middle of the potato. */
const aboveHands = 0.42;
/** So long, the mash lies around, in steps. */
const mashSteps = 150;
const splatCount = 5;

interface PotatoView {
  readonly stages: readonly Bone[];
  readonly halo: Bone;
  readonly pool: Bone;
  readonly splats: readonly Bone[];
  /** Which potato has burst, and where. */
  mash: { id: number; x: number; z: number; step: number } | undefined;
}

/** The potatoes, their steam, and what is left of them. */
export class Potatoes {
  readonly #views: readonly PotatoView[];
  readonly #steam: Debris;
  readonly #sparks: Debris;
  readonly #mash: Debris;
  readonly #flames: readonly Bone[];
  readonly #place = new Vector3();
  readonly #other = new Vector3();
  #time = 0;
  #nextSteam = 0;
  /** Where the hands of somebody are, by position. */
  readonly #hands: Vector3[];

  /** @param count How many are in the air or in hands at the same time. */
  constructor(pieces: Pieces, count: number, figureCount: number) {
    this.#hands = Array.from({ length: figureCount }, () => new Vector3());
    this.#flames = Array.from({ length: 7 }, (_, index) =>
      pieces.add((flame) => buildFlame(flame, index)),
    );
    this.#views = Array.from({ length: count }, (_, index) => {
      const view = {
        stages: stages.map((_, stage) =>
          pieces.add((piece) => buildPotato(piece, stage)),
        ),
        halo: pieces.add(buildHalo),
        pool: pieces.add((piece) => {
          const warm = flat("#ffb02a", { opacity: 0.34 });
          layDown(addDecal(piece, createDisc(1, 32), warm));
        }),
        splats: Array.from({ length: splatCount }, (_, splat) =>
          pieces.add((piece) => buildSplat(piece, index * 7 + splat)),
        ),
        mash: undefined,
      };
      const { stages: joints, halo, pool, splats } = view;
      for (const joint of [...joints, halo, pool, ...splats]) hidePiece(joint);
      return view;
    });
    this.#steam = new Debris(pieces, {
      shapes: [cloud(0.15, "#f2e8d8"), cloud(0.19, "#ddd0c4")],
      count: 26,
      life: 0.75,
      gravity: -3.4,
      size: [0.5, 1.5],
      spin: 0.12,
    });
    this.#sparks = new Debris(pieces, {
      shapes: [puff(0.055, "#ffd23a"), puff(0.05, "#ff8a1f")],
      count: 22,
      life: 0.6,
      gravity: 7,
    });
    this.#mash = new Debris(pieces, {
      shapes: [
        puff(0.24, "#f2d978"),
        puff(0.17, "#ffe9a0"),
        puff(0.13, "#e5c25a"),
        puff(0.12, "#a5753c"),
      ],
      count: 44,
      life: 1.15,
      gravity: 17,
      size: [1.1, 0.8],
      lowest: 0.02,
    });
  }

  /** Has to be called for everybody, once the figures are where they belong. */
  noticeHands(figure: Figure, position: number): void {
    const hands = this.#hands[position];
    if (!hands) return;
    figure.placeOf("leftHand", hands);
    figure.placeOf("rightHand", this.#other);
    hands.lerp(this.#other, 0.5);
    // Whoever lets their arms hang still does not carry it on the floor.
    const head = figure.placeOf("crown", this.#other);
    hands.y = Math.max(hands.y, head.y + 0.12) + aboveHands;
  }

  /** @returns whether one of them has burst since the last frame. */
  show(
    { potatoes }: HotPotatoDetails,
    pawns: readonly Pawn[],
    step: number,
    seconds: number,
    isCalm: boolean,
  ): boolean {
    this.#time += seconds;
    this.#nextSteam -= seconds;
    this.#showFire(isCalm);
    let hasBurst = false;
    this.#views.forEach((view, index) => {
      const own = potatoes.filter(
        ({ id }) => id % this.#views.length === index,
      );
      const current = own.at(-1);
      const place = current && findPotatoPlace(current, step);
      if (!current || !place || place.kind === "GONE") hidePotato(view);
      else this.#showPotato(view, current, step, isCalm);
      hasBurst = this.#showMash(view, own, pawns, step) || hasBurst;
    });
    if (this.#nextSteam <= 0) this.#nextSteam = 0.11;
    this.#steam.advance(seconds);
    this.#sparks.advance(seconds);
    this.#mash.advance(seconds);
    return hasBurst;
  }

  #showFire(isCalm: boolean): void {
    const time = isCalm ? 0 : this.#time;
    this.#flames.forEach((flame, index) => {
      const angle = (index / this.#flames.length) * 2 * Math.PI;
      const reach = index === 0 ? 0 : 0.34;
      const flicker = Math.sin(time * (9 + index * 1.3) + index * 2);
      flame.position.set(
        Math.sin(angle) * reach,
        0.2,
        Math.cos(angle) * reach * 0.8,
      );
      const tall = index === 0 ? 1.35 : 0.8 + 0.12 * (index % 3);
      flame.scale.set(1 + 0.1 * flicker, tall * (1 + 0.2 * flicker), 1);
      flame.rotation.z = 0.13 * Math.sin(time * 6 + index);
    });
    if (!isCalm && this.#nextSteam <= 0) {
      this.#sparks.burst([0, 1.1, 0], 1, [0, 3.4, 0], 0.7);
    }
  }

  #showPotato(
    view: PotatoView,
    potato: Potato,
    step: number,
    isCalm: boolean,
  ): void {
    const place = this.#findPlace(potato, step);
    const glow = findGlow(potato, step);
    const beats = countBeats(potato, step);
    const beat = isCalm ? 0.3 : (1 - (beats - Math.floor(beats))) ** 2;
    const stage = Math.min(
      stages.length - 1,
      Math.floor(glow * (stages.length - 1) + 0.001),
    );
    const shake = isCalm ? 0 : 0.05 * glow * glow;
    place.x += shake * Math.sin(step * 2.9);
    place.y += shake * Math.sin(step * 3.7);
    const size = 0.95 + 0.33 * glow + 0.17 * beat * (0.3 + glow);
    view.stages.forEach((joint, index) => {
      if (index !== stage) return hidePiece(joint);
      joint.position.copy(place);
      joint.rotation.set(0.3, step * 0.06, 0.25 * Math.sin(step * 0.3));
      joint.scale.setScalar(size);
    });
    view.halo.position.set(place.x, place.y, place.z - 0.35);
    view.halo.rotation.z = isCalm ? 0 : step * 0.02;
    view.halo.scale.setScalar(glow < 0.45 ? 0 : 0.56 * size + 0.26 * beat);
    view.pool.position.set(place.x, 0.013, place.z + 0.05);
    const pool = (0.75 + 0.75 * glow) * (1 + 0.12 * beat);
    view.pool.scale.set(pool, 1, pool * 0.8);
    if (isCalm || this.#nextSteam > 0) return;
    this.#steam.burst([place.x, place.y + 0.35, place.z], 1, [0, 1.6, 0], 0.5);
    if (glow > 0.6) {
      this.#sparks.burst([place.x, place.y, place.z], 1, [0, 2, 0], 2.6);
    }
  }

  /** In the hands of somebody, or on the way there. */
  #findPlace(potato: Potato, step: number): Vector3 {
    const target = this.#place;
    const place = findPotatoPlace(potato, step);
    if (place.kind === "GONE") return target;
    const goal = this.#hands[place.kind === "HELD" ? place.by : place.to];
    if (goal) target.copy(goal);
    if (place.kind === "HELD") return target;
    const { share, from } = place;
    const start = this.#hands[from ?? -1];
    if (start) this.#other.copy(start);
    else this.#other.set(0, 0.7, 0);
    target.lerp(this.#other, 1 - share);
    target.y += 4 * share * (1 - share) * (start ? 0.8 : 2.4);
    return target;
  }

  #showMash(
    view: PotatoView,
    potatoes: readonly Potato[],
    pawns: readonly Pawn[],
    step: number,
  ): boolean {
    let isNew = false;
    for (const { id, burst } of potatoes) {
      if (!burst || burst.step > step || view.mash?.id === id) continue;
      if (view.mash && view.mash.id > id) continue;
      const { x = 0, z = 0 } = pawns[burst.position] ?? {};
      view.mash = { id, x, z, step: burst.step };
      // Whoever opens the page later does not see all of it once more.
      if (step - burst.step > hotPotato.pauseSteps) continue;
      isNew = true;
      this.#mash.burst([x, 1.7, z], 22, [0, 5.2, 0.8], 5);
      this.#steam.burst([x, 1.6, z], 7, [0, 1.4, 0.4], 2.6);
      this.#sparks.burst([x, 1.8, z], 8, [0, 4, 0], 5);
    }
    const { mash } = view;
    const age = mash ? step - mash.step : Infinity;
    view.splats.forEach((joint, index) => {
      if (!mash || age > mashSteps) return hidePiece(joint);
      const angle = index * 2.4 + mash.id;
      const reach = index === 0 ? 0 : 0.7 + 0.35 * (index % 3);
      joint.position.set(
        mash.x + Math.sin(angle) * reach,
        0.02 + index * 0.002,
        mash.z + Math.cos(angle) * reach * 0.7,
      );
      joint.rotation.y = angle * 3;
      const spread = Math.min(1, age / 5);
      const drying = Math.min(1, (mashSteps - age) / 25);
      const size = (index === 0 ? 1.5 : 0.75) * spread * drying;
      joint.scale.set(size, 1, size);
    });
    return isNew;
  }
}

function hidePotato({ stages: joints, halo, pool }: PotatoView): void {
  for (const joint of [...joints, halo, pool]) hidePiece(joint);
}

/** Lumpy, with cracks that glow. */
function buildPotato(piece: Thing, stage: number): void {
  const { skin, crack, isLit } = stages[stage] ?? stages[0];
  const paint = isLit ? flat(skin) : cel(skin);
  for (const [x, y, z, size] of [
    [0, 0, 0, 1],
    [0.42, 0.12, 0.05, 0.74],
    [-0.44, -0.08, 0.06, 0.78],
  ] as const) {
    const ball = createBall(radius * size, 16, 12);
    addPart(piece, ball, paint, [x * radius, y * radius, z * radius]);
  }
  const { between } = createRandom(30 + stage);
  const glowing = flat(crack, { isPulledForward: true });
  for (let line = 0; line < 9; line++) {
    const angle = (line / 9) * 2 * Math.PI;
    const up = between(-0.45, 0.5);
    const shape: FlatPoint[] = [
      [-0.2, 0.03],
      [-0.07, -0.05],
      [0.02, 0.02],
      [0.2, -0.05],
      [0.06, 0.07],
      [-0.05, 0.02],
    ];
    const flatness = Math.sqrt(1 - up * up);
    const reach = radius * 1.03;
    const part = addDecal(piece, createCutout(shape), glowing, [
      Math.sin(angle) * reach * flatness * 1.12,
      up * reach,
      Math.cos(angle) * reach * flatness,
    ]);
    part.rotation.order = "YXZ";
    part.rotation.set(-Math.asin(up), angle, between(-0.6, 0.6));
    part.scale.setScalar(0.8 + stage * 0.14);
  }
}

/** Jagged, like everything that is about to go wrong. */
function buildHalo(piece: Thing): void {
  const star = (outer: number, inner: number, count: number): FlatPoint[] =>
    Array.from({ length: 2 * count }, (_, corner) => {
      const angle = (corner / count) * Math.PI;
      const reach = corner % 2 ? inner : outer;
      return [Math.sin(angle) * reach, Math.cos(angle) * reach];
    });
  addDecal(piece, createCutout(star(1, 0.72, 11)), flat(palette.fire));
  const inner = createCutout(star(0.78, 0.58, 11));
  addDecal(piece, inner, flat("#ffd23a"), [0, 0, 0.02]);
}

function buildFlame(flame: Thing, index: number): void {
  const colors = ["#ef7d1a", "#ff9a1f", "#e5541c"] as const;
  const outer = createCone(0.3, 1, 7);
  const paint = flat(colors[index % 3] ?? colors[0]);
  addPart(flame, outer, paint, [0, 0.5, 0]).castShadow = false;
  const inner = createCone(0.16, 0.6, 7);
  addDecal(flame, inner, flat("#ffd23a"), [0, 0.32, 0.17]);
}

function buildSplat(piece: Thing, seed: number): void {
  const { between } = createRandom(100 + seed);
  const outline = Array.from({ length: 18 }, (_, corner): FlatPoint => {
    const angle = (corner / 18) * 2 * Math.PI;
    const reach = (corner % 3 === 0 ? 0.66 : 0.42) + between(-0.07, 0.07);
    return [Math.sin(angle) * reach, Math.cos(angle) * reach];
  });
  layDown(addDecal(piece, createCutout(outline), cel("#f2d978")));
}
