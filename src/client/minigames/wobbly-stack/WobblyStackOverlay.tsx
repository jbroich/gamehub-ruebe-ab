import type { ComponentType } from "react";
import {
  findTurnSteps,
  type Course,
} from "../../../shared/minigames/wobbly-stack.ts";
import { useMoment } from "../frame/use-play.ts";
import type { OverlayProps } from "../minigame.ts";
import { findCurrentRisk, type Risk } from "./stack-view.ts";
import "./wobbly-stack.css";

const riskWords: Readonly<Record<Risk, string>> = {
  HOLDS: "Hält",
  CLOSE: "Knapp",
  FALLS: "Kippt!",
};

/** Whose turn it is, how much time is left, and what would happen right now. */
export function createWobblyStackOverlay(
  course: Course,
): ComponentType<OverlayProps> {
  return function WobblyStackOverlay({ play, contenders }) {
    const turn = useMoment(play, ({ phase, step }) => {
      const situation = course.at(Math.floor(step));
      const isShown = phase === "PLAYING" && situation.phase === "CHOOSING";
      return isShown ? situation.turn : -1;
    });
    const timeLeft = useMoment(play, ({ step }) => {
      const situation = course.at(Math.floor(step));
      const passed = (step - situation.since) / findTurnSteps(situation);
      return Math.round(Math.max(0, 1 - passed) * 90) / 90;
    });
    const risk = useMoment(play, (moment): Risk | "" => {
      const isPlaying = moment.phase === "PLAYING";
      return (isPlaying && findCurrentRisk(course, moment)) || "";
    });
    if (turn < 0) return null;
    const name = contenders[turn]?.name ?? "";
    return (
      <div className={turn === 0 ? "wobbly-stack left" : "wobbly-stack right"}>
        <b>{turn === play.own ? "Du bist dran!" : `${name} ist dran`}</b>
        <span className="time-left">
          <i style={{ width: `${timeLeft * 100}%` }} />
        </span>
        {risk && <em data-risk={risk}>{riskWords[risk]}</em>}
      </div>
    );
  };
}
