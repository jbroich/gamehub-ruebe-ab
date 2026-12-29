import { type Bone, Vector3 } from "three";
import { iceRamp, type IceRamp } from "../../../shared/minigames/ice-ramp.ts";
import { readTray, wayOf } from "../../../shared/minigames/tray-ride.ts";
import type { Pawn } from "../../../shared/movement.ts";
import { cardboard } from "../district/market-goods.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown } from "../ink/parts.ts";
import type { Pieces } from "../minigame/pieces.ts";
import { createBox, createPanel } from "../shapes/geometries.ts";
import { createRandom } from "../shapes/random.ts";

const gravity = 17;
/** From the middle of a tray, that is how much of the pile flies away. */
const reach = { aside: 1.35, ahead: 1.1 };

interface Box {
  readonly joint: Bone;
  readonly size: number;
  readonly home: Vector3;
  readonly turn: number;
  readonly speed: Vector3;
  readonly spin: Vector3;
  /** In seconds since somebody hit it, or nothing if nobody did. */
  age: number | undefined;
  hasLanded: boolean;
}

/** Empty boxes at the bottom, which is the only brake there is. */
export class BoxPile {
  readonly #boxes: readonly Box[] = [];

  constructor(pieces: Pieces, ramp: IceRamp) {
    const { between, pick } = createRandom(91);
    const boxes: Box[] = [];
    const across = ramp.halfWidth > 5 ? 9 : 7;
    const wide = (2 * ramp.halfWidth) / across;
    for (const [row, floors] of [2, 3, 2].entries()) {
      for (let floor = 0; floor < floors; floor++) {
        for (let place = 0; place < across - (floor % 2); place++) {
          const size = wide * between(0.76, 0.9);
          const x =
            (place - (across - 1 - (floor % 2)) / 2) * wide +
            between(-0.1, 0.1);
          const way = iceRamp.length + iceRamp.runOut + 0.7 + row * 1.35;
          const y = floor * wide * 0.8 + (size * 0.82) / 2;
          boxes.push({
            joint: pieces.add((box) => {
              const color = pick([...cardboard, "#a3764a"]);
              const height = size * 0.82;
              const body = createBox(size, height, size, 0.03);
              addPart(box, body, cel(color));
              const tape = createPanel(size * 0.2, size * 0.98);
              const lid = [0, height / 2 + 0.004, 0] as const;
              layDown(addDecal(box, tape, flat(palette.sand), lid));
              const label = createPanel(size * 0.34, size * 0.26);
              const front = [size * 0.18, 0, size / 2 + 0.004] as const;
              addDecal(box, label, flat(palette.bone), front);
            }),
            size,
            home: new Vector3(x, y, -way + between(-0.12, 0.12)),
            turn: between(-0.16, 0.16),
            speed: new Vector3(
              between(-1.6, 1.6),
              between(4.4, 7.2) + floor * 0.9,
              between(-3.4, 1.2),
            ),
            spin: new Vector3(between(-6, 6), between(-4, 4), between(-6, 6)),
            age: undefined,
            hasLanded: false,
          });
        }
      }
    }
    this.#boxes = boxes;
  }

  show(pawns: readonly Pawn[], seconds: number): void {
    const trays = pawns.filter((pawn) => readTray(pawn).place > 0);
    for (const box of this.#boxes) {
      const { home, joint, turn } = box;
      if (box.age === undefined) {
        const tray = trays.find(
          (pawn) =>
            wayOf(pawn) > -home.z - reach.ahead &&
            Math.abs(pawn.x - home.x) < reach.aside,
        );
        if (!tray) {
          joint.position.copy(home);
          joint.rotation.set(0, turn, 0);
          continue;
        }
        box.age = 0;
        // Away from whoever comes through.
        box.speed.x += 2.2 * Math.sign(home.x - tray.x);
      }
      if (box.hasLanded) continue;
      box.age += seconds;
      const { age, speed, spin, size } = box;
      const x = home.x + speed.x * age;
      const z = home.z + speed.z * age;
      const y = home.y + speed.y * age - (gravity / 2) * age * age;
      const ground = size * 0.41;
      box.hasLanded = y <= ground && age > 0.2;
      joint.position.set(x, Math.max(ground, y), z);
      // It comes to rest on one of its sides, not on an edge.
      if (box.hasLanded) joint.rotation.set(0, turn + spin.y * age, 0);
      else joint.rotation.set(spin.x * age, turn + spin.y * age, spin.z * age);
    }
  }
}
