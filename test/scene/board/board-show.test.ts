import { Box3, type Group, Mesh, Vector3 } from "three";
import { describe, expect, test } from "vitest";
import { BoardShow } from "../../../src/client/scene/board/board-show.ts";
import {
  takerShownMs,
  turfDealtMs,
} from "../../../src/client/scene/board/timing.ts";
import { standingPlaceOn } from "../../../src/client/scene/district-scene.ts";
import {
  rules,
  waitMsOf,
  watchMs,
  type Tempo,
  type BoardView,
  type TurnView,
} from "../../../src/shared/board.ts";
import {
  createBoard,
  findDice,
  playMatch,
  readDie,
  TestStage,
} from "./stage.ts";

const frameMs = 20;

/** A show whose clock only moves when it is told to. */
function open(board: BoardView, characters = [0, 1, 2, 3, 4, 5]) {
  const stage = new TestStage();
  let now = 0;
  const count = board.figures.length;
  const show = new BoardShow(
    stage,
    board,
    characters.slice(0, count),
    () => now,
  );
  function run(milliseconds: number, isCalm = false): void {
    for (const end = now + milliseconds; now < end;) {
      now += frameMs;
      stage.advance(frameMs / 1000, isCalm);
    }
  }
  const figureAt = (figure: number) => {
    const { position } = stage.figures[figure] ?? {};
    if (!position) throw new Error(`There is no figure ${figure}`);
    return position;
  };
  return { stage, show, run, figureAt };
}

/** By the color of the plate below the pad, because all banners look alike. */
function findFlags({ props }: TestStage, pad: number): string[] {
  const place = standingPlaceOn(pad);
  return props.flatMap(({ visible, position, children: [mesh] }) => {
    // Only the plate lies exactly below the middle of the pad.
    const isHere =
      Math.hypot(position.x - place.x, position.z - place.z) < 0.01;
    if (!visible || !isHere || !(mesh instanceof Mesh)) return [];
    const colors = mesh.geometry.getAttribute("color");
    // The cloth is the last part, so its color is at the end.
    const last = colors.count - 1;
    return [
      [colors.getX(last), colors.getY(last), colors.getZ(last)]
        .map((value: number) => value.toFixed(2))
        .join(),
    ];
  });
}

test.each([
  [1, false],
  [2, false],
  [3, true],
])(
  "after every round of game %i, all figures stand where the server says",
  (seed, isCalm) => {
    let game: ReturnType<typeof open> | undefined;
    let last = 0;
    let checkCount = 0;
    playMatch(rules.mostFigures, seed, (now, board, events) => {
      game ??= open(board);
      if (events) game.show.receive(board, events);
      game.run(now - last, isCalm);
      last = now;
      for (const figure of board.figures.keys()) {
        const { x, y, z } = game.figureAt(figure);
        expect(Number.isFinite(x + y + z)).toBe(true);
      }
      const standings = game.show.findStandings();
      if (!standings) return;
      expect(standings).toEqual(board.figures.map(({ pad }) => pad));
      checkCount++;
    });
    expect(checkCount).toBeGreaterThan(100);
    if (!game) throw new Error("Nobody played");
    game.run(3000, isCalm);
    for (const position of game.stage.props.map((prop) => prop.position)) {
      expect(Number.isFinite(position.length())).toBe(true);
    }
  },
);

test("the own figure stands out, no matter who has the turn", () => {
  for (const turn of [0, 1]) {
    const board = createBoard([0, 9], { turn: { figure: turn, stepsLeft: 0 } });
    const { stage, run } = open({ ...board, you: 0 });
    run(100);
    expect(stage.rims.own).toBe(stage.figures[0]);
    expect(stage.rims.turn).toBe(stage.figures[turn]);
  }
});

describe("the figures", () => {
  const walk = [{ type: "STEPPED", figure: 0, from: 0, to: 1 }] as const;
  const before = createBoard([0, 9], { turn: { figure: 0, stepsLeft: 1 } });
  const after = createBoard([1, 9], { turn: { figure: 0, stepsLeft: 0 } });
  const [start, goal] = [standingPlaceOn(0), standingPlaceOn(1)];

  test("hop to the next pad in the time the server gives them", () => {
    const { show, run, figureAt } = open(before);
    show.receive(after, walk);
    run(watchMs.STEPPED / 2);
    expect(figureAt(0).y).toBeGreaterThan(start.y + 0.3);
    expect(figureAt(0).x).toBeGreaterThan(start.x);
    expect(figureAt(0).x).toBeLessThan(goal.x);
    run(watchMs.STEPPED / 2);
    expect(figureAt(0).distanceTo(goal)).toBeLessThan(0.01);
  });

  test("are on the next pad at once if nothing shall move", () => {
    const { show, run, figureAt } = open(before);
    run(100, true);
    show.receive(after, walk);
    run(frameMs, true);
    expect(figureAt(0).distanceTo(goal)).toBe(0);
  });

  test("make room for somebody who comes to the same pad", () => {
    const { show, run, figureAt, stage } = open(createBoard([5, 9]));
    run(1000);
    const alone = figureAt(1).clone();
    const swap = { type: "TRAPPED", figure: 0, from: 5, to: 9 } as const;
    show.receive(createBoard([9, 9]), [swap]);
    run(4000);
    expect(figureAt(0).distanceTo(figureAt(1))).toBeGreaterThan(0.75);
    expect(figureAt(1).distanceTo(alone)).toBeGreaterThan(0.2);
    expect(show.findStandings()).toEqual([9, 9]);
    expect(stage.figures.map(({ action }) => action)).toEqual([
      "STAND",
      "STAND",
    ]);
  });

  test("line up in the end, and only the winner cheers", () => {
    const { show, run, stage } = open(createBoard([5, 9, 60, 40, 41, 42]));
    const board = createBoard([5, 9, 60, 40, 41, 42], { phase: "FINISHED" });
    const placements = [2, 1, 6, 3, 4, 5];
    board.figures.forEach((figure, index) => {
      const placement = placements[index];
      if (placement) figure.placement = placement;
    });
    show.receive(board, [{ type: "FINISHED", placements }]);
    run(500);
    expect(stage.figures.map(({ action }) => action)).toEqual([
      "STAND",
      "CHEER",
      "SULK",
      "STAND",
      "STAND",
      "STAND",
    ]);
    const { view } = stage;
    run(3000);
    for (const { position } of stage.figures) {
      expect(view.project(position)?.x).toBeGreaterThan(0);
      expect(view.project(position)?.x).toBeLessThan(1);
    }
  });
});

describe("the dice", () => {
  /** Those that somebody can read, and where they are. */
  const readDice = (stage: TestStage) =>
    findDice(stage)
      .filter(({ visible }) => visible)
      .map((die) => ({ number: readDie(stage, die), position: die.position }));
  const dice = [3, 5] as const;
  const boardOf = (pad: number, turn: Partial<TurnView>) =>
    createBoard([30, pad], { turn: { figure: 1, stepsLeft: 0, ...turn } });

  function roll(isCalm = false) {
    const game = open(createBoard([30, 5]));
    game.show.receive(boardOf(5, {}), [{ type: "TURN_STARTED", figure: 1 }]);
    game.run(watchMs.TURN_STARTED, isCalm);
    expect(readDice(game.stage)).toEqual([]);
    const event = { type: "ROLLED", figure: 1, dice } as const;
    game.show.receive(boardOf(5, { dice }), [event]);
    // They rise as soon as somebody may choose.
    game.run(watchMs.ROLLED + 300, isCalm);
    return game;
  }

  test.each([false, true])(
    "lie in front of whoever rolled them (calm: %s)",
    (isCalm) => {
      const { stage, run } = roll(isCalm);
      const check = () => {
        const lying = readDice(stage);
        expect(lying.map(({ number }) => number)).toEqual([...dice]);
        for (const { position } of lying) {
          expect(position.distanceTo(standingPlaceOn(5))).toBeLessThan(1.7);
          expect(position.z).toBeGreaterThan(standingPlaceOn(5).z);
        }
      };
      check();
      // They stay as long as somebody thinks about them.
      run(9000, isCalm);
      check();
    },
  );

  test.each([false, true])(
    "only go along if they were picked, and count down (calm: %s)",
    (isCalm) => {
      const { stage, show, run } = roll(isCalm);
      const picked = { dice, picked: 3 };
      show.receive(boardOf(5, { ...picked, stepsLeft: 3 }), [
        { type: "PICKED", figure: 1, die: 3 },
      ]);
      run(watchMs.PICKED + 350, isCalm);
      expect(readDice(stage).map(({ number }) => number)).toEqual([3]);
      for (const [index, stepsLeft] of [2, 1].entries()) {
        const from = 5 + index;
        show.receive(boardOf(from + 1, { ...picked, stepsLeft }), [
          { type: "STEPPED", figure: 1, from, to: from + 1 },
        ]);
        run(watchMs.STEPPED, isCalm);
        const [die, ...others] = readDice(stage);
        expect(others).toEqual([]);
        expect(die?.number).toBe(stepsLeft);
        const place = standingPlaceOn(from + 1);
        expect(die?.position.distanceTo(place)).toBeLessThan(1.7);
      }
      show.receive(boardOf(8, { ...picked, stepsLeft: 0 }), [
        { type: "STEPPED", figure: 1, from: 7, to: 8 },
      ]);
      run(watchMs.STEPPED, isCalm);
      expect(readDice(stage)).toEqual([]);
    },
  );

  test("are still there after a reload", () => {
    const { stage, run } = open(boardOf(5, { dice }));
    run(500);
    expect(readDice(stage).map(({ number }) => number)).toEqual([...dice]);
    const walking = open(boardOf(6, { dice, picked: 5, stepsLeft: 4 }));
    walking.run(500);
    expect(readDice(walking.stage).map(({ number }) => number)).toEqual([4]);
  });
});

describe("the flags", () => {
  const pad = 7;
  const ownedBy = (owner: number) =>
    createBoard([7, 7], { turfs: [{ pad, owner, takeoverPrice: 12 }] });

  test("show who owns a turf, and change with the owner", () => {
    const { stage, show, run } = open(createBoard([7, 7]));
    run(100);
    expect(findFlags(stage, pad)).toEqual([]);
    const claim = { type: "TURF_CLAIMED", figure: 0, pad, price: 8 } as const;
    show.receive(ownedBy(0), [claim]);
    run(2500);
    const [first, ...others] = findFlags(stage, pad);
    expect(first).toBeDefined();
    expect(others).toEqual([]);

    const takeover = {
      type: "TURF_TAKEN_OVER",
      figure: 1,
      previousOwner: 0,
      pad,
      price: 12,
    } as const;
    show.receive(ownedBy(1), [takeover]);
    run(2500);
    expect(findFlags(stage, pad)).toHaveLength(1);
    expect(findFlags(stage, pad)).not.toEqual([first]);
  });

  test.each([false, true])(
    "stand on a watchtower as soon as there is one (calm: %s)",
    (isCalm) => {
      const withTower = createBoard([7, 7], {
        turfs: [{ pad, owner: 1, takeoverPrice: 22, isExtended: true }],
      });
      const heightOf = ({ stage }: ReturnType<typeof open>) => {
        const place = standingPlaceOn(pad);
        const flag = stage.props.find(
          ({ visible, position }) =>
            visible &&
            position.distanceTo(place) < 1 &&
            // The plate lies in the middle.
            position.distanceTo(place) > 0.5,
        );
        if (!flag) throw new Error("There is no flag");
        return new Box3().setFromObject(flag).getSize(new Vector3()).y;
      };
      const building = open(ownedBy(1));
      building.run(100, isCalm);
      const before = heightOf(building);
      building.show.receive(withTower, [
        { type: "TURF_EXTENDED", figure: 1, pad, price: 10 },
      ]);
      building.run(2500, isCalm);
      const after = heightOf(building);
      expect(after).toBeGreaterThan(before + 0.5);
      // Whoever comes later sees the same.
      const reloaded = open(withTower);
      reloaded.run(100, isCalm);
      expect(heightOf(reloaded)).toBeCloseTo(after, 2);
      // From far above, everything is larger.
      reloaded.show.openMap(true);
      reloaded.run(1500, isCalm);
      expect(heightOf(reloaded)).toBeGreaterThan(after * 1.4);
    },
  );

  test.each([false, true])(
    "are already there after a reload (calm: %s)",
    (isCalm) => {
      const { stage, run } = open(ownedBy(1));
      run(frameMs, isCalm);
      expect(findFlags(stage, pad)).toHaveLength(1);
    },
  );
});

describe.each([false, true])("the first turfs (calm: %s)", (isCalm) => {
  const homes = [16, 71];
  const turfs = homes.map((pad, owner) => ({ pad, owner, takeoverPrice: 12 }));
  const deals = homes.map(
    (pad, figure) => ({ type: "TURF_DEALT", figure, pad }) as const,
  );

  test("are shown one after the other, before the camera returns", () => {
    const phase = "ROLL";
    const { stage, show, run } = open(createBoard([0, 0], { phase }));
    run(3000, isCalm);
    const countThings = () => homes.map((pad) => findFlags(stage, pad).length);
    expect(countThings()).toEqual([0, 0]);
    expect(show.overview).toBeGreaterThan(0.5);
    deals.forEach((deal, figure) => {
      show.receive(
        createBoard([0, 0], { turfs: turfs.slice(0, figure + 1), phase }),
        [deal],
      );
      if (!isCalm) {
        // Nobody has it before the camera is there. Only the ring shows where.
        run(turfDealtMs - 200, isCalm);
        expect(countThings()).toEqual(figure ? [1, 1] : [1, 0]);
      }
      run(1500, isCalm);
      expect(countThings()).toEqual(figure ? [1, 2] : [2, 0]);
      expect(show.overview).toBeLessThan(0.2);
      run(waitMsOf(deal), isCalm);
    });
    const turn = { figure: 0, stepsLeft: 0 };
    show.receive(createBoard([0, 0], { turfs, turn, phase }), [
      { type: "TURN_STARTED", figure: 0 },
    ]);
    run(2500, isCalm);
    expect(show.overview).toBeLessThan(0.1);
    expect(countThings()).toEqual([1, 1]);
  });
});

describe("the camera", () => {
  const isInPicture = (stage: TestStage, pad: number) => {
    const place = stage.view.project(standingPlaceOn(pad));
    return place !== undefined && place.x > 0 && place.x < 1 && place.y < 1;
  };
  const claim = { type: "TURF_CLAIMED", figure: 1, pad: 48, price: 8 } as const;
  const turfs = [{ pad: 48, owner: 1, takeoverPrice: 12 }];

  test("follows whoever has the turn and is back in time for the own one", () => {
    const { stage, show, run } = open(createBoard([5, 48]));
    run(3000);
    expect(isInPicture(stage, 5)).toBe(true);
    const [other, own] = [1, 0].map((figure) => ({ figure, stepsLeft: 0 }));
    show.receive(createBoard([5, 48], { turn: other }), [
      { type: "TURN_STARTED", figure: 1 },
    ]);
    run(100);
    expect(isInPicture(stage, 48)).toBe(true);
    show.receive(createBoard([5, 48], { turfs, turn: other }), [claim]);
    run(watchMs.TURN_STARTED + watchMs.TURF_CLAIMED);
    expect(isInPicture(stage, 48)).toBe(true);
    show.receive(createBoard([5, 48], { turfs, turn: own }), [
      { type: "TURN_STARTED", figure: 0 },
    ]);
    run(100);
    expect(isInPicture(stage, 5)).toBe(true);
    expect(isInPicture(stage, 48)).toBe(false);
  });

  test("does not let the player wait for a question, however late the show is", () => {
    const { stage, show, run } = open(createBoard([5, 48]));
    run(3000);
    const events = [
      { type: "TURN_STARTED", figure: 1 },
      claim,
      { type: "TURN_STARTED", figure: 0 },
    ] as const;
    const decision = {
      kind: "SWAP",
      options: [1, "PASS"],
      fallback: "PASS",
      remainingMs: 10_000,
    } as const;
    const turn = { figure: 0, stepsLeft: 0 };
    show.receive(createBoard([5, 48], { turfs, turn, decision }), events);
    run(100);
    expect(isInPicture(stage, 5)).toBe(true);
    show.pointAt(1);
    run(100);
    expect(isInPicture(stage, 48)).toBe(true);
  });

  test("keeps looking at an opponent while others do something", () => {
    const decision = {
      kind: "DUEL",
      options: [1, "PASS"],
      fallback: "PASS",
      remainingMs: 10_000,
    } as const;
    const board = createBoard([5, 48], { decision });
    const { stage, show, run } = open(board);
    show.pointAt(1);
    run(3000);
    show.receive(board, []);
    run(100);
    expect(isInPicture(stage, 48)).toBe(true);
    show.receive(createBoard([5, 48]), []);
    run(100);
    expect(isInPicture(stage, 5)).toBe(true);
  });

  test.each([
    [6, false],
    [6, true],
    [71, false],
    [71, true],
  ])("follows into the trap on pad %i (calm: %s)", (from, isCalm) => {
    const { stage, show, run, figureAt } = open(createBoard([from, 0]));
    run(3000, isCalm);
    const event = { type: "TRAPPED", figure: 0, from, to: 46 } as const;
    show.receive(createBoard([46, 0]), [event]);
    let wasLost = false;
    for (let time = 0; time < 2500; time += frameMs) {
      run(frameMs, isCalm);
      wasLost ||= !isInPicture(stage, from) && !isInPicture(stage, 46);
    }
    expect(wasLost).toBe(false);
    expect(isInPicture(stage, 46)).toBe(true);
    expect(figureAt(0).distanceTo(standingPlaceOn(46))).toBeLessThan(0.01);
    // The forklift is back where it parks.
    expect(stage.forklift.position.x).toBeCloseTo(-5.7);
  });

  test("shows the map until it is closed", () => {
    const { stage, show, run } = open(createBoard([5, 48]));
    run(3000);
    show.openMap(true);
    run(3000);
    expect(show.overview).toBe(1);
    expect(isInPicture(stage, 48)).toBe(true);
    show.openMap(false);
    run(3000);
    expect(show.overview).toBe(0);
    expect(isInPicture(stage, 5)).toBe(true);
  });
});

test("a stew comes with a pot, and leaves nothing behind", () => {
  const board = createBoard([9, 3], { turn: { figure: 0, stepsLeft: 0 } });
  const { stage, show, run, figureAt } = open(board);
  const isPot = ({ visible, position }: Group) =>
    visible && position.distanceTo(figureAt(0)) < 0.01;
  const before = stage.props.filter(isPot).length;
  show.receive(board, [{ type: "STEW_STARTED", figure: 0 }]);
  run(200);
  expect(stage.props.filter(isPot)).toHaveLength(before);
  run(1500);
  expect(stage.props.filter(isPot)).toHaveLength(before + 1);
  run(300);
  show.receive(board, [{ type: "TEAMS_DRAWN", figure: 0, teams: [[0], [1]] }]);
  run(1000);
  expect(stage.props.filter(isPot)).toHaveLength(before + 1);
  run(3000);
  expect(stage.props.filter(isPot)).toHaveLength(before);
});

describe("the way to somebody on the other side of the map", () => {
  /** How high the camera gets once somebody far away has the turn. */
  function measureFlight(tempo: Tempo, isCalm: boolean, pads = [5, 46]) {
    const before = createBoard(pads, {
      tempo,
      turn: { figure: 0, stepsLeft: 0 },
    });
    const { show, run } = open(before);
    run(3000, isCalm);
    expect(show.overview).toBe(0);
    show.receive({ ...before, turn: { figure: 1, stepsLeft: 0 } }, [
      { type: "TURN_STARTED", figure: 1 },
    ]);
    let highest = 0;
    let landedAfter = 0;
    for (let time = 0; time < 3000; time += 20) {
      run(20, isCalm);
      highest = Math.max(highest, show.overview);
      if (show.overview > 0.05) landedAfter = time;
    }
    expect(show.overview).toBeCloseTo(0, 2);
    return { highest, landedAfter };
  }

  test("leads over the roofs, and is over before the dice lie there", () => {
    const { highest, landedAfter } = measureFlight("EASY", false);
    expect(highest).toBeGreaterThan(0.25);
    const start = { type: "TURN_STARTED", figure: 1 } as const;
    expect(landedAfter).toBeLessThan(waitMsOf(start, "EASY") + watchMs.ROLLED);
  });

  test("is a cut if the board is brisk or nothing should move", () => {
    expect(measureFlight("BRISK", false).highest).toBe(0);
    expect(measureFlight("EASY", true).highest).toBe(0);
  });

  test("stays low if it is not far", () => {
    expect(measureFlight("EASY", false, [5, 6]).highest).toBe(0);
  });
});

describe("whoever takes something from somebody", () => {
  const pad = 9;
  const turfs = [{ pad, owner: 1, takeoverPrice: 12 }];
  const turn = { figure: 0, stepsLeft: 0 };
  const board = createBoard([pad, 40, 60], { turfs, turn });
  const toll = {
    type: "TOLL_PAID",
    figure: 0,
    owner: 1,
    pad,
    amount: 3,
  } as const;
  /** How far the camera is away from this figure */
  const distanceTo = (
    { stage, figureAt }: ReturnType<typeof open>,
    figure = 0,
  ) => stage.view.camera.position.distanceTo(figureAt(figure));

  test.each([false, true])(
    "stays on the own pad, and the camera goes from one to the other (calm: %s)",
    (isCalm) => {
      const game = open(board);
      game.run(2000, isCalm);
      const places = [0, 1, 2].map((figure) => game.figureAt(figure).clone());
      const usual = distanceTo(game);
      const expectNobodyMoved = () => {
        for (const [figure, place] of places.entries()) {
          expect(game.figureAt(figure).distanceTo(place)).toBeLessThan(0.01);
        }
      };
      game.show.receive(board, [toll]);
      game.run(takerShownMs - 100, isCalm);
      expect(distanceTo(game, 0)).toBeLessThan(usual / 2);
      expect(game.show.projectSide(0)).toBeDefined();
      expect(game.show.projectSide(1)).toBeUndefined();
      expectNobodyMoved();

      game.run(300, isCalm);
      expect(distanceTo(game, 1)).toBeLessThan(usual / 2);
      expect(game.show.projectSide(1)).toBeDefined();
      expectNobodyMoved();

      game.run(waitMsOf(toll) + 1000, isCalm);
      expect(distanceTo(game, 0)).toBeCloseTo(usual, 0);
      expect(game.show.closeUp).toBeUndefined();
      expectNobodyMoved();
      expect(game.show.findStandings()).toEqual([pad, 40, 60]);
    },
  );

  test("does not disturb anybody who looks at the map", () => {
    const game = open(board);
    game.show.openMap(true);
    game.run(2000);
    const before = distanceTo(game);
    game.show.receive(board, [toll]);
    game.run(1000);
    expect(distanceTo(game)).toBeCloseTo(before);
    expect(game.show.closeUp).toBeUndefined();
  });
});

test.each(["EASY", "BRISK"] as const)(
  "the camera goes straight from one first turf to the next (%s)",
  (tempo) => {
    // Far apart, but both on the same side of the map
    const [one, other] = [22, 57];
    const start = { round: 1, phase: "ROLL", tempo } as const;
    const dealt = [
      { pad: one, owner: 0, takeoverPrice: 12 },
      { pad: other, owner: 1, takeoverPrice: 12 },
    ];
    const first = createBoard([0, 0], { ...start, turfs: dealt.slice(0, 1) });
    const second = createBoard([0, 0], { ...start, turfs: dealt });
    const game = open(createBoard([0, 0], start));
    const { camera } = game.stage.view;
    game.run(100);
    game.show.receive(first, [{ type: "TURF_DEALT", figure: 0, pad: one }]);
    // The server is late with the next one.
    game.run(
      waitMsOf({ type: "TURF_DEALT", figure: 0, pad: one }, tempo) + 400,
    );
    expect(game.show.overview).toBe(0);
    const from = camera.position.clone();
    game.show.receive(second, [{ type: "TURF_DEALT", figure: 1, pad: other }]);
    const way = [from];
    for (let ms = 0; ms < turfDealtMs + 100; ms += frameMs) {
      game.run(frameMs);
      way.push(camera.position.clone());
    }
    const to = way.at(-1) ?? from;
    game.run(1000);
    // It is there as soon as the flag falls.
    expect(camera.position.distanceTo(to)).toBeLessThan(0.05);

    const line = to.clone().sub(from).setY(0);
    const length = line.length();
    expect(length).toBeGreaterThan(16);
    line.normalize();
    const steps = way.map((place) => {
      const { x, z } = place.clone().sub(from);
      return { along: x * line.x + z * line.z, aside: x * line.z - z * line.x };
    });
    for (const [index, { along, aside }] of steps.entries()) {
      const before = steps[index - 1]?.along ?? 0;
      // Never sideways, and never in a jerk. It rises backwards only a bit.
      expect(Math.abs(aside)).toBeLessThan(length * 0.4);
      expect(Math.abs(along - before)).toBeLessThan(length * 0.08);
    }
  },
);
