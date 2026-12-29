import "@fontsource/londrina-solid/latin-400.css";
import "@fontsource/londrina-solid/latin-900.css";
import "@fontsource-variable/outfit";
import { useLayoutEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import "../../src/client/style.css";
import "../../src/client/hud.css";
import { BoardScreen } from "../../src/client/BoardScreen.tsx";
import { BoardShow } from "../../src/client/scene/board/board-show.ts";
import type { Clarity } from "../../src/client/scene/district/emphasis.ts";
import { DistrictScene } from "../../src/client/scene/district-scene.ts";
import type { BoardView, Dice } from "../../src/shared/board.ts";
import { gang } from "../../src/shared/gang.ts";
import { district as pads } from "../../src/shared/map.ts";
import type { PlayerView } from "../../src/shared/messages.ts";

export interface BoardRequest {
  readonly clarity?: Clarity;
  /** Where the figures stand. The first one is the own. */
  readonly pads: readonly number[];
  readonly turn: number;
  /** What the own figure has to choose from, if it is its turn. */
  readonly dice?: Dice;
  readonly isMapOpen?: boolean;
  /** How many of the turfs already belong to somebody, from 0 to 1 */
  readonly claimed?: number;
}

declare global {
  interface Window {
    drawBoard: (request: BoardRequest) => Promise<void>;
  }
}

const size = { width: innerWidth, height: innerHeight };

function createBoard(request: BoardRequest): BoardView {
  const { pads: places, turn, dice, claimed = 0.4 } = request;
  const turfs = [...pads.entries()]
    .filter(([, { kind }]) => kind === "TURF")
    // The same ones every time, spread over the whole map
    .filter((_, index) => (index * 0.618) % 1 < claimed)
    .map(([pad], index) => ({
      pad,
      owner: index % places.length,
      takeoverPrice: 12,
      ...(index % 5 === 0 && { isExtended: true as const }),
    }));
  return {
    you: 0,
    round: 3,
    rounds: 8,
    tempo: "NORMAL",
    phase: "ROLL",
    order: [...places.keys()],
    figures: places.map((pad, figure) => ({ pad, cash: 6 + figure * 3 })),
    turfs,
    turn: { figure: turn, stepsLeft: 0, ...(dice && { dice }) },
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
  onDrawn,
}: {
  scene: DistrictScene;
  canvas: HTMLCanvasElement;
  show: BoardShow;
  board: BoardView;
  isMapOpen: boolean;
  onDrawn: () => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    stage.current?.replaceChildren(canvas);
    // Everything around the scene has to be measured first.
    const timer = setTimeout(() => {
      show.openMap(isMapOpen);
      for (let frame = 0; frame < 3; frame++) {
        scene.advance(0.05);
        scene.view.cut();
      }
      scene.advance(0);
      scene.render();
      onDrawn();
    }, 300);
    return () => clearTimeout(timer);
  }, [scene, canvas, show, isMapOpen, onDrawn]);
  return (
    <>
      <div ref={stage} className="stage live" />
      <BoardScreen
        board={board}
        players={createPlayers(board.figures.length)}
        events={[]}
        running={[]}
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
  const scene = new DistrictScene(canvas, context, request.clarity);
  scene.resize(size.width, size.height);
  const board = createBoard(request);
  let now = 0;
  const looks = request.pads.map((_, figure) => characters[figure] ?? 0);
  const show = new BoardShow(scene, board, looks, () => now);
  // Nobody has time to blink or to wave in a picture like this.
  now = 10_000;
  await new Promise<void>((resolve) => {
    root.render(
      <Picture
        scene={scene}
        canvas={canvas}
        show={show}
        board={board}
        isMapOpen={request.isMapOpen ?? false}
        onDrawn={resolve}
      />,
    );
  });
};
