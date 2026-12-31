import { type Bone, Euler, Vector3 } from "three";
import {
  feelsGag,
  type GagKind,
  gagKinds,
  gags,
  gagSteps,
} from "../../../shared/gags.ts";
import { type GagDrop, gagRain } from "../../../shared/minigames/gag-rain.ts";
import { hasFallen, type Pawn } from "../../../shared/movement.ts";
import type { Moment } from "../../minigames/moment.ts";
import { figureDesigns } from "../figures/cast.ts";
import type { Figure } from "../figures/figure.ts";
import { flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, layDown } from "../ink/parts.ts";
import { createBall, createDisc, createFrame } from "../shapes/geometries.ts";
import { type BuildPiece, cloud, Debris } from "./debris.ts";
import {
  bucketHeight,
  buildParachute,
  buildSpring,
  gagBuilders,
} from "./gag-props.ts";
import type { Workshop } from "./minigame-scene.ts";
import { hidePiece, Pieces } from "./pieces.ts";
import { minigameScale } from "./sizes.ts";

/** Compared to how large it usually is. */
const giantSize = 1.65;
/** How quickly somebody grows and shrinks, as a rate. */
const growRate = 9;
/** How high up it begins to fall, in meters. */
const skyHeight = 7;
/** Shortly before it leaves, it blinks. */
const blinkSteps = 45;
const mostDrops = 4;
/** Things in the hands are smaller than on the ground, where they have to be seen. */
const heldSize = 0.72;

/** Without light and shadow, or it would look like an orange. */
function flame(radius: number, color: string): BuildPiece {
  return (piece) => {
    addDecal(piece, createBall(radius, 9, 6), flat(color)).castShadow = false;
  };
}

/** Takes one thing after the other of a kind, as many as are to be seen. */
class Stock {
  readonly #pieces: readonly Bone[];
  #used = 0;

  constructor(pieces: readonly Bone[]) {
    this.#pieces = pieces;
  }

  begin(): void {
    this.#used = 0;
  }

  take(): Bone | undefined {
    const piece = this.#pieces[this.#used];
    if (!piece) return undefined;
    this.#used++;
    piece.scale.setScalar(1);
    piece.rotation.set(0, 0, 0);
    return piece;
  }

  hideOthers(): void {
    for (const piece of this.#pieces.slice(this.#used)) hidePiece(piece);
  }
}

/** Everything about gags that can be seen in a scene. */
export class GagView {
  readonly #pieces = new Pieces();
  readonly #kinds: Readonly<Record<GagKind, Stock>>;
  readonly #parachutes: Stock;
  readonly #rings: Stock;
  readonly #shadows: Stock;
  readonly #springs: Stock;
  readonly #stink: Debris;
  readonly #flames: Debris;
  readonly #dust: Debris;
  readonly #workshop: Workshop;
  /** By position, and how large everybody was built. */
  readonly #sizes: number[] = [];
  readonly #growth: number[] = [];
  readonly #hadStink = new Set<number>();
  readonly #place = new Vector3();
  readonly #turn = new Euler();
  #seconds = 0;
  #time = 0;
  #breath = 0;

  constructor(workshop: Workshop) {
    this.#workshop = workshop;
    const { baker, materials, cast } = workshop;
    const createStock = (count: number, build: Parameters<Pieces["add"]>[0]) =>
      new Stock(Array.from({ length: count }, () => this.#pieces.add(build)));
    const kinds = gagKinds.map((kind) => [
      kind,
      createStock(mostDrops + cast.length, gagBuilders[kind]),
    ]);
    this.#kinds = Object.fromEntries(kinds) as Record<GagKind, Stock>;
    this.#parachutes = createStock(mostDrops, buildParachute);
    this.#springs = createStock(cast.length, buildSpring);
    this.#rings = createStock(mostDrops, (ring) => {
      const paint = flat(palette.acid, { opacity: 0.85 });
      layDown(addDecal(ring, createFrame(0.5, 0.6, 30), paint, [0, 0.03, 0]));
    });
    this.#shadows = createStock(mostDrops, (shadow) => {
      const paint = flat(palette.ink, { opacity: 0.5 });
      layDown(addDecal(shadow, createDisc(0.5, 26), paint, [0, 0.025, 0]));
    });
    this.#stink = new Debris(this.#pieces, {
      shapes: [cloud(0.3, "#a9cf3f"), cloud(0.24, "#cfe06a")],
      count: 26,
      life: 0.95,
      gravity: -1.2,
      size: [0.7, 1.7],
      spin: 0.12,
    });
    this.#flames = new Debris(this.#pieces, {
      shapes: [flame(0.19, palette.fire), flame(0.13, palette.neonYellow)],
      count: 26,
      life: 0.34,
      gravity: -7,
      size: [1.1, 0.25],
      spin: 0.3,
    });
    this.#dust = new Debris(this.#pieces, {
      shapes: [cloud(0.17, palette.sand)],
      count: 14,
      life: 0.45,
      gravity: 1,
      size: [0.6, 1.2],
      spin: 0.2,
    });
    this.#pieces.bake(baker, materials);
  }

  get object() {
    return this.#pieces.object;
  }

  /** Has to be called in every frame, before anybody is dressed. */
  advance(drops: readonly GagDrop[], moment: Moment, seconds: number): void {
    this.#seconds = seconds;
    this.#time += seconds;
    // Flames come at the same pace on every computer.
    this.#breath += seconds;
    const stocks = [
      ...Object.values(this.#kinds),
      this.#parachutes,
      this.#rings,
      this.#shadows,
      this.#springs,
    ];
    for (const stock of stocks) stock.hideOthers();
    for (const stock of stocks) stock.begin();
    for (const drop of drops) this.#showDrop(drop, moment);
    this.#stink.advance(seconds);
    this.#flames.advance(seconds);
    this.#dust.advance(seconds);
  }

  #showDrop(drop: GagDrop, { step, pawns }: Moment): void {
    const { id, kind, x, z, landsAt, leavesAt, takenAt } = drop;
    const isGone =
      takenAt !== undefined || pawns.some(({ gag }) => gag?.id === id);
    if (isGone || step >= leavesAt) return;
    const isBlinking = leavesAt - step < blinkSteps && step % 8 < 3;
    const thing = isBlinking ? undefined : this.#kinds[kind].take();
    const left = Math.max(0, landsAt - step) / gagRain.fallSteps;
    const isFalling = left > 0;
    // The glove has no bottom to stand on.
    const lift = kind === "GLOVE" ? 0.42 : 0.06;
    const hop = 0.07 * Math.abs(Math.sin(this.#time * 4 + id));
    const height = isFalling ? left * skyHeight : hop;
    if (thing) {
      const swing = isFalling ? 0.28 * Math.sin(step * 0.16 + id) : 0;
      thing.position.set(x, lift + height, z);
      thing.rotation.set(0, this.#time * 1.7 + id, swing);
      thing.scale.setScalar(1.25);
    }
    if (isFalling) {
      const parachute = this.#parachutes.take();
      parachute?.position.set(x, lift + height + 0.75, z);
      const shadow = this.#shadows.take();
      shadow?.position.set(x, 0, z);
      shadow?.scale.setScalar(1.15 - 0.7 * left);
      return;
    }
    const ring = this.#rings.take();
    ring?.position.set(x, 0, z);
    ring?.scale.setScalar(1.15 + 0.12 * Math.sin(this.#time * 6));
  }

  /**
   * Once a figure is where it belongs.
   * @param raised How much higher than usual there is room above the head.
   */
  dress(
    figure: Figure,
    position: number,
    { pawns }: Moment,
    raised: number,
  ): void {
    const pawn = pawns[position];
    if (!pawn) return;
    this.#grow(figure, position, pawn);
    if (hasFallen(pawn) || !pawn.gag) {
      this.#hadStink.delete(position);
      return;
    }
    const { kind, stepsLeft } = pawn.gag;
    if (stepsLeft === undefined)
      this.#showInHand(figure, position, kind, raised);
    else if (kind === "GLOVE") this.#shootGlove(figure, position, pawns);
    else if (kind === "BUCKET") this.#putOnBucket(figure, position, stepsLeft);
    else if (kind === "BEANS") this.#letGo(position, pawn);
    else if (kind === "CHILI") this.#breatheFire(figure, position, pawn);
    else this.#stomp(position, pawn);
  }

  /** How high somebody is right now, compared to usually. */
  sizeOf(position: number): number {
    return 1 + (giantSize - 1) * (this.#growth[position] ?? 0);
  }

  #grow(figure: Figure, position: number, pawn: Pawn): void {
    const usual = (this.#sizes[position] ??= figure.object.scale.x);
    const goal = !hasFallen(pawn) && feelsGag(pawn, "MANURE") ? 1 : 0;
    const before = this.#growth[position] ?? 0;
    if (before === 0 && goal === 0) return;
    const share = 1 - Math.exp(-growRate * this.#seconds);
    const next = before + (goal - before) * share;
    this.#growth[position] = goal === 0 && next < 0.01 ? 0 : next;
    figure.object.scale.setScalar(usual * this.sizeOf(position));
  }

  /** Above the head, so that everybody sees who has what. */
  #showInHand(
    figure: Figure,
    position: number,
    kind: GagKind,
    raised: number,
  ): void {
    const thing = this.#kinds[kind].take();
    if (!thing) return;
    if (kind === "GLOVE") {
      figure.placeOf("rightHand", thing.position);
      const { x, z } = this.#findFront(figure);
      thing.position.x += x * 0.2;
      thing.position.z += z * 0.2;
      thing.rotation.y = figure.object.rotation.y;
      thing.scale.setScalar(1.1);
      return;
    }
    const hop = 0.05 * Math.sin(this.#time * 9 + position);
    thing.position.copy(figure.position);
    thing.position.y += this.#findHeight(position) + 0.08 + raised + hop;
    thing.rotation.set(
      0,
      figure.object.rotation.y,
      0.1 * Math.sin(this.#time * 7),
    );
    thing.scale.setScalar(heldSize);
  }

  /** Out to whoever was hit, and back again. */
  #shootGlove(figure: Figure, position: number, pawns: readonly Pawn[]): void {
    const glove = this.#kinds.GLOVE.take();
    const spring = this.#springs.take();
    const left = pawns[position]?.gag?.stepsLeft ?? 0;
    if (!glove || !spring) return;
    const from = figure.placeOf("chest", this.#place);
    const victim = pawns.find((pawn) => pawn.shovedBy === position);
    const reach = victim
      ? Math.hypot(victim.x - from.x, victim.z - from.z) - 0.35
      : gags.gloveReach * 0.7;
    const progress = 1 - left / gagSteps.GLOVE;
    // It is there at once, or nobody would believe that it was the glove.
    const share = progress < 0.35 ? 1 : 1 - (progress - 0.35) / 0.65;
    const length = 0.4 + Math.max(0.2, reach - 0.4) * share;
    const heading = victim
      ? Math.atan2(victim.x - from.x, victim.z - from.z)
      : figure.object.rotation.y;
    const [x, z] = [Math.sin(heading), Math.cos(heading)];
    spring.position.copy(from);
    spring.rotation.y = heading;
    spring.scale.set(1, 1, length);
    glove.position.set(from.x + x * length, from.y, from.z + z * length);
    glove.position.x += x * 0.3;
    glove.position.z += z * 0.3;
    glove.rotation.y = heading;
    glove.scale.setScalar(1.5);
  }

  #putOnBucket(figure: Figure, position: number, stepsLeft: number): void {
    const bucket = this.#kinds.BUCKET.take();
    if (!bucket) return;
    const height = this.#findHeight(position);
    const age = gagSteps.BUCKET - stepsLeft;
    // It comes down over the head, and jumps off at the end.
    const above =
      Math.max(0, 1 - age / 5) * 0.8 + Math.max(0, 7 - stepsLeft) * 0.14;
    bucket.position.copy(figure.position);
    bucket.position.y += height * 0.98 + above;
    const wobble = 0.14 * Math.sin(this.#time * 13 + position);
    this.#turn.set(Math.PI + wobble, figure.object.rotation.y, wobble * 0.7);
    bucket.rotation.copy(this.#turn);
    bucket.scale.set(1.15, (height * 0.62) / bucketHeight, 1.15);
  }

  #letGo(position: number, pawn: Pawn): void {
    if (this.#hadStink.has(position)) return;
    this.#hadStink.add(position);
    const [x, z] = [pawn.x - pawn.facingX * 0.4, pawn.z - pawn.facingZ * 0.4];
    for (let side = 0; side < 6; side++) {
      const angle = (Math.PI * side) / 3;
      const speed = [
        Math.cos(angle) * 2.4,
        0.5,
        Math.sin(angle) * 2.4,
      ] as const;
      this.#stink.burst([x, 0.5, z], 3, speed, 0.9);
    }
  }

  #breatheFire(figure: Figure, position: number, pawn: Pawn): void {
    if (this.#breath < 0.03) return;
    if (position === this.#workshop.cast.length - 1 || this.#breath > 0.06) {
      this.#breath = 0;
    }
    const { x, z } = this.#findFront(figure);
    const height = this.#findHeight(position) * 0.62;
    const place = [
      pawn.x + x * 0.5,
      pawn.y + height,
      pawn.z + z * 0.5,
    ] as const;
    this.#flames.burst(place, 2, [x * 5.5, 0.4, z * 5.5], 0.7);
  }

  /** The ground shakes, or at least it looks like that. */
  #stomp(position: number, pawn: Pawn): void {
    const speed = Math.hypot(pawn.velocityX, pawn.velocityZ);
    const isStomping = Math.sin(this.#time * 14 + position) > 0.9;
    if (pawn.y > 0 || speed < 1 || !isStomping) return;
    this.#dust.burst([pawn.x, 0.12, pawn.z], 1, [0, 0.7, 0], 1.3);
  }

  #findFront({ object }: Figure): { x: number; z: number } {
    const { y } = object.rotation;
    return { x: Math.sin(y), z: Math.cos(y) };
  }

  /** From the ground to the top of the head, without what grows on it. */
  #findHeight(position: number): number {
    const name = this.#workshop.cast[position];
    if (!name) return 1;
    const { crown, size } = figureDesigns[name];
    return crown.at[1] * size * minigameScale[name] * this.sizeOf(position);
  }
}
