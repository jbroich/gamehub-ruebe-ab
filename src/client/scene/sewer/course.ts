import type { Object3D } from "three";
import type { Canal } from "../../../shared/minigames/sewer.ts";

/**
 * Around the figures, the canal is drawn straight, because the rules know no
 * bends. It only starts to turn this far ahead of them.
 */
export const straightAhead = 7;
/** In meters, for the sharpest bend. */
const smallestRadius = 46;
const linkLength = 2;

/**
 * Where the canal leads from here on. The rules know everything by how far it is
 * ahead, and this turns it into places in the scene.
 */
export class Course {
  readonly #canal: Canal;
  /** The middle of the canal, once for every link. */
  readonly #xs: Float64Array;
  readonly #zs: Float64Array;
  /** Where it leads there. At 0, straight on, and positive to the right. */
  readonly #angles: Float64Array;

  /** @param length How far ahead anything will ever be placed. */
  constructor(canal: Canal, length: number) {
    this.#canal = canal;
    const count = Math.ceil((length - straightAhead) / linkLength) + 2;
    this.#xs = new Float64Array(count);
    this.#zs = new Float64Array(count);
    this.#angles = new Float64Array(count);
  }

  /** Looks ahead from where the ride is now. */
  follow(distance: number): void {
    let x = 0;
    let z = -straightAhead;
    let angle = 0;
    for (let link = 0; link < this.#xs.length; link++) {
      this.#xs[link] = x;
      this.#zs[link] = z;
      this.#angles[link] = angle;
      const ahead = straightAhead + (link + 0.5) * linkLength;
      const turn = this.#canal.bendAt(distance + ahead) / smallestRadius;
      const middle = angle + (turn * linkLength) / 2;
      x += Math.sin(middle) * linkLength;
      z -= Math.cos(middle) * linkLength;
      angle += turn * linkLength;
    }
  }

  /**
   * Puts something into the canal.
   * @param x From the middle to the right.
   * @param ahead Compared to the middle row of figures.
   */
  place(object: Object3D, x: number, y: number, ahead: number): void {
    if (ahead <= straightAhead) {
      object.position.set(x, y, -ahead);
      object.rotation.set(0, 0, 0);
      return;
    }
    const link = (ahead - straightAhead) / linkLength;
    const from = Math.min(Math.floor(link), this.#xs.length - 2);
    const share = link - from;
    const read = (values: Float64Array) => {
      const start = values[from] ?? 0;
      return start + ((values[from + 1] ?? start) - start) * share;
    };
    const angle = read(this.#angles);
    object.position.set(
      read(this.#xs) + Math.cos(angle) * x,
      y,
      read(this.#zs) + Math.sin(angle) * x,
    );
    object.rotation.set(0, -angle, 0);
  }
}
