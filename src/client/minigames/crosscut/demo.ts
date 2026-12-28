import {
  createCrosscutRules,
  crosscut,
  findCrew,
  findOrder,
  readMallet,
  readSaw,
  teamCount,
  teamOf,
} from "../../../shared/minigames/crosscut.ts";
import { idle, type Input, type Pawn } from "../../../shared/movement.ts";
import type { Demo } from "../minigame.ts";

/** Then the star does what nobody should do. */
const mistakeAt = 148;
/** By how many steps both teams are late. The one of the star is better. */
const delays = { own: 2, other: 5 } as const;

export const crosscutDemo: Demo = {
  start(figureCount, own) {
    const rules = createCrosscutRules({ figureCount, random: () => 0 });
    const star = Math.max(0, own);
    const ownTeam = teamOf(star, figureCount);
    const crews = Array.from({ length: teamCount }, (_, team) =>
      findCrew(team, figureCount),
    );
    const isOnTop = crews[ownTeam]?.top === star;

    const steerTop = (pawn: Pawn, isStar: boolean, step: number): boolean => {
      const { litSteps, busySteps, isStuck } = readMallet(pawn);
      const { litSteps: whole, hitSteps, missSteps } = crosscut.mallet;
      // Nobody lets go of a key at once.
      if (busySteps > (isStuck ? missSteps : hitSteps) - 5) return true;
      if (isStar && step === mistakeAt + 6) return true;
      return litSteps > 0 && litSteps < whole - 7;
    };

    const steer = (pawns: readonly Pawn[], step: number): Input[] =>
      pawns.map((pawn, position) => {
        const team = teamOf(position, figureCount);
        const crew = crews[team];
        if (!crew) return idle;
        const isStar = position === star;
        if (position === crew.top) {
          return { ...idle, jump: steerTop(pawn, isStar, step) };
        }
        const saw = readSaw(pawns, crew);
        // Holds on until the blade is jammed, and a bit longer.
        const isStubborn = isStar && step >= mistakeAt && step < mistakeAt + 40;
        if (isStubborn) return { ...idle, jump: true };
        const delay = team === ownTeam ? delays.own : delays.other;
        const isPulling = saw.speed !== 0 || saw.restSteps >= delay;
        const order = findOrder(pawns, position, crew, saw);
        return { ...idle, jump: order === "PULL" && isPulling };
      });

    return {
      rules,
      star,
      steer,
      length: 285,
      captions: isOnTop
        ? [
            { from: 0, text: "Warte, bis der Keil leuchtet" },
            { from: 50, text: "Jetzt schlag zu!" },
            { from: mistakeAt + 2, text: "Zu früh, und du steckst fest" },
            { from: 210, text: "Ohne dich klemmt der Schnitt" },
          ]
        : [
            { from: 0, text: "Zieh die Säge zu dir" },
            { from: 60, text: "Ist sie da, lass los" },
            { from: mistakeAt - 4, text: "Zieht ihr beide, klemmt sie" },
            { from: 225, text: "Wer zuerst durch ist, gewinnt" },
          ],
    };
  },
};
