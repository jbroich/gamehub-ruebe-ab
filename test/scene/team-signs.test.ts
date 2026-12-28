import { describe, expect, test } from "vitest";
import {
  type FigureName,
  figureDesigns,
  figureNames,
} from "../../src/client/scene/figures/cast.ts";
import { Figure } from "../../src/client/scene/figures/figure.ts";
import { Baker } from "../../src/client/scene/ink/baker.ts";
import { InkMaterials } from "../../src/client/scene/ink/ink-materials.ts";
import { Footing } from "../../src/client/scene/minigame/footing.ts";
import type { Workshop } from "../../src/client/scene/minigame/minigame-scene.ts";
import { TeamSigns } from "../../src/client/scene/minigame/team-signs.ts";
import type { Moment } from "../../src/client/minigames/moment.ts";
import { createPawn } from "../../src/shared/movement.ts";

const cast: readonly FigureName[] = figureNames;

function build(choice: { hasScarves: boolean; hasRings: boolean }) {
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
    const { signs, figures } = build({ hasScarves: false, hasRings: true });
    const pawns = cast.map((_, position) => createPawn(position, 2));
    const out = { ...createPawn(1, 2), y: -3 };
    pawns[1] = out;
    signs.advance({ pawns } as unknown as Moment, figures, new Footing(), 0.1);
    const rings = signs.object.children.slice(1);
    expect(rings).toHaveLength(5);
    expect(rings.map(({ position }) => position.x).slice(2)).toEqual([2, 3, 4]);
    expect(rings.map(({ scale }) => scale.x)).toEqual([1, 0, 1, 1, 1]);
  });

  test("are around the neck of all six, whatever they do", () => {
    const { signs, figures } = build({ hasScarves: true, hasRings: false });
    const pawns = cast.map((_, position) => createPawn(position * 2, 0));
    figures.forEach((figure, position) => {
      figure.position.set(position * 2, 0, 0);
      figure.perform("RUN");
      figure.speed = 5;
      figure.advance(0.3, false);
    });
    signs.advance({ pawns } as unknown as Moment, figures, new Footing(), 0.1);
    // A loop and a tail each.
    const parts = signs.object.children.slice(1);
    expect(parts).toHaveLength(10);
    parts.forEach(({ matrix }, index) => {
      const x = matrix.elements[12] ?? NaN;
      expect(Math.abs(x - Math.floor(index / 2) * 2)).toBeLessThan(0.6);
    });
  });
});
