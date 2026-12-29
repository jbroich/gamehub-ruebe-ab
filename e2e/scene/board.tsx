import "@fontsource/londrina-solid/latin-400.css";
import "@fontsource/londrina-solid/latin-900.css";
import "@fontsource-variable/outfit";
import { useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "../../src/client/style.css";
import "../../src/client/hud.css";
import { BoardScreen } from "../../src/client/BoardScreen.tsx";
import { BoardShow } from "../../src/client/scene/board/board-show.ts";
import { DistrictScene } from "../../src/client/scene/district-scene.ts";
import type {
  BoardEvent,
  BoardView,
  Decision,
  Dice,
} from "../../src/shared/board.ts";
import { gang } from "../../src/shared/gang.ts";
import { district as pads } from "../../src/shared/map.ts";
import type { PlayerView } from "../../src/shared/messages.ts";

export interface BoardRequest {
  /** Where the figures stand. The first one is the own. */
  readonly pads: readonly number[];
  readonly turn: number;
  /** What the own figure has to choose from, if it is its turn. */
  readonly dice?: Dice;
  /** Any other question for the own figure */
  readonly question?: Decision;
  /** Where soap lies */
  readonly soaps?: readonly number[];
  readonly isMapOpen?: boolean;
  /** How many of the turfs already belong to somebody, from 0 to 1 */
  readonly claimed?: number;
  /** Something that happens, and how long ago it began, in milliseconds */
  readonly event?: BoardEvent;
  readonly ageMs?: number;
}

declare global {
  interface Window {
    drawBoard: (request: BoardRequest) => Promise<void>;
  }
}

const size = { width: innerWidth, height: innerHeight };

function createBoard(request: BoardRequest): BoardView {
  const { pads: places, turn, dice, claimed = 0.4, event, question } = request;
  // Before the first turn
  const isOpening = event?.type === "TURF_DEALT";
  const traded = event?.type === "TURFS_TRADED" ? event : undefined;
  const turfs = [...pads.entries()]
    .filter(([, { kind }]) => kind === "TURF")
    // The same ones every time, spread over the whole map
    .filter(
      ([pad], index) =>
        (index * 0.618) % 1 < claimed ||
        pad === traded?.taken ||
        pad === traded?.given,
    )
    .map(([pad], index) => ({
      pad,
      owner:
        event?.type === "TURF_LOCKED" && event.pad === pad
          ? event.figure
          : pad === traded?.taken
            ? traded.other
            : pad === traded?.given
              ? traded.figure
              : index % places.length,
      takeoverPrice: 12,
      ...(index % 5 === 0 && { isExtended: true as const }),
    }));
  return {
    you: 0,
    round: isOpening ? 1 : 3,
    rounds: 8,
    tempo: "NORMAL",
    phase: "ROLL",
    order: [...places.keys()],
    figures: places.map((pad, figure) => ({ pad, cash: 6 + figure * 3 })),
    turfs,
    ...(!isOpening && {
      turn: { figure: turn, stepsLeft: 0, ...(dice && { dice }) },
    }),
    ...(request.soaps && { soaps: request.soaps }),
    ...(question && { decision: { ...question, remainingMs: 20_000 } }),
    ...(dice &&
      turn === 0 && {
        decision: {
          kind: "DIE" as const,
          options: [...new Set(dice)],
          fallback: dice[0],
          remainingMs: 20_000,
        },
      }),
  };
}

/** What the server says after the event. Otherwise, the show would not play it. */
function applyEvent(board: BoardView, event: BoardEvent): BoardView {
  if (event.type === "TURF_LOCKED") {
    const { pad, until } = event;
    const turfs = board.turfs.map((turf) =>
      turf.pad === pad ? { ...turf, lockedUntil: until } : turf,
    );
    return { ...board, turfs };
  }
  if (event.type === "GLUE_SPILLED") {
    const figures = board.figures.map((figure, number) =>
      number === event.other ? { ...figure, isStuck: true as const } : figure,
    );
    return { ...board, figures };
  }
  if (event.type === "TURF_TAKEN_OVER") {
    const { pad, figure } = event;
    const others = board.turfs.filter((turf) => turf.pad !== pad);
    const taken = { pad, owner: figure, takeoverPrice: 16 };
    return { ...board, turfs: [...others, taken] };
  }
  if (event.type === "SOAP_LAID") return { ...board, soaps: [event.pad] };
  if (event.type === "TURFS_TRADED") {
    const { figure, other, taken, given } = event;
    const owners = new Map([
      [taken, figure],
      [given, other],
    ]);
    const turfs = board.turfs.map((turf) => ({
      ...turf,
      owner: owners.get(turf.pad) ?? turf.owner,
    }));
    return { ...board, turfs };
  }
  // Nothing of that stays on the board.
  const fleetingTypes: readonly BoardEvent["type"][] = [
    "LONG_FINGERS_USED",
    "SOAP_SLIPPED",
    "LOADED_DIE_USED",
    "BET_PLACED",
    "BET_WON",
  ];
  if (fleetingTypes.includes(event.type)) return board;
  if (event.type === "TOLL_PAID" || event.type === "DUEL_WON") return board;
  if (event.type === "TURF_DEALT") {
    const { pad, figure } = event;
    return { ...board, turfs: [{ pad, owner: figure, takeoverPrice: 12 }] };
  }
  throw new Error(`Nobody knows what comes of ${event.type}`);
}

/** Player 0 is Zunder, because the chili is the easiest to recognize. */
const characters = [1, 0, 2, 3, 4, 5];

function createPlayers(count: number): PlayerView[] {
  return Array.from({ length: count }, (_, figure) => {
    const character = characters[figure] ?? 0;
    return {
      name: figure ? (gang[character]?.name ?? "") : "Boss",
      bot: figure > 0,
      host: figure === 0,
      you: figure === 0,
      joined: true,
      present: true,
      figure,
      character,
    };
  });
}

function Picture({
  scene,
  canvas,
  show,
  board,
  isMapOpen,
  watch,
  onDrawn,
}: {
  scene: DistrictScene;
  canvas: HTMLCanvasElement;
  show: BoardShow;
  board: BoardView;
  isMapOpen: boolean;
  /** Lets time pass until the moment of the picture */
  watch: () => readonly BoardEvent[];
  onDrawn: () => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [running, setRunning] = useState<readonly BoardEvent[]>([]);
  useLayoutEffect(() => {
    stage.current?.replaceChildren(canvas);
    // Everything around the scene has to be measured first.
    const timer = setTimeout(() => {
      show.openMap(isMapOpen);
      for (let frame = 0; frame < 3; frame++) {
        scene.advance(0.05);
        scene.view.cut();
      }
      setRunning(watch());
      scene.advance(0);
      scene.render();
      requestAnimationFrame(() => requestAnimationFrame(onDrawn));
    }, 300);
    return () => clearTimeout(timer);
  }, [scene, canvas, show, isMapOpen, watch, onDrawn]);
  return (
    <>
      <div ref={stage} className="stage live" />
      <BoardScreen
        board={board}
        players={createPlayers(board.figures.length)}
        events={[]}
        running={running}
        receivedAt={performance.now()}
        show={show}
        host={null}
        send={() => undefined}
      />
    </>
  );
}

const root = createRoot(document.getElementById("root") as HTMLElement);

window.drawBoard = async (request) => {
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", {
    depth: false,
    // The picture is taken later than it was drawn.
    preserveDrawingBuffer: true,
  });
  if (!context) throw new Error("WebGL 2 is missing");
  const scene = new DistrictScene(canvas, context);
  scene.resize(size.width, size.height);
  const board = createBoard(request);
  let now = 0;
  const looks = request.pads.map((_, figure) => characters[figure] ?? 0);
  const show = new BoardShow(scene, board, looks, () => now);
  // Nobody has time to blink or to wave in a picture like this.
  now = 10_000;
  const watch = () => {
    const { event, ageMs = 0 } = request;
    if (!event) return [];
    show.receive(applyEvent(board, event), [event]);
    const step = 40;
    for (let age = 0; age < ageMs; age += step) {
      now += step;
      scene.advance(step / 1000);
    }
    return show.running.map((cue) => cue.event);
  };
  await new Promise<void>((resolve) => {
    root.render(
      <Picture
        scene={scene}
        canvas={canvas}
        show={show}
        board={board}
        isMapOpen={request.isMapOpen ?? false}
        watch={watch}
        onDrawn={resolve}
      />,
    );
  });
};
