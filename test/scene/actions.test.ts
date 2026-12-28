import { expect, test } from "vitest";
import {
  actions,
  Animation,
  jumpSeconds,
  type Action,
} from "../../src/client/scene/figures/animation.ts";
import { figureDesigns } from "../../src/client/scene/figures/cast.ts";
import { createPose } from "../../src/client/scene/figures/pose.ts";
import { Rig } from "../../src/client/scene/figures/rig.ts";

/** Something nobody would ever do, to see whether it stays. */
const nonsense = 777;

test("no action is forgotten, or a figure would keep its old pose", () => {
  const design = figureDesigns.KNARZ;
  const animation = new Animation(design, new Rig(design).stance);
  const isPosed = (action: Action) => {
    const target = createPose();
    target.trunk.up = nonsense;
    animation.pose(target, {
      action,
      seconds: 0.2,
      speed: 0,
      course: 0,
      turns: 0,
      haste: 0,
      airSeconds: jumpSeconds,
      secondsSinceLanding: 1000,
      isCalm: false,
    });
    return target.trunk.up !== nonsense;
  };
  expect(actions.filter((action) => !isPosed(action))).toEqual([]);
});
