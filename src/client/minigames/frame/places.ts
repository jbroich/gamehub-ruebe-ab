import type { ScreenPlace } from "../../scene/minigame/minigame-camera.ts";
import type { ScenePlace } from "../minigame.ts";

/**
 * Where something of the game appears in the picture: from 0, left and top, to 1,
 * right and bottom. Undefined if it is not in the picture.
 */
export type FindScreenPlace = (place: ScenePlace) => ScreenPlace | undefined;

/**
 * Knows where everybody and everything is to be seen, no matter whether that is
 * the scene or the flat picture. Whatever flies above both starts from here.
 */
export class Places {
  /** Is replaced by whoever draws the picture. */
  find: FindScreenPlace = () => undefined;
  readonly #heads: ScreenPlace[] = [];

  /** Is called for every frame, for everybody who can be seen. */
  putHead(position: number, { x, y }: ScreenPlace): void {
    const head = (this.#heads[position] ??= { x, y });
    head.x = x;
    head.y = y;
  }

  /** Right above somebody's head, or where that was before they were gone. */
  headOf(position: number): ScreenPlace | undefined {
    return this.#heads[position];
  }
}
