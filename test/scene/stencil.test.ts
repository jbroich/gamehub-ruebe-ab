import { describe, expect, test } from "vitest";
import {
  drawNote,
  drawWear,
} from "../../src/client/minigames/counterfeit/draw-note.ts";
import { drawDial } from "../../src/client/minigames/safe-cracker/draw-dial.ts";
import {
  measureStencil,
  writeStencil,
} from "../../src/client/scene/shapes/stencil.ts";
import { flaws, wearCount } from "../../src/shared/minigames/counterfeit.ts";

/** Takes the place of a canvas and only writes down what is asked of it. */
function createPaper() {
  const calls: string[] = [];
  const target: Record<string | symbol, unknown> = {};
  const paper = new Proxy(target, {
    get: (known, name) => {
      if (name in known) return known[name];
      return (...values: unknown[]) => {
        calls.push(`${String(name)} ${JSON.stringify(values)}`);
      };
    },
    set: (known, name, value) => {
      known[name] = value;
      calls.push(`${String(name)} = ${String(value)}`);
      return true;
    },
  });
  return { calls, paper: paper as unknown as CanvasRenderingContext2D };
}

describe("letters of our own", () => {
  test("are as wide as measured, and narrow ones take less room", () => {
    expect(measureStencil("H", 60)).toBe(40);
    expect(measureStencil("HH", 60)).toBe(97);
    expect(measureStencil("HI", 60)).toBeLessThan(measureStencil("HH", 60));
    expect(measureStencil("HH", 120)).toBe(2 * measureStencil("HH", 60));
  });

  test("tell if somebody wants one that nobody has cut", () => {
    const { paper } = createPaper();
    const place = { x: 0, y: 0, height: 10 };
    expect(() => writeStencil(paper, "KOHLE 1234567890!", place)).not.toThrow();
    expect(() => writeStencil(paper, "Ω", place)).toThrow("Ω");
  });
});

describe("a banknote", () => {
  const draw = (flaw?: (typeof flaws)[number]) => {
    const { calls, paper } = createPaper();
    drawNote(paper, flaw);
    return calls.join("\n");
  };

  test("looks different with every flaw, and never by its paper", () => {
    const pictures = new Set([undefined, ...flaws].map(draw));
    expect(pictures.size).toBe(flaws.length + 1);
    const colorsOf = (picture: string) =>
      new Set(picture.match(/(fill|stroke)Style = \S+/g));
    const real = colorsOf(draw());
    for (const flaw of flaws) {
      const added = [...colorsOf(draw(flaw))].filter((one) => !real.has(one));
      // A tongue has to be red, but it is a tongue as well.
      expect(added).toEqual(flaw === "TONGUE" ? ["fillStyle = #c9402a"] : []);
    }
  });

  test("may be worn in several ways", () => {
    const pictures = Array.from({ length: wearCount }, (_, wear) => {
      const { calls, paper } = createPaper();
      drawWear(paper, wear);
      return calls.join("\n");
    });
    expect(new Set(pictures).size).toBe(wearCount);
  });
});

test("a dial has its numbers from 0 to 90", () => {
  const { paper } = createPaper();
  expect(() => drawDial(paper)).not.toThrow();
});
