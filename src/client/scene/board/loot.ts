import { type Group, MathUtils, Vector3 } from "three";
import { type ItemKind, itemKinds } from "../../../shared/board.ts";
import { type Stage, standingPlaceOn } from "../district-scene.ts";
import type { Cue, Director } from "./director.ts";
import type { Gang } from "./gang.ts";
import { buildItem, buildPuddle } from "./item-props.ts";
import {
  crowbarBlowMs,
  glueFlightShare,
  lockDropMs,
  lockRemovalMs,
} from "./timing.ts";

const { clamp, lerp, smoothstep } = MathUtils;

/** Next to the chest of whoever holds it up, or the name would hide it. */
const held = { x: 0.95, y: 1.25, z: 0.55 };
const heldSize = 1.35;
/** Where a padlock hangs, next to the pole of the flag */
const lockPlace = { x: -0.5, y: 0.35, z: 0.55 };
const lockSize = 1.05;
const dropHeight = 4;

/** Something that somebody shows around right now */
interface Shown {
  readonly item: ItemKind;
  readonly cue: Cue;
}

/** Items that are held up, thrown and used, and what they leave behind. */
export class Loot {
  readonly #scene: Stage;
  readonly #items = new Map<ItemKind, Group>();
  readonly #puddles: readonly Group[];
  /** By the number of the pad. Only turfs that were ever locked. */
  readonly #locks = new Map<number, Group>();
  readonly #place = new Vector3();
  #seconds = 0;
  #shownItem: ItemKind | undefined;

  constructor(scene: Stage, figureCount: number) {
    this.#scene = scene;
    for (const item of itemKinds) {
      const prop = scene.addProp(buildItem(item));
      prop.visible = false;
      this.#items.set(item, prop);
    }
    const pattern = scene.addProp(buildPuddle());
    pattern.visible = false;
    this.#puddles = Array.from({ length: figureCount }, (_, index) =>
      index === 0 ? pattern : scene.addCopy(pattern),
    );
  }

  /** @returns whether anything looks different than before. */
  advance(
    director: Director,
    gang: Gang,
    seconds: number,
    isCalm: boolean,
  ): boolean {
    this.#seconds += seconds;
    const changes = [
      this.#showItem(director, gang, isCalm),
      this.#showPuddles(director, gang, isCalm),
      this.#showLocks(director, isCalm),
    ];
    return changes.includes(true);
  }

  #showItem(director: Director, gang: Gang, isCalm: boolean): boolean {
    const shown = isCalm ? undefined : findShownItem(director);
    const before = this.#shownItem;
    this.#shownItem = shown?.item;
    if (before !== undefined && before !== shown?.item) {
      const prop = this.#items.get(before);
      if (prop) prop.visible = false;
    }
    if (!shown) return before !== undefined;
    const prop = this.#items.get(shown.item);
    const { event } = shown.cue;
    const owner = "figure" in event && gang.positionOf(event.figure);
    if (!prop || !owner) return true;
    const progress = director.progressOf(shown.cue);
    prop.visible = true;
    prop.position.copy(owner);
    prop.position.x += held.x;
    prop.position.y += held.y + 0.07 * Math.sin(this.#seconds * 5);
    prop.position.z += held.z;
    prop.rotation.set(0, 0.35 * Math.sin(this.#seconds * 3), 0);
    // It pops up, and is put away as fast.
    const size =
      smoothstep(progress, 0, 0.16) * (1 - smoothstep(progress, 0.88, 1));
    prop.scale.setScalar(heldSize * (size + 0.25 * Math.sin(size * Math.PI)));
    if (event.type === "GLUE_SPILLED") {
      const victim = gang.positionOf(event.other);
      if (victim) this.#pour(prop, victim, progress);
    }
    if (event.type === "CROWBAR_USED") {
      const blow = clamp(director.ageOf(shown.cue) / crowbarBlowMs, 0, 1);
      prop.position.x = owner.x + lerp(held.x, -0.1, blow * blow);
      prop.rotation.set(0, 0, 1.5 * blow * blow);
    }
    return true;
  }

  /** The bucket comes down from above, and is empty when it arrives. */
  #pour(prop: Group, victim: Vector3, progress: number): void {
    const flight = clamp(progress / glueFlightShare, 0, 1);
    prop.position.copy(victim);
    prop.position.x += 0.75 * (1 - flight) + 0.55;
    prop.position.y += 2.1 + 2.4 * (1 - flight) * (1 - flight);
    prop.position.z += 0.3;
    prop.rotation.set(0, 0, 2.2 * smoothstep(progress, 0.3, glueFlightShare));
    prop.scale.setScalar(heldSize * (1 - smoothstep(progress, 0.85, 1)));
  }

  #showPuddles(director: Director, gang: Gang, isCalm: boolean): boolean {
    let hasChanged = false;
    for (const [figure, puddle] of this.#puddles.entries()) {
      const spill = director.running.find(
        ({ event }) => event.type === "GLUE_SPILLED" && event.other === figure,
      );
      // It sticks for as long as somebody pulls.
      const pull = director.running.find(
        ({ event }) => event.type === "GLUE_FELT" && event.figure === figure,
      );
      const wasVisible = puddle.visible;
      puddle.visible = director.stuck.has(figure) || pull !== undefined;
      if (puddle.visible !== wasVisible) hasChanged = true;
      const position = gang.positionOf(figure);
      if (!puddle.visible || !position) continue;
      puddle.position.copy(position);
      puddle.position.y += 0.02;
      const spreading =
        spill && !isCalm
          ? smoothstep(director.progressOf(spill), glueFlightShare, 1)
          : 1;
      puddle.scale.set(spreading * 1.25, 1, spreading * 1.25);
      if (spill || pull) hasChanged = true;
    }
    return hasChanged;
  }

  #showLocks(director: Director, isCalm: boolean): boolean {
    let hasChanged = false;
    for (const pad of director.locks.keys()) {
      if (!this.#locks.has(pad)) this.#locks.set(pad, this.#copyLock(pad));
    }
    for (const [pad, lock] of this.#locks) {
      const cue = isCalm
        ? undefined
        : director.running.find(({ event }) =>
            event.type === "TURF_LOCKED" || event.type === "CROWBAR_USED"
              ? event.pad === pad
              : false,
          );
      const wasVisible = lock.visible;
      lock.visible = director.locks.has(pad);
      if (lock.visible !== wasVisible || cue) hasChanged = true;
      if (!lock.visible) continue;
      this.#hang(lock, pad);
      if (!cue) continue;
      const ageMs = director.ageOf(cue);
      if (cue.event.type === "TURF_LOCKED") {
        const fall = clamp(ageMs / lockDropMs, 0, 1);
        lock.position.y += dropHeight * (1 - fall * fall);
        const swing = clamp(1 - (ageMs - lockDropMs) / 500, 0, 1);
        lock.rotation.z = fall < 1 ? 0 : 0.5 * swing * Math.sin(ageMs / 50);
      } else {
        const flight = clamp((ageMs - crowbarBlowMs) / lockRemovalMs, 0, 1);
        lock.position.x -= flight * 1.8;
        lock.position.y += Math.sin(flight * Math.PI) * 1.4;
        lock.rotation.z = flight * 7;
        lock.scale.setScalar(lockSize * (1 - flight * flight));
      }
    }
    return hasChanged;
  }

  #copyLock(pad: number): Group {
    const pattern = this.#items.get("PADLOCK");
    if (!pattern) throw new Error("There is no padlock to copy");
    const lock = this.#scene.addCopy(pattern);
    lock.visible = false;
    this.#hang(lock, pad);
    return lock;
  }

  #hang(lock: Group, pad: number): void {
    const { x, y, z } = lockPlace;
    lock.position.copy(standingPlaceOn(pad)).add(this.#place.set(x, y, z));
    lock.rotation.set(0, 0.2, 0);
    lock.scale.setScalar(lockSize);
  }
}

function findShownItem({ running }: Director): Shown | undefined {
  let shown: Shown | undefined;
  for (const cue of running) {
    const { event } = cue;
    if (event.type === "ITEM_BOUGHT") shown = { item: event.item, cue };
    if (event.type === "THIRD_DIE_USED") shown = { item: "THIRD_DIE", cue };
    if (event.type === "CROWBAR_USED") shown = { item: "CROWBAR", cue };
    if (event.type === "GLUE_SPILLED") shown = { item: "GLUE", cue };
  }
  return shown;
}
