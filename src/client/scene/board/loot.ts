import { type Group, MathUtils, Vector3 } from "three";
import { type ItemKind, itemKinds } from "../../../shared/board.ts";
import { type Stage, standingPlaceOn } from "../district-scene.ts";
import type { Cue, Director } from "./director.ts";
import type { Gang } from "./gang.ts";
import { buildItem, buildPuddle } from "./item-props.ts";
import {
  crowbarBlowMs,
  crowbarSwingMs,
  glueFallsMs,
  glueLandsMs,
  gluePoursMs,
  itemShownMs,
  lockDropMs,
  lockFallsMs,
  lockRemovalMs,
  slipMs,
  soapFallsMs,
  soapLandsMs,
} from "./timing.ts";

const { clamp, lerp, smoothstep } = MathUtils;

/** Next to the chest of whoever holds it up, or the name would hide it. */
const held = { x: 0.95, y: 1.25, z: 0.55 };
const heldSize = 1.35;
/** Where a padlock hangs, next to the pole of the flag */
const lockPlace = { x: -0.5, y: 0.35, z: 0.55 };
const lockSize = 1.05;
const dropHeight = 4;
/** In front of whoever stands there, away from flag and padlock */
const soapPlace = { x: 0.5, y: 0.02, z: 0.6 };
const soapSize = 1.45;
const soapDrop = 1.2;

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
  readonly #soaps = new Map<number, Group>();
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
      this.#showSoaps(director, isCalm),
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
    const ageMs = director.ageOf(shown.cue);
    const { startsAt, arrivesAt } = shown.cue;
    // Whatever goes on somewhere else is put away before that.
    const isSentAway =
      event.type === "TURF_LOCKED" ||
      event.type === "GLUE_SPILLED" ||
      event.type === "BET_PLACED" ||
      event.type === "TURFS_TRADED";
    const shownMs = isSentAway
      ? itemShownMs
      : event.type === "SOAP_LAID"
        ? soapFallsMs
        : arrivesAt - startsAt;
    prop.visible = true;
    prop.position.copy(owner);
    prop.position.x += held.x;
    prop.position.y += held.y + 0.07 * Math.sin(this.#seconds * 5);
    prop.position.z += held.z;
    prop.rotation.set(0, 0.35 * Math.sin(this.#seconds * 3), 0);
    // It pops up, and is put away as fast.
    const size =
      smoothstep(ageMs, 0, 200) *
      (1 - smoothstep(ageMs, shownMs - 160, shownMs));
    prop.scale.setScalar(heldSize * (size + 0.25 * Math.sin(size * Math.PI)));
    if (event.type === "GLUE_SPILLED") {
      const victim = gang.positionOf(event.other);
      if (victim && ageMs > glueFallsMs) this.#pour(prop, victim, ageMs);
    }
    if (event.type === "CROWBAR_USED") {
      const swingMs = crowbarBlowMs - crowbarSwingMs;
      const blow = clamp((ageMs - crowbarSwingMs) / swingMs, 0, 1);
      prop.position.x = owner.x + lerp(held.x, -0.1, blow * blow);
      prop.rotation.set(0, 0, 1.5 * blow * blow);
    }
    return true;
  }

  /** The bucket comes down from above, and is empty when it arrives. */
  #pour(prop: Group, victim: Vector3, ageMs: number): void {
    const flight = clamp(
      (ageMs - glueFallsMs) / (glueLandsMs - glueFallsMs),
      0,
      1,
    );
    prop.position.copy(victim);
    prop.position.x += 0.75 * (1 - flight) + 0.55;
    prop.position.y += 2.1 + 2.4 * (1 - flight) * (1 - flight);
    prop.position.z += 0.3;
    prop.rotation.set(0, 0, 2.2 * smoothstep(ageMs, gluePoursMs, glueLandsMs));
    prop.scale.setScalar(
      heldSize * (1 - smoothstep(ageMs, glueLandsMs + 350, glueLandsMs + 600)),
    );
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
          ? smoothstep(
              director.ageOf(spill),
              glueLandsMs - 60,
              glueLandsMs + 400,
            )
          : 1;
      puddle.scale.set(spreading * 1.25, 1, spreading * 1.25);
      if (spill || pull) hasChanged = true;
    }
    return hasChanged;
  }

  /** Falls in front of the feet, and shoots away from below somebody else's. */
  #showSoaps(director: Director, isCalm: boolean): boolean {
    let hasChanged = false;
    for (const pad of director.soaps) {
      if (!this.#soaps.has(pad)) this.#soaps.set(pad, this.#copySoap());
    }
    for (const [pad, soap] of this.#soaps) {
      const cue = isCalm
        ? undefined
        : director.running.find(({ event }) =>
            event.type === "SOAP_LAID" || event.type === "SOAP_SLIPPED"
              ? event.pad === pad
              : false,
          );
      const wasVisible = soap.visible;
      soap.visible = director.soaps.has(pad) || cue !== undefined;
      if (soap.visible !== wasVisible || cue) hasChanged = true;
      if (!soap.visible) continue;
      const { x, y, z } = soapPlace;
      soap.position.copy(standingPlaceOn(pad)).add(this.#place.set(x, y, z));
      soap.rotation.set(0, 0.35, 0);
      soap.scale.setScalar(soapSize);
      if (!cue) continue;
      const ageMs = director.ageOf(cue);
      if (cue.event.type === "SOAP_LAID") {
        const fall = clamp(
          (ageMs - soapFallsMs) / (soapLandsMs - soapFallsMs),
          0,
          1,
        );
        soap.visible = ageMs >= soapFallsMs;
        soap.position.y += soapDrop * (1 - fall * fall);
        soap.rotation.z = (1 - fall) * 2.5;
      } else {
        const flight = clamp(ageMs / slipMs, 0, 1);
        soap.position.x += flight * 2.6;
        soap.position.y += Math.sin(flight * Math.PI) * 1.1;
        soap.rotation.set(0, 0.35 + flight * 9, flight * 3);
        soap.scale.setScalar(soapSize * (1 - flight ** 3));
      }
    }
    return hasChanged;
  }

  #copySoap(): Group {
    const pattern = this.#items.get("SOAP");
    if (!pattern) throw new Error("There is no soap to copy");
    const soap = this.#scene.addCopy(pattern);
    soap.visible = false;
    return soap;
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
            event.type === "TURF_LOCKED" ||
            event.type === "CROWBAR_USED" ||
            event.type === "TURF_BARRED"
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
        const fallenMs = ageMs - lockFallsMs;
        lock.visible = fallenMs >= 0;
        const fall = clamp(fallenMs / lockDropMs, 0, 1);
        lock.position.y += dropHeight * (1 - fall * fall);
        const swing = clamp(1 - (fallenMs - lockDropMs) / 500, 0, 1);
        lock.rotation.z = fall < 1 ? 0 : 0.5 * swing * Math.sin(ageMs / 50);
        // Larger at first, so that nobody overlooks it.
        const pop = 1 - smoothstep(fallenMs, 900, 1300);
        lock.scale.setScalar(lockSize * (1 + 0.7 * pop));
      } else if (cue.event.type === "TURF_BARRED") {
        // Somebody rattles at it in vain.
        const rattle = clamp(1 - ageMs / 900, 0, 1);
        lock.rotation.z = 0.45 * rattle * Math.sin(ageMs / 40);
        lock.scale.setScalar(lockSize * (1 + 0.7 * rattle));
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
    if (event.type === "TURF_LOCKED") shown = { item: "PADLOCK", cue };
    if (event.type === "CROWBAR_USED") shown = { item: "CROWBAR", cue };
    if (event.type === "GLUE_SPILLED") shown = { item: "GLUE", cue };
    if (event.type === "LONG_FINGERS_USED") {
      shown = { item: "LONG_FINGERS", cue };
    }
    if (event.type === "SOAP_LAID") shown = { item: "SOAP", cue };
    if (event.type === "LOADED_DIE_USED") shown = { item: "LOADED_DIE", cue };
    if (
      event.type === "BET_PLACED" ||
      event.type === "BET_WON" ||
      event.type === "BET_LOST"
    ) {
      shown = { item: "BETTING_SLIP", cue };
    }
    if (event.type === "TURFS_TRADED") shown = { item: "MOVING_VAN", cue };
  }
  return shown;
}
