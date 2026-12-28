import { expect, test } from "vitest";
import {
  findTeamNumber,
  listSides,
} from "../src/client/minigames/frame/teams.ts";

const teams = [[0], [1, 2, 3]].map((positions, number) => ({
  name: String(number),
  task: "",
  keys: [],
  positions,
}));

test("everybody reads first what they have to do themselves", () => {
  const describe = (own: number) =>
    listSides(teams, own).map(({ number, isOwn }) => [number, isOwn]);
  expect(describe(0)).toEqual([
    [0, true],
    [1, false],
  ]);
  expect(describe(2)).toEqual([
    [1, true],
    [0, false],
  ]);
  // Whoever only watches is on neither side.
  expect(describe(-1)).toEqual([
    [0, false],
    [1, false],
  ]);
  expect(listSides(undefined, 0)).toEqual([]);
});

test("the ranking knows which team a group is", () => {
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
