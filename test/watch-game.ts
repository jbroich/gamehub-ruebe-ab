import {
  Feedback,
  type ShownChange,
} from "../src/client/minigames/frame/feedback.ts";
import type {
  Happening,
  Minigame as ClientMinigame,
} from "../src/client/minigames/minigame.ts";
import type { Moment } from "../src/client/minigames/moment.ts";
import type { Minigame } from "../src/server/minigames/minigame.ts";
import { idle, type Pawn, stepsPerSecond } from "../src/shared/movement.ts";
import { createRandom } from "../src/shared/random.ts";

/** So many steps, a page shows the others in the past. */
const delay = 5;
/** So long, a page goes on after the end, which is when the last points land. */
const encoreSteps = 40;

/**
 * Plays a whole game among bots and lets somebody watch it on a page, who sees
 * the own figure as it is and all others a bit later. Returns what the frame has
 * told them, and in which step.
 */
export function watchGame(
  server: Minigame,
  client: ClientMinigame,
  options: { figureCount: number; seed: number; own?: number },
) {
  const { figureCount, seed, own = 0 } = options;
  const { rules, createBot } = server.create({
    figureCount,
    random: createRandom(seed),
  });
  const bots = Array.from({ length: figureCount }, (_, position) =>
    createBot({
      position,
      strength: "AVERAGE",
      random: createRandom(seed * 7919 + position * 104_729),
    }),
  );
  const round = client.start(rules.details, figureCount);
  round.join?.(own);
  const feedback = new Feedback({ round, own, figureCount });
  const states: (readonly Pawn[])[] = [rules.pawns];
  const happenings: (Happening & { step: number })[] = [];
  const changes: (ShownChange & { step: number })[] = [];
  const moments: Moment[] = [];
  let step = 0;
  let encore = 0;
  while (encore < encoreSteps) {
    if (step > 120 * stepsPerSecond) throw new Error("This never ends");
    step++;
    const known = states.at(-1) ?? [];
    const { isOver } = rules;
    if (isOver) encore++;
    const inputs = bots.map((steer) => (isOver ? idle : steer(known, step)));
    states.push(rules.step(known, inputs, step));
    round.update(rules.details);
    const seen = states[Math.max(0, step - delay)] ?? [];
    const moment: Moment = {
      phase: isOver ? "RANKING" : "PLAYING",
      startsIn: 0,
      step,
      seenStep: Math.max(0, step - delay),
      pawns: seen.map((pawn, position) =>
        position === own ? (states[step]?.[position] ?? pawn) : pawn,
      ),
      winners: isOver ? (rules.rank()[0] ?? []) : [],
    };
    moments.push(moment);
    feedback.update(moment, (step * 1000) / stepsPerSecond);
    for (const one of feedback.happenings) happenings.push({ ...one, step });
    for (const one of feedback.changes) changes.push({ ...one, step });
  }
  const end = moments.at(-1) as Moment;
  return {
    round,
    states,
    /** What the page showed, the first one belongs to step 1. */
    moments,
    happenings,
    changes,
    details: rules.details,
    ranking: rules.rank(),
    end,
    scores: feedback.sides.map(({ positions: [position = 0] }) =>
      round.readScore?.(position, end),
    ),
  };
}
