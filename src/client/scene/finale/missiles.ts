import { type Bone, Euler, Matrix4, Quaternion, Vector3 } from "three";
import { type Missile, missileSeconds } from "../../minigames/finale/plan.ts";
import { Body } from "../figures/body.ts";
import { figureDesigns, type FigureName } from "../figures/cast.ts";
import type { Figure } from "../figures/figure.ts";
import { placeOn } from "../figures/wear.ts";
import { cel, flat } from "../ink/paint.ts";
import { addDecal, addPart, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createCone,
  createCutout,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { Bursts } from "./particles.ts";

const tomatoColor = "#d3281c";
const juiceColor = "#a81c14";
const eggColor = "#f3ead4";
const yolkColor = "#f5b51c";

/** More than anybody ever gets. */
const mostOfAKind = 9;
const mostHits = 3;

type SplatSpot = readonly [x: number, height: number, size: number];

/**
 * Where it hits, in the coordinates of the design. Never in the middle of a
 * face, because that is what everybody wants to see now.
 */
const spots: Readonly<Record<FigureName, readonly SplatSpot[]>> = {
  KNARZ: [
    [0.42, 1.78, 0.3],
    [-0.62, 1.06, 0.26],
    [0.5, 0.86, 0.24],
  ],
  ZUNDER: [
    [-0.06, 1.5, 0.24],
    [0.3, 2.56, 0.2],
    [0.05, 1.12, 0.19],
  ],
  BARON: [
    [0.06, 1.42, 0.27],
    [-0.26, 2.52, 0.18],
    [0.2, 1.05, 0.22],
  ],
  SPLITTER: [
    [-0.02, 1.62, 0.21],
    [0.16, 2.74, 0.17],
    [0.04, 1.3, 0.18],
  ],
  LOCKE: [
    [0.1, 0.92, 0.22],
    [-0.28, 1.28, 0.16],
    [-0.12, 0.62, 0.18],
  ],
  KOLBEN: [
    [0.12, 1.5, 0.25],
    [-0.24, 2.6, 0.2],
    [-0.05, 1.16, 0.2],
  ],
};

/** A blot with drops that run down. */
function createBlot(seed: number, drip: number): FlatPoint[] {
  const { between } = createRandom(seed);
  const corners = 22;
  return Array.from({ length: corners }, (_, corner) => {
    const angle = (corner / corners) * 2 * Math.PI;
    const reach = corner % 2 ? between(0.55, 0.7) : between(0.8, 1.12);
    const [x, y] = [Math.cos(angle) * reach, Math.sin(angle) * reach];
    // Below, it runs.
    const isBelow = y < -0.5 && corner % 2 === 0;
    return [x, isBelow ? y - between(0.2, drip) : y] as const;
  });
}

function buildTomato(tomato: Thing): void {
  addPart(tomato, createBall(0.13, 14, 10), cel(tomatoColor)).scale.y = 0.86;
  for (let leaf = 0; leaf < 5; leaf++) {
    const angle = (leaf / 5) * 2 * Math.PI;
    const part = addPart(tomato, createCone(0.025, 0.1, 4), cel("#4c7a28"), [
      Math.sin(angle) * 0.045,
      0.108,
      Math.cos(angle) * 0.045,
    ]);
    part.rotation.set(Math.cos(angle) * 1.35, 0, -Math.sin(angle) * 1.35);
  }
}

function buildEgg(egg: Thing): void {
  addPart(egg, createBall(0.085, 14, 10), cel(eggColor)).scale.y = 1.3;
}

function buildTomatoSplat(splat: Thing, seed: number): void {
  const blot = createCutout(createBlot(seed, 0.75));
  addPart(splat, blot, cel(tomatoColor));
  const flesh = createCutout(createBlot(seed + 3, 0.1));
  addDecal(splat, flesh, flat(juiceColor), [0.03, 0.02, 0.03]).scale.setScalar(
    0.55,
  );
  for (const [x, y] of [
    [0.16, 0.2],
    [-0.2, 0.12],
    [0.05, -0.2],
    [-0.1, 0.32],
  ] as const) {
    addDecal(splat, createCutout(seedShape), flat("#f2c14a"), [x, y, 0.05]);
  }
}

const seedShape: readonly FlatPoint[] = [
  [0, 0.08],
  [0.04, 0],
  [0, -0.05],
  [-0.04, 0],
];

function buildEggSplat(splat: Thing, seed: number): void {
  addPart(splat, createCutout(createBlot(seed, 0.95)), cel(eggColor));
  const yolk = addPart(
    splat,
    createBall(0.34, 16, 10),
    cel(yolkColor),
    [0.05, 0.05, 0.02],
  );
  yolk.scale.z = 0.35;
}

interface Splat {
  readonly joint: Bone;
  /** In the coordinates of the design of whoever wears it. */
  readonly rest: Matrix4;
}

/** The way of a missile, and what is left of it afterwards. */
interface Flight {
  readonly missile: Missile;
  readonly joint: Bone;
  readonly splat: Splat;
  readonly from: Vector3;
  hasLanded: boolean;
}

const arcHeight = 0.5;
const matrix = new Matrix4();
const place = new Vector3();
const turn = new Quaternion();
const size = new Vector3();
const lean = new Euler();

/** Tomatoes and eggs from the audience, for whoever did not win. */
export class Missiles {
  readonly #cast: readonly FigureName[];
  readonly #loose: Readonly<Record<Missile["kind"], readonly Bone[]>>;
  readonly #stuck: Readonly<Record<Missile["kind"], readonly Bone[]>>;
  readonly #splashes: Readonly<Record<Missile["kind"], Bursts>>;
  #flights: Flight[] = [];

  constructor(pieces: Pieces, cast: readonly FigureName[]) {
    this.#cast = cast;
    const createAll = (build: (thing: Thing, index: number) => void) =>
      Array.from({ length: mostOfAKind }, (_, index) => {
        const joint = pieces.add((thing) => build(thing, index));
        hidePiece(joint);
        return joint;
      });
    this.#loose = {
      TOMATO: createAll(buildTomato),
      EGG: createAll(buildEgg),
    };
    this.#stuck = {
      TOMATO: createAll((splat, index) => buildTomatoSplat(splat, index + 1)),
      EGG: createAll((splat, index) => buildEggSplat(splat, index + 21)),
    };
    const createSplash = (color: string, seed: number) =>
      new Bursts(pieces, {
        count: 22,
        shapes: [0.035, 0.05, 0.028].map((radius) => (drop) => {
          addPart(drop, createBall(radius, 7, 5), cel(color));
        }),
        gravity: 14,
        seconds: 0.7,
        seed,
      });
    this.#splashes = {
      TOMATO: createSplash(tomatoColor, 31),
      EGG: createSplash(yolkColor, 47),
    };
  }

  /** Has to be called once it is decided who gets how much. */
  load(missiles: readonly Missile[]): void {
    this.hide();
    const used = { TOMATO: 0, EGG: 0 };
    const { between } = createRandom(11);
    this.#flights = missiles.flatMap((missile): Flight[] => {
      const { kind, target, number } = missile;
      const index = used[kind]++;
      const [joint, stuck] = [
        this.#loose[kind][index],
        this.#stuck[kind][index],
      ];
      const name = this.#cast[target];
      if (!joint || !stuck || !name || number >= mostHits) return [];
      return [
        {
          missile,
          joint,
          splat: { joint: stuck, rest: findRest(name, number, between(-1, 1)) },
          // From below the lower edge of the picture, on both sides of it.
          from: new Vector3(between(-3.4, 3.4), -0.5, between(7.5, 9)),
          hasLanded: false,
        },
      ];
    });
  }

  /** @param seconds Since the game was decided. */
  show(seconds: number, elapsed: number, figures: readonly Figure[]): void {
    for (const flight of this.#flights) {
      const { missile, joint, splat, from } = flight;
      const figure = figures[missile.target];
      const start = missile.landsAt - missileSeconds;
      if (!figure || seconds < start) continue;
      placeOn(figure, "chest", matrix).multiply(splat.rest);
      matrix.decompose(place, turn, size);
      const share = (seconds - start) / missileSeconds;
      if (share < 1) {
        joint.position.lerpVectors(from, place, share);
        joint.position.y += 4 * arcHeight * share * (1 - share);
        joint.rotation.set(share * 9, share * 5, 0);
        joint.scale.setScalar(1);
        continue;
      }
      if (!flight.hasLanded) {
        flight.hasLanded = true;
        hidePiece(joint);
        // Whoever comes late does not see what flew around before.
        if (share < 1.5) {
          this.#splashes[missile.kind].burst(place, {
            count: 9,
            spread: 1.7,
            rise: 2.4,
            drift: [0, 0, 1.2],
          });
        }
      }
      splat.joint.position.copy(place);
      splat.joint.quaternion.copy(turn);
      // Hits, spreads, and settles.
      const age = seconds - missile.landsAt;
      const spread = 1 + 0.55 * Math.exp(-age * 14);
      splat.joint.scale.set(size.x * spread, size.y * spread, size.z);
    }
    this.#splashes.TOMATO.advance(elapsed);
    this.#splashes.EGG.advance(elapsed);
  }

  hide(): void {
    this.#flights = [];
    for (const joints of [this.#loose, this.#stuck]) {
      for (const joint of [...joints.TOMATO, ...joints.EGG]) hidePiece(joint);
    }
    this.#splashes.TOMATO.hide();
    this.#splashes.EGG.hide();
  }
}

/** Right in front of the body, and turned to where its surface looks. */
function findRest(name: FigureName, number: number, tilt: number): Matrix4 {
  const [x, height, reach] = spots[name][number] ?? [0, 1.2, 0.2];
  const body = new Body(figureDesigns[name].body);
  const front = body.frontAt(x, height, 0.05);
  const left = body.frontAt(x - 0.05, height, 0.05);
  const right = body.frontAt(x + 0.05, height, 0.05);
  const heading = Math.atan2(left.z - right.z, right.x - left.x);
  const above = body.frontAt(x, height + 0.08, 0.05);
  const below = body.frontAt(x, height - 0.08, 0.05);
  const pitch = Math.atan2(above.z - below.z, above.y - below.y);
  return new Matrix4().compose(
    front,
    new Quaternion().setFromEuler(lean.set(-pitch, heading, tilt * 0.4, "YXZ")),
    new Vector3().setScalar(reach),
  );
}
