import { describe, expect, test } from "vitest";
import {
  type FigureName,
  figureDesigns,
  figureNames,
} from "../../src/client/scene/figures/cast.ts";
import { Figure } from "../../src/client/scene/figures/figure.ts";
import { Baker } from "../../src/client/scene/ink/baker.ts";
import { InkMaterials } from "../../src/client/scene/ink/ink-materials.ts";
import type { Workshop } from "../../src/client/scene/minigame/minigame-scene.ts";
import {
  type TeamSignChoice,
  TeamSigns,
} from "../../src/client/scene/minigame/team-signs.ts";
import type { Moment } from "../../src/client/minigames/moment.ts";
import { createPawn } from "../../src/shared/movement.ts";

const cast: readonly FigureName[] = figureNames;

function build(choice: TeamSignChoice) {
  const workshop = {
    baker: new Baker(),
    materials: new InkMaterials(),
    cast,
  } as unknown as Workshop;
  // Two against four, and the last one is on nobody's side.
  const teamOf = (position: number) =>
    position === 5 ? -1 : position < 2 ? 0 : 1;
  const signs = new TeamSigns(workshop, teamOf, choice);
  const figures = cast.map((name) => new Figure(figureDesigns[name]));
  return { signs, figures };
}

describe("the signs of a team", () => {
  test("are below everybody, and hidden once somebody is out", () => {
    const { signs, figures } = build({
      hasScarves: false,
      ringSizeOf: (position) => (position === 4 ? 0 : 1.5),
    });
    const pawns = cast.map((_, position) => createPawn(position, 2));
    const out = { ...createPawn(1, 2), y: -3 };
    pawns[1] = out;
    pawns.forEach(({ x, z }, position) => {
      figures[position]?.position.set(x, 0, z);
    });
    const groundOf = (position: number) => position / 10;
    signs.advance({ pawns } as unknown as Moment, figures, groundOf, 0.1);
    const rings = signs.object.children.slice(1);
    // The fifth one sits in a van, and the last one belongs to nobody.
    expect(rings).toHaveLength(4);
    expect(rings.map(({ position }) => position.x).slice(2)).toEqual([2, 3]);
    expect(rings.map(({ position }) => position.y).slice(2)).toEqual([
      0.2, 0.3,
    ]);
    expect(rings.map(({ scale }) => scale.x)).toEqual([1.5, 0, 1.5, 1.5]);
  });

  test("are around the neck of all six, whatever they do", () => {
    const { signs, figures } = build({ hasScarves: true, ringSizeOf: () => 0 });
    const pawns = cast.map((_, position) => createPawn(position * 2, 0));
    figures.forEach((figure, position) => {
      figure.position.set(position * 2, 0, 0);
      figure.perform("RUN");
      figure.speed = 5;
      figure.advance(0.3, false);
    });
    signs.advance({ pawns } as unknown as Moment, figures, () => 0, 0.1);
    // What goes around the neck, and the joints of both ends.
    const parts = signs.object.children.slice(1);
    const count = parts.length / 5;
    expect(count).toBe(9);
    parts.forEach(({ matrix }, index) => {
      const x = matrix.elements[12] ?? NaN;
      expect(Math.abs(x - Math.floor(index / count) * 2)).toBeLessThan(1.4);
    });
  });
});
