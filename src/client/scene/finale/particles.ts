import type { Bone, Group } from "three";
import { Vector3 } from "three";
import { hidePiece, type Pieces } from "../minigame/pieces.ts";
import { createRandom, type Random } from "../shapes/random.ts";

type Builder = (part: Group) => void;

/** Something small that flies on its own, although all of them are one thing. */
interface Particle {
  readonly joint: Bone;
  readonly from: Vector3;
  readonly speed: Vector3;
  readonly spin: Vector3;
  size: number;
  /** In seconds. Infinity if it is nowhere to be seen. */
  age: number;
}

/** One thing with many joints, because the picture only tells 255 things apart. */
function createParticles(
  pieces: Pieces,
  count: number,
  builders: readonly Builder[],
): Particle[] {
  const joints = pieces.addLinked(
    Array.from({ length: count }, (_, index) => {
      const build = builders[index % builders.length];
      if (!build) throw new Error("Particles need at least one shape");
      return build;
    }),
  );
  return joints.map((joint) => {
    hidePiece(joint);
    return {
      joint,
      from: new Vector3(),
      speed: new Vector3(),
      spin: new Vector3(),
      size: 1,
      age: Infinity,
    };
  });
}

export interface BurstPlan {
  readonly count: number;
  /** How fast they fly to the side and up, in meters per second. */
  readonly spread: number;
  readonly rise: number;
  /** Where all of them fly on top of that. */
  readonly drift?: readonly [x: number, y: number, z: number];
}

/** Things that burst out of something, and vanish after a moment. */
export class Bursts {
  readonly #particles: readonly Particle[];
  readonly #random: Random;
  readonly #gravity: number;
  readonly #seconds: number;
  #next = 0;

  constructor(
    pieces: Pieces,
    options: {
      readonly count: number;
      readonly shapes: readonly Builder[];
      readonly gravity: number;
      readonly seconds: number;
      readonly seed: number;
    },
  ) {
    this.#particles = createParticles(pieces, options.count, options.shapes);
    this.#random = createRandom(options.seed);
    this.#gravity = options.gravity;
    this.#seconds = options.seconds;
  }

  /** If there are not enough of them, the oldest ones fly again. */
  burst(place: Vector3, { count, spread, rise, drift = [0, 0, 0] }: BurstPlan) {
    const { between } = this.#random;
    for (let thrown = 0; thrown < count; thrown++) {
      const particle = this.#particles[this.#next];
      this.#next = (this.#next + 1) % this.#particles.length;
      if (!particle) return;
      const angle = between(0, 2 * Math.PI);
      const speed = spread * between(0.35, 1);
      particle.age = 0;
      particle.size = between(0.75, 1.2);
      particle.from.copy(place);
      particle.speed.set(
        Math.cos(angle) * speed + drift[0],
        rise * between(0.4, 1) + drift[1],
        Math.sin(angle) * speed + drift[2],
      );
      particle.spin.set(between(-9, 9), between(-9, 9), between(-9, 9));
    }
  }

  advance(seconds: number): void {
    for (const particle of this.#particles) {
      if (particle.age === Infinity) continue;
      particle.age += seconds;
      const { joint, from, speed, spin, age, size } = particle;
      if (age > this.#seconds) {
        particle.age = Infinity;
        hidePiece(joint);
        continue;
      }
      joint.position.copy(from).addScaledVector(speed, age);
      joint.position.y -= (this.#gravity / 2) * age * age;
      joint.rotation.set(spin.x * age, spin.y * age, spin.z * age);
      // They get smaller instead of vanishing from one frame to the next.
      const left = (3 * (this.#seconds - age)) / this.#seconds;
      joint.scale.setScalar(size * Math.min(1, left));
    }
  }

  hide(): void {
    for (const particle of this.#particles) {
      particle.age = Infinity;
      hidePiece(particle.joint);
    }
  }
}

/** Where it rains, and how. */
export interface RainPlan {
  readonly count: number;
  readonly shapes: readonly Builder[];
  readonly seed: number;
  readonly halfWidth: number;
  readonly nearZ: number;
  readonly farZ: number;
  readonly top: number;
  /** In meters per second */
  readonly speed: number;
  /** How far they sail to the side on their way. Coins do not. */
  readonly flutter: number;
}

interface Drop {
  readonly joint: Bone;
  readonly x: number;
  readonly z: number;
  /** After so many seconds, it falls for the first time. */
  readonly startsAt: number;
  readonly speed: number;
  readonly phase: number;
  readonly spin: number;
}

/**
 * Something that comes down for as long as the show goes on. Follows from the
 * time alone, so the same moment always looks the same.
 */
export class Rain {
  readonly #drops: readonly Drop[];
  readonly #plan: RainPlan;

  constructor(pieces: Pieces, plan: RainPlan) {
    this.#plan = plan;
    const { between } = createRandom(plan.seed);
    const fallSeconds = plan.top / plan.speed;
    this.#drops = createParticles(pieces, plan.count, plan.shapes).map(
      ({ joint }) => ({
        joint,
        x: between(-plan.halfWidth, plan.halfWidth),
        z: between(plan.farZ, plan.nearZ),
        startsAt: between(0, fallSeconds),
        speed: plan.speed * between(0.8, 1.25),
        phase: between(0, 2 * Math.PI),
        spin: between(2.5, 6) * (between(0, 1) > 0.5 ? 1 : -1),
      }),
    );
  }

  /** @param seconds Since it began to rain. */
  show(seconds: number): void {
    const { top, flutter } = this.#plan;
    for (const { joint, x, z, startsAt, speed, phase, spin } of this.#drops) {
      const age = seconds - startsAt;
      if (age < 0) {
        hidePiece(joint);
        continue;
      }
      const fallen = (age * speed) % (top + 0.3);
      const angle = phase + age * spin;
      joint.scale.setScalar(1);
      joint.position.set(
        x + flutter * Math.sin(phase + age * 2.6),
        top - fallen,
        z + flutter * 0.6 * Math.cos(phase + age * 2.1),
      );
      joint.rotation.set(angle, phase, angle * 0.6);
    }
  }

  hide(): void {
    for (const { joint } of this.#drops) hidePiece(joint);
  }
}
