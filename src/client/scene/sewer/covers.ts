import { type Bone, MathUtils } from "three";
import { hasFallen, type Pawn } from "../../../shared/movement.ts";
import { colorOf } from "../../characters.ts";
import { cel, flat } from "../ink/paint.ts";
import { palette } from "../ink/palette.ts";
import { addDecal, addPart, layDown, type Thing } from "../ink/parts.ts";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import {
  createBlock,
  createCutout,
  createCylinder,
  createRing,
} from "../shapes/geometries.ts";
import { waterY } from "./measures.ts";

const radius = 0.66;
const thickness = 0.1;
/** The boots stand on top of the cover, everything below is under water. */
const coverY = -thickness / 2;

/** How far a cover tilts when somebody steers at full speed. */
const steeringTilt = 0.05;
const jumpTilt = 0.32;

/** A manhole cover below everybody, and the wave it leaves behind. */
export class Covers {
  readonly #covers: readonly Bone[];
  readonly #waves: readonly Bone[];

  /** @param characters Who of the gang rides on it, in the order of the pawns. */
  constructor(pieces: Pieces, characters: readonly number[]) {
    this.#covers = characters.map((character) =>
      pieces.add((piece) => buildCover(piece, colorOf(character))),
    );
    this.#waves = characters.map(() => pieces.add(buildWave));
  }

  show(pawns: readonly Pawn[], step: number, isCalm: boolean): void {
    pawns.forEach((pawn, position) => {
      const cover = this.#covers[position];
      const wave = this.#waves[position];
      // Whoever is out loses the cover, see `lose`.
      if (!cover || !wave || hasFallen(pawn)) {
        if (wave) hidePiece(wave);
        return;
      }
      const rocking = isCalm ? 0 : Math.sin(step * 0.33 + position * 2) * 0.025;
      cover.position.set(pawn.x, coverY + pawn.y, pawn.z);
      cover.rotation.set(
        rocking + (pawn.y > 0 ? jumpTilt : 0),
        0,
        -pawn.velocityX * steeringTilt + rocking,
      );
      cover.scale.setScalar(1);
      const isInAir = pawn.y > 0.12;
      wave.position.set(pawn.x, waterY + 0.03, pawn.z);
      const beat = isCalm ? 0 : 0.12 * Math.sin(step * 0.9 + position);
      wave.scale.setScalar(isInAir || step === 0 ? 0 : 1 + beat);
      wave.rotation.y = MathUtils.clamp(-pawn.velocityX * 0.08, -0.4, 0.4);
    });
  }

  /** Flies on without its rider. */
  lose(position: number, pawn: Pawn, seconds: number, speed: number): void {
    const cover = this.#covers[position];
    if (!cover) return;
    if (seconds > 1.6) return hidePiece(cover);
    cover.scale.setScalar(1);
    cover.position.set(
      pawn.x + seconds * 0.8,
      Math.max(-1, 5 * seconds - 7 * seconds ** 2),
      pawn.z + seconds * speed * 0.55,
    );
    cover.rotation.set(seconds * 9, 0, seconds * 5);
  }
}

function buildCover(cover: Thing, color: string): void {
  const disc = createCylinder(radius, radius * 0.97, thickness, 30);
  addPart(cover, disc, cel(palette.slate));
  const rim = createRing(radius - 0.06, 0.05, 6, 30);
  addPart(cover, layDownRing(rim), cel(color), [0, thickness / 2, 0]);
  for (let row = -1; row <= 1; row++) {
    for (let column = -1; column <= 1; column++) {
      const knob = createBlock(0.2, 0.03, 0.2);
      addPart(cover, knob, cel(palette.iron), [
        column * 0.28,
        thickness / 2 + 0.01,
        row * 0.28,
      ]);
    }
  }
}

function layDownRing(ring: ReturnType<typeof createRing>) {
  return ring.rotateX(Math.PI / 2);
}

/** Two arms of foam that drift apart behind the cover. */
function buildWave(wave: Thing): void {
  const foam = flat(palette.bone, { isPulledForward: true });
  const light = flat("#9fd05a", { isPulledForward: true });
  for (const side of [-1, 1]) {
    const arm = createCutout([
      [side * 0.62, 0.3],
      [side * 0.72, 0.26],
      [side * 0.8, -0.4],
      [side * 1.02, -1.35],
      [side * 0.74, -0.7],
    ]);
    layDown(addDecal(wave, arm, foam, [0, 0.01, 0]));
    const line = createCutout([
      [side * 0.3 - 0.03, -0.74],
      [side * 0.3 + 0.03, -0.74],
      [side * 0.34, -1.5],
    ]);
    layDown(addDecal(wave, line, light, [0, 0.01, 0]));
  }
}
