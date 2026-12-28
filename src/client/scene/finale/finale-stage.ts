import { type Bone, Group, MathUtils, Vector3 } from "three";
import type { FinaleMoment } from "../../minigames/finale/finale-moment.ts";
import { planMissiles } from "../../minigames/finale/plan.ts";
import type { Team } from "../../minigames/minigame.ts";
import { findTeamLook } from "../../minigames/team-looks.ts";
import { figureDesigns, type FigureName } from "../figures/cast.ts";
import type { Figure } from "../figures/figure.ts";
import { peltedSeconds } from "../figures/finales/finale.ts";
import { Host } from "../host/host.ts";
import type { Baker } from "../ink/baker.ts";
import type { InkMaterials } from "../ink/ink-materials.ts";
import type { Framing } from "../ink/ink-renderer.ts";
import { cel } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addPart, addThing, type Thing } from "../ink/parts.ts";
import { buildCrate } from "../minigame/goods.ts";
import { MinigameCamera } from "../minigame/minigame-camera.ts";
import { hidePiece, Pieces } from "../minigame/pieces.ts";
import { Scarf } from "../minigame/scarf.ts";
import { minigameScale } from "../minigame/sizes.ts";
import {
  createBall,
  createCutout,
  createCylinder,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { type Act, createAct } from "./acts.ts";
import { Missiles } from "./missiles.ts";
import { Rain } from "./particles.ts";
import { crateSize, planStage, type StagePlan } from "./stage-plan.ts";
import { buildStageSet } from "./stage-set.ts";

const { lerp, smoothstep } = MathUtils;

/** From top to bottom, in degrees. */
const fieldOfView = 30;
const framing: Framing = {
  center: new Vector3(0, 1.4, 0),
  extent: 7.5,
  lineScale: 1,
};
/** A row of the largest team on two layers, and a step for the second. */
const mostCrates = 12;

/** Low in front of the winner, who looks even larger from there. */
const lowShot = {
  position: [0.9, 0.7, 6.4],
  target: [0.1, 2.62, 0],
} as const;
/** Everybody, with room for the title above them and for the cards below. */
const wideShot = {
  position: [-0.35, 2.75, 11.5],
  target: [-0.35, 1.94, 0],
} as const;
/** Whoever has the longest row needs the ranking a bit further away. */
const crowdedShift = -0.75;
const crowdedFrom = 5;
/** In seconds, how long it shows nothing but the winner, and how it leaves. */
const lookUpSeconds = 0.75;
const riseSeconds = 1.25;

/** To the right of everybody, however many there are. */
const hostPlace = { x: 4.5, z: -1.25, turn: -0.35, size: 0.72 } as const;
const hostCrates = 1;
/** In seconds. Then she is done with the winner, and enjoys the others. */
const verdictSeconds = 2.2;

/** A flake of lettuce, a bit bent. */
const flake: readonly FlatPoint[] = [
  [-0.1, -0.02],
  [-0.05, 0.035],
  [0.02, 0.02],
  [0.1, 0.045],
  [0.08, -0.03],
  [0, -0.045],
];
const lettuceColors = ["#8fb544", palette.leaf, "#b9cf6a", palette.darkLeaf];

/**
 * Where every minigame ends, wherever it was played: the podium in front of the
 * market hall. It is built together with the game, uses its figures, and is
 * hidden until somebody has won.
 */
export class FinaleStage {
  /** Belongs into the scene. */
  readonly object = new Group();
  readonly camera = new MinigameCamera(fieldOfView);
  readonly framing = framing;

  readonly #figures: readonly Figure[];
  readonly #sizes: readonly number[];
  readonly #crates: readonly Bone[];
  readonly #cabbage: Bone;
  readonly #host: Host;
  readonly #acts: readonly Act[];
  /** By position, for games with teams. */
  readonly #scarves: readonly (Scarf | undefined)[];
  readonly #missiles: Missiles;
  readonly #lettuce: Rain;
  readonly #coins: Rain;
  #show: { moment: FinaleMoment; plan: StagePlan } | undefined;
  #shownAt = 0;
  /** Since when somebody has had a tomato on them. */
  #peltedAt: (number | undefined)[] = [];

  constructor(options: {
    baker: Baker;
    materials: InkMaterials;
    /** Who takes part, in the order of the pawns. */
    cast: readonly FigureName[];
    /** The ones of the game. They only change the place. */
    figures: readonly Figure[];
    /** Even if they had something else on in the game, they get scarves here. */
    teams?: readonly Team[];
  }) {
    const { baker, materials, cast, figures, teams = [] } = options;
    this.#figures = figures;
    this.#sizes = cast.map(
      (name) => figureDesigns[name].size * minigameScale[name],
    );
    const set = new Group();
    buildStageSet(set);
    const isCrowded = figures.length >= crowdedFrom;
    const hostX = hostPlace.x + (isCrowded ? crowdedShift / 2 : 0);
    for (let layer = 0; layer < hostCrates; layer++) {
      const y = (layer + 0.5) * crateSize.height;
      const place = [hostX, y, hostPlace.z] as const;
      buildCrate(addThing(set, place, 0.1 - layer * 0.22), {
        halfWidth: crateSize.width / 2,
        halfDepth: crateSize.depth / 2,
        height: crateSize.height,
      });
    }

    const pieces = new Pieces();
    this.#crates = Array.from({ length: mostCrates }, () =>
      pieces.add((crate) =>
        buildCrate(crate, {
          halfWidth: crateSize.width / 2,
          halfDepth: crateSize.depth / 2,
          height: crateSize.height,
        }),
      ),
    );
    this.#cabbage = pieces.add(buildCabbage);
    const shake = (strength: number) => this.camera.shake(strength);
    this.#acts = cast.map((name) => createAct(name, pieces, shake));
    this.#scarves = cast.map((name, position) => {
      const isMember = ({ positions }: Team) => positions.includes(position);
      const look = findTeamLook(teams.findIndex(isMember));
      return look && new Scarf(pieces, name, look);
    });

    const flying = new Pieces();
    this.#missiles = new Missiles(flying, cast);
    this.#lettuce = new Rain(flying, {
      count: 84,
      shapes: lettuceColors.map((color) => (part) => {
        const leaf = addPart(part, createCutout(flake), cel(color));
        leaf.castShadow = false;
      }),
      seed: 21,
      halfWidth: 5.4,
      nearZ: 3.4,
      farZ: -2.4,
      top: 6.6,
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
      halfWidth: 1.9,
      nearZ: 1.9,
      farZ: 0.95,
      top: 6.6,
      speed: 5,
      flutter: 0,
    });
    for (const one of [pieces, flying]) one.bake(baker, materials);
    this.#host = new Host(baker, materials);
    this.#host.object.position.set(
      hostX,
      hostCrates * crateSize.height,
      hostPlace.z,
    );
    this.#host.object.rotation.y = hostPlace.turn;
    this.#host.object.scale.setScalar(hostPlace.size);
    this.object.add(
      materials.createGroup(baker.bake(set)),
      pieces.object,
      flying.object,
      this.#host.object,
    );
    this.#hideAll();
  }

  /** Whoever is on top. Their name is already in large letters above them. */
  isOnTop(position: number): boolean {
    const { plan, moment } = this.#show ?? {};
    return !plan?.isDraw && (moment?.groups[0]?.includes(position) ?? false);
  }

  /** Whether the stage has something to show at this moment. */
  isOpenAt({ seconds, plan }: FinaleMoment): boolean {
    return seconds >= plan.stageAt;
  }

  /**
   * Has to be called for every frame once it is open.
   * @param elapsed Since the last frame, in seconds.
   */
  advance(moment: FinaleMoment, elapsed: number, isCalm: boolean): void {
    const isFirst = !this.#show;
    const { plan } = (this.#show ??= this.#open(moment));
    const { seconds } = moment;
    const since = seconds - moment.plan.stageAt;
    const before = isFirst ? 0 : this.#shownAt;
    this.#shownAt = since;
    // Whoever only wants to see calm pictures sees how it ends, and that is all.
    const step = isFirst ? since : elapsed;
    const winners = plan.isDraw ? [] : (moment.groups[0] ?? []);
    this.#figures.forEach((figure, position) => {
      this.#moveFigure(figure, position, seconds, plan);
      const isWinner = winners.includes(position);
      figure.perform(isWinner ? "TRIUMPH" : this.#findMood(position, seconds));
      figure.advance(step, isCalm);
      this.#scarves[position]?.wear(figure, since);
      if (isWinner && !isCalm) {
        this.#acts[position]?.show(figure, since, before);
      }
    });
    this.#moveHost(moment, step, plan.isDraw, isCalm);
    this.#missiles.show(seconds, elapsed, this.#figures);
    if (!plan.isDraw && !isCalm) {
      this.#lettuce.show(since + 0.6);
      this.#coins.show(since - 0.4);
    }
    this.#moveCamera(isCalm ? Infinity : since, plan);
    this.camera.advance(elapsed, Infinity);
  }

  /** She does not know who won before everybody else does. */
  #moveHost(
    { seconds, plan: { titleAt, judgedAt } }: FinaleMoment,
    step: number,
    isDraw: boolean,
    isCalm: boolean,
  ): void {
    const isTalking =
      seconds >= judgedAt && seconds < judgedAt + verdictSeconds;
    const isOver = seconds >= judgedAt + verdictSeconds;
    const pose = isDraw
      ? "BORED"
      : isTalking
        ? "TALK"
        : isOver
          ? "LAUGH"
          : seconds >= titleAt
            ? "POINT"
            : "BORED";
    this.#host.perform(pose, isTalking);
    this.#host.advance(step, isCalm);
  }

  /** Puts everything into place that stays there. */
  #open(moment: FinaleMoment) {
    const plan = planStage(moment.groups);
    plan.crates.forEach(({ x, y, z, turn, height }, index) => {
      const crate = this.#crates[index];
      if (!crate) return;
      crate.position.set(x, y + height / 2, z);
      crate.rotation.y = turn;
      crate.scale.set(1, height / crateSize.height, 1);
    });
    if (plan.isDraw) {
      this.#cabbage.position.set(0.02, plan.top.y, -0.6);
      this.#cabbage.scale.setScalar(1);
    }
    const missiles = planMissiles(moment.groups, moment.plan);
    this.#missiles.load(missiles);
    this.#peltedAt = this.#figures.map(
      (_, position) =>
        missiles.find(({ target }) => target === position)?.landsAt,
    );
    this.#figures.forEach((figure, position) => {
      const place = plan.places[position];
      if (!place) return;
      figure.place(new Vector3(place.x, place.y, place.z), place.heading);
      figure.speed = 0;
    });
    return { moment, plan };
  }

  /** Also undoes whatever the game did to somebody, such as flatten them. */
  #moveFigure(
    { object, position: feet }: Figure,
    position: number,
    seconds: number,
    { places }: StagePlan,
  ): void {
    const place = places[position];
    if (!place) return;
    object.visible = true;
    object.scale.setScalar(this.#sizes[position] ?? 1);
    object.rotation.x = 0;
    object.rotation.z = 0;
    feet.set(place.x, place.y, place.z);
    const peltedAt = this.#peltedAt[position] ?? Infinity;
    // Knocks them back a bit, and they come forward again.
    const age = seconds - peltedAt;
    if (age > 0 && age < 1) {
      feet.z -= 0.09 * Math.sin(Math.min(1, age * 2.4) * Math.PI);
    }
  }

  #findMood(position: number, seconds: number): "STAND" | "PELTED" | "SULK" {
    const peltedAt = this.#peltedAt[position];
    if (peltedAt === undefined || seconds < peltedAt) {
      return this.#show?.plan.isDraw ? "SULK" : "STAND";
    }
    return seconds < peltedAt + peltedSeconds ? "PELTED" : "SULK";
  }

  #moveCamera(since: number, { top, isDraw }: StagePlan): void {
    // A whole team needs more room than a single winner.
    const extra = isDraw ? 1.1 : Math.max(0, top.halfWidth - 0.6);
    const share = isDraw
      ? 1
      : smoothstep(since, lookUpSeconds, lookUpSeconds + riseSeconds);
    const at = (key: "position" | "target", axis: 0 | 1 | 2) =>
      lerp(lowShot[key][axis], wideShot[key][axis], share);
    const shift = this.#figures.length >= crowdedFrom ? crowdedShift : 0;
    // Never stands completely still.
    const drift = Math.min(since, 8) * 0.05;
    const nearer = (1 - share) * (Math.min(since, 2) * -0.35 + extra * 1.6);
    this.camera.show({
      position: [
        at("position", 0) + (drift + shift) * share,
        at("position", 1),
        at("position", 2) + nearer,
      ],
      target: [
        at("target", 0) + shift * share,
        at("target", 1),
        at("target", 2),
      ],
    });
  }

  #hideAll(): void {
    this.object.visible = false;
    this.#crates.forEach(hidePiece);
    hidePiece(this.#cabbage);
    this.#acts.forEach((act) => act.hide());
    this.#missiles.hide();
    this.#lettuce.hide();
    this.#coins.hide();
  }
}

/** Has done more than all the others, and that was nothing. */
function buildCabbage(cabbage: Thing): void {
  addPart(cabbage, createBall(0.3, 18, 12), cel("#9dbb4e"), [0, 0.28, 0]);
  for (let leaf = 0; leaf < 6; leaf++) {
    const angle = (leaf / 6) * 2 * Math.PI + 0.3;
    const color = leaf % 2 ? palette.leaf : "#86a840";
    const part = addPart(cabbage, createBall(0.24, 12, 8), cel(color), [
      Math.sin(angle) * 0.2,
      0.17,
      Math.cos(angle) * 0.2,
    ]);
    part.scale.set(1, 0.95, 0.4);
    part.rotation.set(0.5, angle, 0, "YXZ");
  }
}
