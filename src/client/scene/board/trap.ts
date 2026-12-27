import { type Group, MathUtils, Vector3 } from "three";
import { district } from "../../../shared/map.ts";
import { standingPlaceOn } from "../district-scene.ts";
import type { Figure } from "../figures/figure.ts";

const { smoothstep, lerp } = MathUtils;

/** From here on, the figure is somewhere else. Shares of the whole trap. */
export const trapTurn = 0.62;

/** Until the forklift has reached the pad */
const arrival = 0.3;
/** In between, the figure tips over onto the forks. */
const loaded = 0.4;
/** Meters, far enough to be out of the picture */
const wayOut = 17;
/** Where a figure lies on the forks, compared to the forklift */
const forkReach = 1.3;
const forkHeight = 0.36;
/** The forks stop short of the pad, and in front of every ramp. */
const reachToPad = 0.35;
const laneInFrontOfRamps = -0.45;

const dropHeight = 6;
const holeDepth = 4.2;

/**
 * Carries away whoever steps into a trap. In the market, that is the job of the
 * forklift. Everywhere else, the pad swallows them.
 */
export class Trap {
  readonly #forklift: Group;
  readonly #hole: Group;
  readonly #parkingPlace: Vector3;
  readonly #parkingTurn: number;
  readonly #stop = new Vector3();
  readonly #forks = new Vector3();

  constructor(forklift: Group, hole: Group) {
    this.#forklift = forklift;
    this.#hole = hole;
    this.#hole.visible = false;
    this.#parkingPlace = forklift.position.clone();
    this.#parkingTurn = forklift.rotation.y;
  }

  /** Puts everything back when no trap is running. */
  rest(): boolean {
    const wasBusy = this.#hole.visible || !this.#isParked;
    this.#hole.visible = false;
    this.#forklift.position.copy(this.#parkingPlace);
    this.#forklift.rotation.y = this.#parkingTurn;
    return wasBusy;
  }

  get #isParked(): boolean {
    return this.#forklift.position.equals(this.#parkingPlace);
  }

  /**
   * Moves the figure and whatever carries it.
   * @param progress From 0 to 1
   * @param pads From the first one to the second one
   * @param from Where exactly the figure stands, and `to` where it ends up.
   */
  carry(
    figure: Figure,
    progress: number,
    pads: { readonly from: number; readonly to: number },
    from: Vector3,
    to: Vector3,
  ): void {
    const isInMarket = district[pads.from]?.area === "MARKET";
    if (progress >= trapTurn) {
      const share = (progress - trapTurn) / (1 - trapTurn);
      if (isInMarket) return this.#drop(figure, to, share);
      this.#openHole(pads.to, 1 - smoothstep(share, 0.5, 0.9));
      this.#spitOut(figure, to, share);
      return;
    }
    const share = progress / trapTurn;
    if (isInMarket) return this.#drive(figure, from, share);
    this.#openHole(pads.from, smoothstep(share, 0, 0.25));
    this.#swallow(figure, from, share);
  }

  #drive(figure: Figure, from: Vector3, share: number): void {
    const { position, rotation } = this.#forklift;
    const isRaised = from.y > 0.5;
    // Comes from the left and takes the figure along to the right.
    const stop = this.#stop.set(
      from.x + forkReach + reachToPad,
      0,
      isRaised ? laneInFrontOfRamps : from.z,
    );
    const drive = smoothstep(share, 0, arrival);
    position.lerpVectors(this.#parkingPlace, stop, drive);
    // The shortest way would lead through the crates.
    position.z += Math.sin(drive * Math.PI) * (isRaised ? -0.6 : 1.1);
    rotation.y = lerp(this.#parkingTurn, 0, smoothstep(drive, 0.2, 1));
    const leaving = Math.max(0, share - loaded) / (1 - loaded);
    position.x += leaving * leaving * wayOut;

    const forks = this.#forks.set(-forkReach, forkHeight, 0).add(position);
    const tipping = smoothstep(share, arrival - 0.04, loaded);
    figure.position.lerpVectors(from, forks, tipping);
    figure.position.y += Math.sin(tipping * Math.PI) * 0.7;
    figure.heading = 0.6;
    figure.perform(tipping > 0 ? "FALL" : "STAND");
  }

  /** The forklift is not careful with its load. */
  #drop(figure: Figure, to: Vector3, share: number): void {
    this.rest();
    const fall = Math.min(1, share / 0.55);
    figure.position.copy(to);
    figure.position.y += dropHeight * (1 - fall * fall);
    figure.heading = 0.1;
    if (fall < 1) figure.perform("FALL");
    else figure.perform("STAGGER");
  }

  #swallow(figure: Figure, from: Vector3, share: number): void {
    const sinking = Math.max(0, (share - 0.3) / 0.7);
    figure.position.copy(from);
    figure.position.y += share < 0.3 ? Math.sin((share / 0.3) * Math.PI) : 0;
    figure.position.y -= holeDepth * sinking * sinking;
    figure.heading = 0.1 + sinking * Math.PI * 3;
    figure.perform("FALL");
  }

  #spitOut(figure: Figure, to: Vector3, share: number): void {
    figure.position.copy(to);
    // Up from below the pad, and then down onto it.
    const flight = Math.min(1, share / 0.8);
    const height = 9.2 * flight * (1 - flight) - holeDepth * (1 - flight) ** 3;
    figure.position.y += flight < 1 ? height : 0;
    figure.heading = 0.1;
    if (flight < 1) figure.perform("FALL");
    else figure.perform("STAGGER");
  }

  #openHole(pad: number, size: number): void {
    const hole = this.#hole;
    hole.visible = size > 0;
    if (!hole.visible) return;
    hole.position.copy(standingPlaceOn(pad));
    hole.position.y += 0.02;
    hole.scale.setScalar(size);
  }
}
