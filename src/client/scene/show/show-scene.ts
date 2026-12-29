import { type Bone, Group, MathUtils, Vector3 } from "three";
import { characterNameOf, colorOf } from "../../characters.ts";
import {
  findFeet,
  findShot,
  layOutStage,
  placeInLine,
  type StageLayout,
} from "../../ending/stage-layout.ts";
import type { StageMoment } from "../../ending/stage-moment.ts";
import type { Missile } from "../../minigames/finale/plan.ts";
import { createFigure, type FigureName } from "../figures/cast.ts";
import type { Figure } from "../figures/figure.ts";
import { type Act, createAct } from "../finale/acts.ts";
import { Missiles } from "../finale/missiles.ts";
import { Rain } from "../finale/particles.ts";
import { buildStageSet } from "../finale/stage-set.ts";
import { type HostAppearance, HostCorner } from "../host/host-corner.ts";
import { Baker } from "../ink/baker.ts";
import { InkMaterials } from "../ink/ink-materials.ts";
import {
  type FrameStatistics,
  type Framing,
  InkRenderer,
} from "../ink/ink-renderer.ts";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart } from "../ink/parts.ts";
import { hidePiece, Pieces } from "../minigame/pieces.ts";
import { minigameScale } from "../minigame/sizes.ts";
import {
  createCutout,
  createCylinder,
  type FlatPoint,
} from "../shapes/geometries.ts";
import type { StageScene } from "../stage.ts";
import { ShowCamera } from "./show-camera.ts";
import { buildTurfCrate } from "./turf-crate.ts";

export interface ShowSceneOptions {
  /** By the position in `gang`, in the order of the figures. */
  readonly characters: readonly number[];
  /** How many turfs everybody has bought, in the same order. */
  readonly boughtCounts: readonly number[];
  /** How many more somebody may get. */
  readonly mostGifts: number;
  readonly readMoment: () => StageMoment;
}

const lineScale = 1;
/** How quickly somebody gets to where they belong, as a rate. */
const pace = 14;
/** How long a crate grows below the feet, in seconds. */
const growingSeconds = 0.16;
/** Nobody stacks anything straight in this market. */
const turns = [0.05, -0.04, 0.03, -0.06, 0.045, -0.025];
/** Whoever overtakes comes to the front, and whoever falls back does not. */
const detourDepth = 0.95;
/** Where a turf comes from: right out of the hands of Kresse. */
const giftFrom = new Vector3(-3.6, 4.6, 2.6);

const flake: readonly FlatPoint[] = [
  [-0.1, -0.02],
  [-0.05, 0.035],
  [0.02, 0.02],
  [0.1, 0.045],
  [0.08, -0.03],
  [0, -0.045],
];
const lettuceColors = ["#8fb544", palette.leaf, "#b9cf6a", palette.darkLeaf];

interface Actor {
  readonly figure: Figure;
  readonly act: Act;
  readonly bought: readonly Bone[];
  readonly gifts: readonly Bone[];
  /** Since when each crate is there, in seconds of the show. */
  readonly landedAt: number[];
  /** Where the feet are, which follows the crates below them. */
  feet: number;
}

/**
 * The stage after the last round: everybody stands on a crate for each of their
 * turfs. Only draws what `readStage` says, so it knows nothing in advance.
 */
export class ShowScene implements StageScene {
  isCalm = false;
  readonly #options: ShowSceneOptions;
  readonly #renderer: InkRenderer;
  readonly #materials = new InkMaterials();
  readonly #baker = new Baker();
  readonly #camera = new ShowCamera();
  readonly #actors: readonly Actor[];
  readonly #missiles: Missiles;
  readonly #lettuce: Rain;
  readonly #coins: Rain;
  readonly #mostTurfs: number;
  readonly #shotCenter = new Vector3();
  #corner: HostCorner | undefined;
  #layout: StageLayout;
  #aspect = 16 / 9;
  /** Counts for as long as the scene is there, whatever step is on. */
  #seconds = 0;
  #step: StageMoment["step"] | undefined;
  /** The second in which the winner was named. */
  #actSeconds = 0;

  constructor(
    canvas: HTMLCanvasElement,
    context: WebGL2RenderingContext,
    options: ShowSceneOptions,
  ) {
    this.#options = options;
    this.#renderer = new InkRenderer(canvas, context);
    const { characters, boughtCounts, mostGifts } = options;
    this.#mostTurfs = Math.max(...boughtCounts) + mostGifts;
    this.#layout = this.#layOut();
    const cast = characters.map(characterNameOf);
    const [baker, materials] = [this.#baker, this.#materials];

    const set = new Group();
    buildStageSet(set);
    const [crates, extras, flying] = [new Pieces(), new Pieces(), new Pieces()];
    const shake = (strength: number) => this.#camera.shake(strength);
    this.#actors = cast.map((name, position) =>
      this.#createActor(name, position, { crates, extras, shake }),
    );
    this.#missiles = new Missiles(flying, cast);
    this.#lettuce = new Rain(flying, {
      count: 84,
      shapes: lettuceColors.map((color) => (part) => {
        const leaf = addPart(part, createCutout(flake), cel(color));
        leaf.castShadow = false;
      }),
      seed: 21,
      halfWidth: 6,
      nearZ: 3.4,
      farZ: -2.4,
      top: 7.4,
      speed: 1.5,
      flutter: 0.32,
    });
    this.#coins = new Rain(flying, {
      count: 16,
      shapes: [
        (part) => {
          const coin = createCylinder(0.085, 0.085, 0.028, 12);
          addPart(part, coin, cel(palette.acid));
        },
      ],
      seed: 4,
      halfWidth: 5,
      nearZ: 1.9,
      farZ: 0.95,
      top: 7.4,
      speed: 5,
      flutter: 0,
    });
    this.#lettuce.hide();
    this.#coins.hide();
    this.#missiles.hide();
    const all = [crates, extras, flying];
    for (const pieces of all) pieces.bake(baker, materials);
    this.#renderer.add(
      materials.createGroup(baker.bake(set)),
      ...all.map(({ object }) => object),
      ...this.#actors.map(({ figure }) => figure.object),
    );
    this.advance(0);
  }

  #layOut(): StageLayout {
    const { length } = this.#options.characters;
    return layOutStage(length, this.#mostTurfs, this.#aspect);
  }

  #createActor(
    name: FigureName,
    position: number,
    {
      crates,
      extras,
      shake,
    }: { crates: Pieces; extras: Pieces; shake: (strength: number) => void },
  ): Actor {
    const { characters, boughtCounts, mostGifts } = this.#options;
    const color = colorOf(characters[position] ?? 0);
    const height = this.#layout.crateHeight;
    const createCrates = (count: number, isGift: boolean) =>
      Array.from({ length: count }, () => {
        const crate = crates.add((thing) =>
          buildTurfCrate(thing, { color, height, isGift }),
        );
        hidePiece(crate);
        return crate;
      });
    return {
      figure: createFigure(
        name,
        this.#baker,
        this.#materials,
        minigameScale[name],
      ),
      act: createAct(name, extras, shake),
      bought: createCrates(boughtCounts[position] ?? 0, false),
      gifts: createCrates(mostGifts, true),
      landedAt: [],
      feet: 0,
    };
  }

  /** Builds Kresse, so that nobody has to wait once she wants to talk. */
  inviteHost(): void {
    if (this.#corner) return;
    this.#corner = new HostCorner(this.#baker, this.#materials);
    this.#renderer.add(this.#corner.host.object);
  }

  /** Lets her lean into the picture, or leave it. */
  showHost(appearance: HostAppearance | undefined): void {
    if (appearance) this.inviteHost();
    this.#corner?.show(appearance);
  }

  async prepare(): Promise<void> {
    await this.#renderer.compile(this.#camera.camera);
  }

  resize(width: number, height: number): void {
    this.#aspect = width / height;
    this.#layout = this.#layOut();
    this.#camera.setAspect(this.#aspect);
    const stretch = this.#layout.height / 6.7;
    this.#renderer.resize(width, height, height / stretch);
  }

  advance(seconds: number): boolean {
    const isFirst = this.#step === undefined;
    const moment = this.#options.readMoment();
    this.#seconds += seconds;
    if (moment.step !== this.#step) {
      this.#step = moment.step;
      this.#loadMissiles(moment);
    }
    const before = this.#actSeconds;
    this.#actSeconds =
      moment.step.type === "WINNER_REVEALED" ? moment.seconds : 0;
    moment.actors.forEach((actor, position) =>
      this.#moveActor(position, actor, moment, {
        // Whoever comes late finds everybody in their place.
        seconds: isFirst ? Infinity : seconds,
        actBefore: before,
      }),
    );
    this.#moveGift(moment);
    const figures = this.#actors.map(({ figure }) => figure);
    this.#missiles.show(this.#seconds, seconds, figures);
    if (moment.step.type === "WINNER_REVEALED" && !this.isCalm) {
      this.#lettuce.show(moment.seconds + 0.6);
      this.#coins.show(moment.seconds - 0.4);
    }
    const shot = findShot(moment, this.#layout, this.#aspect);
    this.#shotCenter.set(shot.x, 1.4, 0);
    this.#camera.show(shot, seconds);
    this.#corner?.advance(seconds, this.isCalm, this.#camera.camera);
    return true;
  }

  /** Whoever was hit in an earlier step keeps what is on them. */
  #loadMissiles({ hits, pelted, seconds }: StageMoment): void {
    const longAgo = -10;
    const throwAt = (target: number, landsAt: number): Missile => ({
      kind: target % 3 === 1 ? "EGG" : "TOMATO",
      target,
      number: 0,
      landsAt,
    });
    this.#missiles.load([
      ...pelted.map((figure) => throwAt(figure, longAgo)),
      ...hits.figures.map((figure, index) =>
        throwAt(figure, this.#seconds - seconds + hits.at + index * 0.12),
      ),
    ]);
  }

  #moveActor(
    position: number,
    moment: StageMoment["actors"][number],
    { step, seconds: stepSeconds }: StageMoment,
    { seconds, actBefore }: { seconds: number; actBefore: number },
  ): void {
    const actor = this.#actors[position];
    if (!actor) return;
    const { figure, act, bought, gifts } = actor;
    const count = this.#actors.length;
    const x = placeInLine(moment.slot, count, this.#layout);
    const z = moment.detour * detourDepth;
    const goal = findFeet(moment, this.#layout);
    const isAtOnce = this.isCalm || moment.hop !== undefined;
    actor.feet = isAtOnce
      ? goal
      : MathUtils.damp(actor.feet, goal, pace, seconds);
    figure.position.set(x, actor.feet, z);
    figure.heading = -x * 0.035;
    figure.speed = 0;
    figure.perform(moment.mood);
    figure.advance(
      Number.isFinite(seconds) ? seconds : stepSeconds,
      this.isCalm,
    );
    const standing = [
      ...bought.slice(0, moment.boughtCount),
      ...gifts.slice(0, moment.giftCount),
    ];
    for (const crate of [...bought, ...gifts]) {
      if (!standing.includes(crate)) hidePiece(crate);
    }
    standing.forEach((crate, index) => {
      this.#placeCrate(actor, crate, index, { x, z, seconds });
    });
    actor.landedAt.length = standing.length;
    if (moment.mood === "TRIUMPH" && !this.isCalm) {
      act.show(figure, stepSeconds, Math.min(actBefore, stepSeconds));
    } else if (step.type !== "WINNER_REVEALED") act.hide();
  }

  #placeCrate(
    actor: Actor,
    crate: Bone,
    index: number,
    { x, z, seconds }: { x: number; z: number; seconds: number },
  ): void {
    actor.landedAt[index] ??= Number.isFinite(seconds) ? this.#seconds : -1;
    const age = this.#seconds - actor.landedAt[index];
    const size = this.isCalm ? 1 : Math.min(1, 0.35 + age / growingSeconds);
    crate.position.set(x, (index + 0.5) * this.#layout.crateHeight, z);
    crate.rotation.set(0, turns[index % turns.length] ?? 0, 0);
    crate.scale.set(size, size, size);
  }

  /** The next crate of everybody who gets one, on its way to their feet. */
  #moveGift({ actors, flight }: StageMoment): void {
    if (!flight) return;
    const { crateHeight } = this.#layout;
    for (const position of flight.to) {
      const actor = actors[position];
      const crate = this.#actors[position]?.gifts[actor?.giftCount ?? 0];
      if (!actor || !crate) continue;
      const x = placeInLine(actor.slot, actors.length, this.#layout);
      const y = (actor.boughtCount + actor.giftCount + 0.5) * crateHeight;
      const { share } = flight;
      crate.position.set(
        MathUtils.lerp(giftFrom.x, x, share),
        MathUtils.lerp(giftFrom.y, y, share ** 2) +
          0.7 * Math.sin(Math.PI * share),
        MathUtils.lerp(giftFrom.z, 0, share ** 3),
      );
      const spin = (1 - share) * 7;
      crate.rotation.set(spin * 0.5, spin, spin * 0.3);
      crate.scale.setScalar(MathUtils.lerp(0.5, 1, Math.min(1, share * 3)));
    }
  }

  get #framing(): Framing {
    return {
      center: this.#shotCenter,
      extent: Math.max(8.5, this.#layout.height * 0.9),
      lineScale,
    };
  }

  render(): FrameStatistics {
    this.#renderer.frame(this.#framing);
    return this.#renderer.render(this.#camera.camera);
  }

  dispose(): void {
    this.#materials.dispose();
    this.#renderer.dispose();
  }
}
