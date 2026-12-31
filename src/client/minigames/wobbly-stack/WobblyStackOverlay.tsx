import type { ComponentType } from "react";
import type { Verdict } from "../../../shared/minigames/barrel-stack.ts";
import {
  findTurnSteps,
  type Course,
} from "../../../shared/minigames/wobbly-stack.ts";
import { useMoment } from "../frame/use-play.ts";
import type { OverlayProps } from "../minigame.ts";
import { signs } from "./signs.ts";
import { findChosen } from "./stack-view.ts";
import "./wobbly-stack.css";

/** Whose turn it is, how much time is left, and what their barrel would do. */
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
    const verdict = useMoment(play, ({ phase, step, pawns }): Verdict | "" => {
      if (phase !== "PLAYING") return "";
      return findChosen(course.at(Math.floor(step)), pawns)?.verdict ?? "";
    });
    if (turn < 0) return null;
    const name = contenders[turn]?.name ?? "";
    return (
      <div className={turn === 0 ? "wobbly-stack left" : "wobbly-stack right"}>
        <b>{turn === play.own ? "Du bist dran!" : `${name} ist dran`}</b>
        <span className="time-left">
          <i style={{ width: `${timeLeft * 100}%` }} />
        </span>
        {verdict && (
          <em style={{ background: signs[verdict].color }}>
            {signs[verdict].word}
          </em>
        )}
      </div>
    );
  };
}
