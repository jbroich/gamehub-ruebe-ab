import { BoardShow } from "../../src/client/scene/board/board-show.ts";
import { DistrictScene } from "../../src/client/scene/district-scene.ts";
import type { Clarity } from "../../src/client/scene/district/emphasis.ts";
import type { FrameStatistics } from "../../src/client/scene/ink/ink-renderer.ts";
import type { BoardView } from "../../src/shared/board.ts";
import { district as pads } from "../../src/shared/map.ts";

export interface DistrictRequest {
  readonly width: number;
  readonly height: number;
  /** Where the figures stand, by their number. Without any, the gang waits. */
  readonly pads?: readonly number[];
  /** Whose dice are in the air */
  readonly turn?: number;
  /** Which figure the camera shows, or the whole map without one. */
  readonly focus?: number;
  /** How far the player turned the camera, to the side and upwards */
  readonly look?: readonly [sideways: number, upwards: number];
  /** Whether half of the turfs already have a flag */
  readonly hasFlags?: boolean;
  /** Whether every other one of them has a watchtower, too */
  readonly hasTowers?: boolean;
  /** Lets the district live for a while before the picture is taken. */
  readonly seconds?: number;
  readonly format?: "image/png" | "image/webp";
  /** How strictly the board sorts what matters. Usually, it does not. */
  readonly clarity?: Clarity;
}

declare global {
  interface Window {
    drawDistrict: (
      request: DistrictRequest,
    ) => Promise<{ picture: string; statistics: FrameStatistics }>;
  }
}

function createBoard(request: DistrictRequest) {
  const { pads: places = [], turn, hasFlags, hasTowers } = request;
  const turfs = [...pads.entries()]
    .filter(([, { kind }]) => kind === "TURF")
    .filter((_, index) => hasFlags && index % 2 === 0)
    .map(([pad], index) => ({
      pad,
      owner: index % places.length,
      takeoverPrice: 0,
      ...(hasTowers && index % 2 === 0 && { isExtended: true as const }),
    }));
  const board: BoardView = {
    you: 0,
    round: 1,
    rounds: 5,
    tempo: "BRISK",
    phase: turn === undefined ? "PAD" : "ROLL",
    order: [...places.keys()],
    figures: places.map((pad) => ({ pad, cash: 10 })),
    turfs,
    ...(turn !== undefined && { turn: { figure: turn, stepsLeft: 0 } }),
  };
  return board;
}

window.drawDistrict = async (request) => {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", { depth: false });
  if (!context) throw new Error("WebGL 2 is missing");
  const scene = new DistrictScene(canvas, context, request.clarity);
  scene.resize(request.width, request.height);
  const { pads: places, focus, look, seconds = 0 } = request;
  if (places) {
    let now = 0;
    const characters = [...places.keys()];
    const show = new BoardShow(
      scene,
      createBoard(request),
      characters,
      () => now,
    );
    show.pointAt(focus);
    show.openMap(focus === undefined);
    // Nobody has time to blink or to wave in a picture like this.
    now = 10_000;
  } else if (focus === undefined) scene.view.showOverview();
  else scene.view.focusOn(scene.figures.ZUNDER.position);
  scene.advance(0);
  if (look) scene.view.turn(...look);
  for (let passed = 0; passed < seconds; passed += 0.05) scene.advance(0.05);
  scene.view.cut();
  scene.advance(0);
  const statistics = scene.render();
  // Has to happen in the same task, afterwards the browser clears the canvas.
  // At quality 1, WebP is lossless and smaller than PNG.
  const picture = canvas.toDataURL(request.format, 1);
  scene.dispose();
  return { picture, statistics };
};
