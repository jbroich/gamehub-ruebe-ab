import {
  type Direction,
  findDirection,
  still,
} from "../../../shared/minigames/stroller.ts";
import {
  createUndercoverRules,
  findBusyBodies,
  findPrey,
  type UndercoverRules,
} from "../../../shared/minigames/undercover.ts";
import { idle, type Input, type Pawn } from "../../../shared/movement.ts";
import { createRandom } from "../../../shared/random.ts";
import type { Demo, DemoCaption, DemoRound } from "../minigame.ts";

const seed = 17;
/** When the shutters rattle, and when they are closed again. */
const look = { from: 78, until: 142 };
/** Until then, the star walks up and down like everybody else. */
const strollUntil = look.from + 9;
/** So long after the first point, it gets careless and hits the next best one. */
const pride = 72;

export const undercoverDemo: Demo = {
  start(figureCount, own) {
    // What happens when is only known after it has been played once.
    const captions = findCaptions(create(figureCount, own));
    return { ...create(figureCount, own), captions };
  },
};

type Play = Omit<DemoRound, "captions" | "rules"> & {
  readonly rules: UndercoverRules;
};

function create(figureCount: number, own: number): Play {
  const star = Math.max(0, own);
  const victim = (star + 1) % figureCount;
  // The star, the victim and the others, as far apart as an example can use.
  const bodies = Array.from({ length: figureCount }, (_, position) =>
    position === star ? 0 : position === victim ? 1 : 2 + position,
  );
  const rules = createUndercoverRules(
    { figureCount, random: createRandom(seed) },
    {
      bodies,
      places: [
        { x: -3.4, z: 2.1 },
        { x: 0.6, z: 2.3 },
      ],
      looks: [look],
    },
  );

  function steerStar(crowd: readonly Pawn[], step: number): Input {
    const { body } = rules.privateDetailsFor(star);
    const me = crowd[body];
    if (!me) return idle;
    if (step < strollUntil) {
      return walk(step % 60 < 24 ? { x: 1, z: 0 } : still);
    }
    if (step < look.until + 6) return idle;
    const { details } = rules;
    const busy = findBusyBodies(details, step);
    const prey = findPrey(crowd, body, busy);
    if (details.blows.length === 0) {
      const target = rules.privateDetailsFor(victim).body;
      const place = crowd[target];
      if (prey === target) return { ...idle, jump: true };
      return place ? walk(findDirection(me, place)) : idle;
    }
    if (details.blows.length > 1 || busy.has(body)) return idle;
    if (step < (details.blows[0]?.step ?? 0) + pride) {
      return walk(step % 40 < 22 ? { x: me.x > 0 ? -1 : 1, z: 0 } : still);
    }
    // Whoever is closest, as long as that is really nobody.
    const isPlayer = bodies.some(
      (_, position) => rules.privateDetailsFor(position).body === prey,
    );
    if (prey !== undefined && !isPlayer) return { ...idle, jump: true };
    return walk(findDirection(me, findNeighbor(crowd, body, me)));
  }

  /** Walks right through the look, where everybody can see it. */
  function steerVictim(step: number): Input {
    if (step < 30 || step > look.until + 4) return idle;
    if (step < look.from) return walk(step % 50 < 20 ? { x: -1, z: 0 } : still);
    return walk({ x: step % 44 < 22 ? 1 : -1, z: 0 });
  }

  return {
    rules,
    star,
    length: 320,
    steer: (pawns, step) => {
      const crowd = pawns.slice(figureCount);
      return Array.from({ length: figureCount }, (_, position) =>
        position === star
          ? steerStar(crowd, step)
          : position === victim
            ? steerVictim(step)
            : idle,
      );
    },
  };
}

function walk({ x, z }: Direction): Input {
  return { ...idle, x, z };
}

function findNeighbor(
  crowd: readonly Pawn[],
  own: number,
  me: Pawn,
): { x: number; z: number } {
  const [closest = me] = crowd
    .filter((_, body) => body !== own)
    .toSorted(
      (one, other) =>
        Math.hypot(one.x - me.x, one.z - me.z) -
        Math.hypot(other.x - me.x, other.z - me.z),
    );
  return closest;
}

function findCaptions({ rules, steer, length }: Play): DemoCaption[] {
  const captions: DemoCaption[] = [
    { from: 0, text: "Du bist eine von vielen. Lauf wie sie" },
    { from: look.from, text: "Laden auf: alle stehen still. Wer läuft da?" },
  ];
  let { pawns } = rules;
  const texts = [
    "Erwischt! Das gibt einen Punkt",
    "Eine echte Kartoffel! Kostet Punkt und Maske",
  ];
  for (let step = 1; step <= length; step++) {
    pawns = rules.step(pawns, steer(pawns, step), step);
    const text = texts[captions.length - 2];
    if (text && rules.details.blows.length > captions.length - 2) {
      captions.push({ from: step, text });
    }
  }
  return captions;
}
