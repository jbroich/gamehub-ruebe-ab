import { expect, test } from "vitest";
import { findTeamNumber } from "../src/client/minigames/frame/teams.ts";

test("the ranking knows which team a group is", () => {
  const teams = [[0], [1, 2, 3]].map((positions, number) => ({
    name: String(number),
    task: "",
    keys: [],
    positions,
  }));
  // The pawns are not in the order of the figures.
  const contenders = [2, 0, 1, 3].map((figure) => ({
    figure,
    name: "",
    character: figure,
  }));
  const find = (group: number[]) => findTeamNumber(group, teams, contenders);
  expect(find([2])).toBe(0);
  expect(find([3, 1, 0])).toBe(1);
  // One of the others won a game without teams, or nobody won at all.
  expect(find([0])).toBe(-1);
  expect(find([0, 1, 2, 3])).toBe(-1);
  expect(findTeamNumber([2], [], contenders)).toBe(-1);
});
