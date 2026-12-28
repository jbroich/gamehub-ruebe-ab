import { type Group, MathUtils, Vector3 } from "three";
import { district } from "../../../shared/map.ts";
import { type Stage, standingPlaceOn } from "../district-scene.ts";
import type { Figure } from "../figures/figure.ts";
import { buildHandCart } from "./item-props.ts";

const { smoothstep } = MathUtils;

/** Above the ground, so that nobody stands in the plate */
const plateHeight = 0.15;
const bumpHeight = 0.09;
const bumpsPerPad = 1.5;
/** On the way it is that much larger than on the counter. */
const size = 1.15;

/** The pads somebody passes on the shortest way, including both ends. */
export function findRoute(from: number, to: number): number[] {
  const previous = new Map<number, number>();
  const waiting = [from];
  for (const pad of waiting) {
    if (pad === to) break;
    for (const way of district[pad]?.next ?? []) {
      if (way.to === from || previous.has(way.to)) continue;
      previous.set(way.to, pad);
      waiting.push(way.to);
    }
  }
  const route = [to];
  while (route[0] !== from) {
    const before = previous.get(route[0] ?? from);
    if (before === undefined) return [from, to];
    route.unshift(before);
  }
  return route;
}

/** The hand cart that somebody bought. It takes the way everybody walks. */
export class Cart {
  readonly #object: Group;
  readonly #from = new Vector3();
  readonly #to = new Vector3();
  /** The way of the last ride, as looking for it takes a while. */
  #ride: { from: number; to: number; route: readonly number[] } | undefined;

  constructor(scene: Stage) {
    this.#object = scene.addProp(buildHandCart());
    this.#object.visible = false;
  }

  /** @returns whether it was still there. */
  rest(): boolean {
    const wasVisible = this.#object.visible;
    this.#object.visible = false;
    return wasVisible;
  }

  /** @param start Where the figure stood on its pad */
  carry(
    figure: Figure,
    progress: number,
    { from, to }: { from: number; to: number },
    start: Vector3,
    end: Vector3,
  ): void {
    if (this.#ride?.from !== from || this.#ride.to !== to) {
      this.#ride = { from, to, route: findRoute(from, to) };
    }
    const { route } = this.#ride;
    const legCount = route.length - 1;
    const way = smoothstep(progress, 0.06, 0.94) * legCount;
    const leg = Math.min(legCount - 1, Math.floor(way));
    const share = way - leg;
    this.#from.copy(leg === 0 ? start : standingPlaceOn(route[leg] ?? from));
    this.#to.copy(
      leg === legCount - 1 ? end : standingPlaceOn(route[leg + 1] ?? to),
    );
    const { position } = this.#object;
    position.lerpVectors(this.#from, this.#to, share);
    const bump = Math.abs(Math.sin(way * bumpsPerPad * Math.PI)) * bumpHeight;
    position.y += bump;
    const [x, z] = [this.#to.x - this.#from.x, this.#to.z - this.#from.z];
    this.#object.visible = progress < 1;
    this.#object.rotation.set(0, Math.atan2(-z, x), bump * 1.2);
    this.#object.scale.setScalar(size);
    figure.position.copy(position);
    figure.position.y += plateHeight;
    // Nobody turns their back on the audience, not even on wheels.
    figure.heading = Math.sign(x || 1) * 0.7;
    figure.perform("FALL");
  }
}
