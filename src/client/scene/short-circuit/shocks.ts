import { type Bone, MathUtils } from "three";
import { type FigureName, figureDesigns } from "../figures/cast.ts";
import type { Figure } from "../figures/figure.ts";
import type { Performance } from "../figures/follow-pawn.ts";
import type { InkMaterials } from "../ink/ink-materials.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import type { Exit } from "../minigame/minigame-scene.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { minigameScale } from "../minigame/sizes.ts";
import {
  createBall,
  createBlock,
  createCone,
  createCutout,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { createArc } from "./bolt.ts";
import { type Skin, Soot } from "./soot.ts";

/** In seconds, one after the other. */
const shockSeconds = 0.95;
const smokingSeconds = 0.75;
const crumbleSeconds = 0.28;
/** After that, only the boots are left. */
export const crumbledAfter = shockSeconds + smokingSeconds + crumbleSeconds;

const boltsPerVictim = 4;
const sparksPerVictim = 16;
const puffsPerVictim = 5;

/** What belongs to one figure, in case it is hit. */
interface Victim {
  readonly bolts: readonly Bone[];
  readonly sparks: readonly Bone[];
  readonly puffs: readonly Bone[];
  readonly remains: Bone;
  soot?: Soot;
  /** Since it was hit, or undefined for whoever is still in. */
  seconds: number | undefined;
}

/** A proper electric shock, from the first jerk to a pair of smoking boots. */
export class Shocks {
  readonly #victims: readonly Victim[];
  readonly #materials: InkMaterials;

  constructor(
    pieces: Pieces,
    materials: InkMaterials,
    cast: readonly FigureName[],
  ) {
    this.#materials = materials;
    const fill = (
      count: number,
      build: (piece: Thing, index: number) => void,
    ) =>
      Array.from({ length: count }, (_, index) => {
        const joint = pieces.add((piece) => build(piece, index));
        hidePiece(joint);
        return joint;
      });
    this.#victims = cast.map((name) => ({
      bolts: fill(boltsPerVictim, buildBolt),
      sparks: fill(sparksPerVictim, buildSpark),
      puffs: fill(puffsPerVictim, buildPuff),
      remains: fill(1, (piece) => buildRemains(piece, name))[0] as Bone,
      seconds: undefined,
    }));
  }

  /** Whether the current still holds this figure. */
  isHolding(position: number): boolean {
    const seconds = this.#victims[position]?.seconds;
    return seconds !== undefined && seconds < shockSeconds;
  }

  performFor(position: number): Performance | undefined {
    const seconds = this.#victims[position]?.seconds;
    if (seconds === undefined) return undefined;
    return { action: seconds < shockSeconds ? "SHOCK" : "SULK" };
  }

  /** Call it for everybody before those who are out are taken out. */
  reset(position: number, figure: Figure): void {
    const victim = this.#victims[position];
    if (!victim || victim.seconds === undefined) return;
    victim.seconds = undefined;
    victim.soot?.show("CLEAN");
    figure.object.scale.y = figure.object.scale.x;
    for (const joint of [
      ...victim.bolts,
      ...victim.sparks,
      ...victim.puffs,
      victim.remains,
    ]) {
      hidePiece(joint);
    }
  }

  takeOut({ figure, position, pawn, seconds }: Exit, isCalm: boolean): void {
    const victim = this.#victims[position];
    if (!victim) return;
    victim.seconds = seconds;
    victim.soot ??= new Soot(figure, this.#materials);
    const beat = isCalm ? 0 : Math.floor(seconds * 9);
    const isHeld = seconds < shockSeconds;
    const { between } = createRandom(1 + position * 977 + beat * 3301);
    between(0, 1);
    const place = { x: pawn.x, z: pawn.z };

    const isGlaring = isHeld && !isCalm && beat % 2 === 0;
    const skin: Skin = isGlaring
      ? "GLARING"
      : seconds < 0.1
        ? "CLEAN"
        : "BURNT";
    victim.soot.show(skin);
    figure.object.visible = seconds < crumbledAfter;
    // Everybody has to see that face.
    figure.heading = 0;
    const jerk = isHeld && !isCalm ? 0.045 : 0;
    figure.position.set(
      place.x + between(-jerk, jerk),
      isHeld ? 0.05 + between(0, jerk) : 0,
      place.z,
    );
    const crumble = MathUtils.clamp(
      (seconds - shockSeconds - smokingSeconds) / crumbleSeconds,
      0,
      1,
    );
    const { x: width } = figure.object.scale;
    figure.object.scale.y = width * (1 - 0.85 * crumble * crumble);

    victim.bolts.forEach((bolt, index) => {
      if (!isHeld) return hidePiece(bolt);
      const side = index % 2 ? 1 : -1;
      bolt.position.set(
        place.x + side * between(0.35, 0.85),
        between(0, 0.5),
        place.z + 0.55,
      );
      bolt.rotation.set(0, 0, -side * between(-0.1, 0.7));
      bolt.scale.setScalar(between(0.8, 1.35));
    });
    this.#throwSparks(victim, position, place, seconds);
    this.#letSmoke(victim, position, place, seconds, isCalm);
    if (crumble > 0) {
      victim.remains.position.set(place.x, 0, place.z);
      victim.remains.scale.setScalar(Math.min(1, crumble * 1.4));
    } else hidePiece(victim.remains);
  }

  #throwSparks(
    victim: Victim,
    position: number,
    { x, z }: { x: number; z: number },
    seconds: number,
  ): void {
    const { between } = createRandom(31 + position * 613);
    between(0, 1);
    for (const spark of victim.sparks) {
      const start = between(0, shockSeconds * 0.8);
      const angle = between(0, 2 * Math.PI);
      const [speed, rise, spin] = [
        between(1.6, 4),
        between(2, 5.5),
        between(-9, 9),
      ];
      const age = seconds - start;
      const y = 0.7 + rise * age - 6.5 * age * age;
      if (age < 0 || y < 0) {
        hidePiece(spark);
        continue;
      }
      spark.position.set(
        x + Math.cos(angle) * (0.3 + speed * age),
        y,
        z + Math.sin(angle) * (0.3 + speed * age) + 0.3,
      );
      spark.rotation.set(0, 0, spin * age);
      spark.scale.setScalar(1);
    }
  }

  /** Rises from the burnt figure, and for quite a while from its boots. */
  #letSmoke(
    victim: Victim,
    position: number,
    { x, z }: { x: number; z: number },
    seconds: number,
    isCalm: boolean,
  ): void {
    const duration = 1.5;
    const lasting = 6;
    victim.puffs.forEach((puff, index) => {
      const shift = (index / puffsPerVictim) * duration;
      const passed = seconds - shockSeconds * 0.6 - shift;
      const isOver = passed < 0 || seconds > lasting + shift || isCalm;
      if (isOver) return hidePiece(puff);
      const share = (passed % duration) / duration;
      const base = seconds < crumbledAfter ? 1.35 : 0.25;
      const sway = Math.sin(share * 5 + index * 2 + position) * 0.16;
      puff.position.set(x + sway, base + share * 1.5, z + 0.1);
      puff.scale.setScalar(
        (0.35 + share * 0.9) * MathUtils.smoothstep(1 - share, 0, 0.25),
      );
    });
  }
}

function buildBolt(piece: Thing, index: number): void {
  const turns = index % 2 ? [0, 0.16, -0.13, 0.08] : [0, -0.15, 0.14, -0.07];
  const outer = createCutout(createArc(1.5, 0.34, turns));
  addPart(piece, outer, flat(palette.neonBlue));
  const core = createCutout(createArc(1.25, 0.16, turns));
  addDecal(
    piece,
    core,
    flat("#ffffff", { isPulledForward: true }),
    [0, 0.05, 0.015],
  );
}

function buildSpark(piece: Thing, index: number): void {
  const color = index % 3 ? palette.acid : "#ffffff";
  addPart(piece, createBlock(0.17, 0.05, 0.05), flat(color));
  addPart(piece, createBlock(0.05, 0.17, 0.05), flat(color));
}

function buildPuff(piece: Thing): void {
  const smoke = cel("#5d5568");
  addPart(piece, createBall(0.2, 12, 8), smoke);
  addPart(piece, createBall(0.15, 12, 8), smoke, [0.17, 0.07, 0]);
  addPart(piece, createBall(0.14, 12, 8), smoke, [-0.15, 0.1, 0.02]);
}

/** Some ash, and the boots, which were always the best part. */
function buildRemains(piece: Thing, name: FigureName): void {
  const ash = cel("#4a4250");
  addPart(piece, createCone(0.52, 0.2, 13), ash, [0, 0.09, -0.05]);
  addPart(piece, createCone(0.27, 0.17, 9), cel("#5f5666"), [0.22, 0.08, 0.2]);
  const { boot, size } = figureDesigns[name];
  const scale = boot.size * size * minigameScale[name];
  const [leather, sole] = [cel(boot.color), cel("#15111b")];
  for (const side of [-1, 1]) {
    const x = side * 0.25;
    const lean = side * 0.02;
    const shaft = createBlock(0.27 * scale, 0.42 * scale, 0.3 * scale);
    addPart(piece, shaft, leather, [x, 0.29 * scale + 0.1, -0.02 + lean]);
    const foot = createBlock(0.29 * scale, 0.2 * scale, 0.56 * scale);
    addPart(piece, foot, leather, [x, 0.13 * scale + 0.07, 0.12 + lean]);
    const tread = createBlock(0.32 * scale, 0.07 * scale, 0.6 * scale);
    addPart(piece, tread, sole, [x, 0.035 + 0.05, 0.12 + lean]);
    const hole = createBlock(0.2 * scale, 0.02, 0.22 * scale);
    addPart(piece, hole, cel(palette.ink), [
      x,
      0.5 * scale + 0.105,
      -0.02 + lean,
    ]);
  }
}
