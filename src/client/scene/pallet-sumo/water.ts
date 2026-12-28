import { type Bone, type Object3D, Vector3 } from "three";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBall,
  createCutout,
  createPanel,
  createRing,
  type FlatPoint,
} from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";
import { quayZ, waterY } from "./measures.ts";

const foam = "#cfe6dc";

export function buildBasin(harbor: Object3D): void {
  const water = createPanel(70, 40);
  layDown(addPart(harbor, water, cel("#1d5468"), [0, waterY, quayZ + 20]));
  // The lamps of the quay, broken up by the waves.
  const { between } = createRandom(12);
  for (const x of [-7.6, 8.4]) {
    for (let row = 0; row < 9; row++) {
      const width = between(0.5, 1.3) * (1 - row * 0.06);
      const paint = flat(palette.lampLight, { opacity: 0.55 });
      const place = [
        x + between(-0.3, 0.3),
        waterY + 0.01,
        quayZ + 1 + row * 0.62,
      ] as const;
      layDown(addDecal(harbor, createPanel(width, 0.13), paint, place));
    }
  }
}

const waveCount = 34;

/** Short strokes that come and go, as if somebody had drawn the water. */
export class Waves {
  readonly #waves: { joint: Bone; x: number; z: number; beat: number }[];

  constructor(pieces: Pieces) {
    const { between, pick } = createRandom(8);
    this.#waves = Array.from({ length: waveCount }, (_, wave) => {
      const length = between(0.5, 1.5);
      const color = pick(["#3d8296", "#2f6f84", "#133d4f"]);
      const joint = pieces.add((piece) => {
        const paint = flat(color, { isPulledForward: true });
        const stroke: FlatPoint[] = [
          [-length / 2, 0],
          [0, 0.05],
          [length / 2, 0],
          [0, -0.035],
        ];
        layDown(addDecal(piece, createCutout(stroke), paint));
      });
      return {
        joint,
        x: ((wave % 9) - 4) * 3 + between(-1.3, 1.3),
        z: -6.5 + Math.floor(wave / 9) * 4 + between(-1.6, 1.6),
        beat: between(0, 6),
      };
    });
  }

  show(seconds: number, isCalm: boolean): void {
    for (const { joint, x, z, beat } of this.#waves) {
      const time = isCalm ? 0 : seconds;
      joint.position.set(
        x + Math.sin(time * 0.5 + beat) * 0.5,
        waterY + 0.012,
        z,
      );
      joint.scale.set(0.6 + 0.4 * Math.sin(time * 1.1 + beat), 1, 1);
    }
  }
}

const splashCount = 4;
const dropCount = 11;
const splashSeconds = 0.95;
const gravity = 13;

interface Splash {
  readonly rings: readonly Bone[];
  readonly drops: readonly { joint: Bone; speed: Vector3 }[];
  readonly place: Vector3;
  size: number;
  age: number;
}

/** Whatever falls into the basin leaves rings and throws drops. */
export class Splashes {
  readonly #splashes: readonly Splash[];
  #next = 0;

  constructor(pieces: Pieces) {
    const { between } = createRandom(77);
    this.#splashes = Array.from({ length: splashCount }, () => ({
      rings: [0, 1].map(() =>
        pieces.add((piece) => {
          const paint = flat(foam, { isPulledForward: true });
          const ring = createRing(1, 0.07, 4, 28);
          layDown(addDecal(piece, ring, paint)).scale.z = 0.1;
        }),
      ),
      drops: Array.from({ length: dropCount }, (_, drop) => {
        const joint = pieces.add((piece) => {
          const paint = cel(drop % 3 ? "#7fc3d0" : foam);
          const ball = createBall(between(0.05, 0.12), 8, 6);
          addPart(piece, ball, paint).scale.y = 1.7;
        });
        const angle = (drop / dropCount) * 2 * Math.PI + between(-0.2, 0.2);
        const reach = between(0.7, 2.1);
        const speed = new Vector3(
          Math.cos(angle) * reach,
          between(4, 6.8),
          // Not into the camera, where every drop would be as large as a head.
          Math.sin(angle) * reach * 0.4 - 0.4,
        );
        return { joint, speed };
      }),
      place: new Vector3(),
      size: 1,
      age: Infinity,
    }));
  }

  /** If there are not enough, the oldest one begins again. */
  start(x: number, z: number, size: number): void {
    const splash = this.#splashes[this.#next];
    this.#next = (this.#next + 1) % splashCount;
    if (!splash) return;
    splash.place.set(x, waterY + 0.02, z);
    splash.size = size;
    splash.age = 0;
  }

  advance(seconds: number): void {
    for (const splash of this.#splashes) {
      splash.age += seconds;
      showSplash(splash);
    }
  }
}

function showSplash({ rings, drops, place, size, age }: Splash): void {
  const share = age / splashSeconds;
  rings.forEach((ring, index) => {
    const progress = share * 1.1 - index * 0.28;
    if (progress <= 0 || progress >= 1) return hidePiece(ring);
    ring.position.copy(place);
    const radius = size * (0.35 + 1.2 * Math.sqrt(progress));
    ring.scale.set(radius, 1, radius * 0.8);
  });
  for (const { joint, speed } of drops) {
    joint.position.copy(place).addScaledVector(speed, age * size);
    joint.position.y -= (gravity / 2) * age * age;
    if (share >= 1.4 || joint.position.y < place.y) hidePiece(joint);
    else joint.scale.setScalar(size * (1 - 0.35 * share));
  }
}
