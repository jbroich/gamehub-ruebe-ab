import { QualityControl } from "./quality.ts";
import { spotlight, type Turn } from "./spotlight.ts";

/** With fewer frames per second, nobody can jump over anything in time. */
const slowestGame = 12;
/** A computer may be busy for a moment, but not for so many measurements. */
const mostSlowMeasurements = 2;
/** Nobody measures a frame that takes this long, because it says enough. */
const frozenMs = 2500;

/** After a longer break, the scene goes on where it was instead of jumping. */
const longestStepSeconds = 0.05;

/** What this computer could do in the game before, see `QualityControl`. */
let usualHeight: number | undefined;

export interface Measurement {
  /** Missing until enough frames came together. */
  readonly framesPerSecond?: number;
  /** A calm scene is only drawn when something changes. */
  readonly isCalm: boolean;
  readonly width: number;
  readonly height: number;
}

/**
 * What a stage can show. A scene has no clock and never draws by itself, the
 * stage passes the time and says when to draw.
 */
export interface StageScene {
  /** Stops everything that only moves for the atmosphere. */
  isCalm: boolean;
  /** Loads the shaders, so that the first frame does not block the page. */
  prepare(): Promise<void>;
  /** Sets how many pixels are rendered. */
  resize(width: number, height: number): void;
  /** Lets time pass. Returns whether there is something new to draw. */
  advance(seconds: number): boolean;
  render(): unknown;
  /** Frees everything. The canvas cannot be used again afterwards. */
  dispose(): void;
}

export type CreateScene<Scene extends StageScene> = (
  canvas: HTMLCanvasElement,
  context: WebGL2RenderingContext,
) => Scene;

export interface StagePlan<Scene extends StageScene> {
  readonly createScene: CreateScene<Scene>;
  /**
   * A calm picture is fine without a graphics card. A game is not, there a frame
   * would take longer than a jump.
   */
  readonly needsGraphicsCard: boolean;
  readonly turn: Turn;
}

export interface StageListener<Scene extends StageScene> {
  /** The first picture is there, and from now on the scene can be used. */
  onReady: (scene: Scene) => void;
  onMeasure: (measurement: Measurement) => void;
  /** The graphics card gave up, so the last picture stays forever. */
  onLost: () => void;
  /** Even with the fewest pixels, a game is no fun on this computer. */
  onTooSlow: () => void;
}

/** The browser or the computer does not support what the scene needs. */
export class MissingGraphicsError extends Error {}

interface Graphics {
  readonly context: WebGL2RenderingContext;
  /** Without a graphics card, a single frame takes up to seconds. */
  readonly hasGraphicsCard: boolean;
}

function requestGraphics(
  canvas: HTMLCanvasElement,
  needsGraphicsCard: boolean,
): Graphics {
  // Three.js would write an error into the console if there was no context.
  const context = canvas.getContext("webgl2", {
    // The last step paints the whole canvas, so it needs neither of these.
    antialias: false,
    depth: false,
    powerPreference: "high-performance",
  });
  if (!context) throw new MissingGraphicsError("WebGL 2 is missing");
  const hasGraphicsCard = !isRenderedInSoftware(context);
  if (needsGraphicsCard && !hasGraphicsCard) {
    releaseGraphics(context);
    throw new MissingGraphicsError("There is no graphics card");
  }
  return { context, hasGraphicsCard };
}

/** Browsers only allow a few contexts and collect unused ones late. */
function releaseGraphics(context: WebGL2RenderingContext): void {
  context.getExtension("WEBGL_lose_context")?.loseContext();
}

/** Browsers do not say it clearly, only the name of the renderer tells. */
function isRenderedInSoftware(context: WebGL2RenderingContext): boolean {
  const names = context.getExtension("WEBGL_debug_renderer_info");
  const renderer: unknown = context.getParameter(
    names?.UNMASKED_RENDERER_WEBGL ?? context.RENDERER,
  );
  return /swiftshader|llvmpipe|basic render/i.test(String(renderer));
}

/** Resolves once everybody can see what is on the page so far. */
function waitForPaint(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => setTimeout(resolve));
  });
}

/** Resolves as soon as no other stage hides this one, or once it is over. */
function waitForTurn(turn: Turn, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const check = () => {
      if (!turn.mayBuild && !signal.aborted) return;
      stopListening();
      signal.removeEventListener("abort", check);
      resolve();
    };
    const stopListening = spotlight.subscribe(check);
    signal.addEventListener("abort", check);
    check();
  });
}

/**
 * Shows a living scene in `container` until the signal ends it.
 * @throws MissingGraphicsError if this browser cannot show it.
 */
export async function runStage<Scene extends StageScene>(
  container: HTMLElement,
  plan: StagePlan<Scene>,
  listener: StageListener<Scene>,
  signal: AbortSignal,
): Promise<void> {
  const { createScene, needsGraphicsCard, turn } = plan;
  await waitForTurn(turn, signal);
  // Building the scene blocks the page for a moment, the text comes first.
  await waitForPaint();
  if (signal.aborted) return;
  // Every run has its own canvas, because a freed one never works again. React
  // mounts everything twice during development.
  const canvas = document.createElement("canvas");
  const { context, hasGraphicsCard } = requestGraphics(
    canvas,
    needsGraphicsCard,
  );
  let scene: Scene | undefined;
  try {
    scene = createScene(canvas, context);
    await scene.prepare();
  } catch (error) {
    if (scene) scene.dispose();
    else releaseGraphics(context);
    throw error;
  }
  if (signal.aborted) return scene.dispose();
  container.append(canvas);
  const place = { container, hasGraphicsCard, turn, isGame: needsGraphicsCard };
  const stop = play(scene, place, listener);
  // It happens if the driver crashes or a computer has too much to do.
  canvas.addEventListener("webglcontextlost", listener.onLost, { signal });
  signal.addEventListener("abort", () => {
    stop();
    canvas.remove();
    scene.dispose();
  });
}

/** Draws whenever something changes and somebody can see it. */
function play<Scene extends StageScene>(
  scene: Scene,
  {
    container,
    hasGraphicsCard,
    turn,
    isGame,
  }: {
    container: HTMLElement;
    hasGraphicsCard: boolean;
    turn: Turn;
    isGame: boolean;
  },
  { onReady, onMeasure, onTooSlow }: StageListener<Scene>,
): () => void {
  const quality = new QualityControl(isGame ? usualHeight : undefined);
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let request: number | undefined;
  let lastFrameAt: number | undefined;
  let isOnScreen = true;
  let isReady = false;
  /** The time between two pictures only says something if both were drawn. */
  let wasDrawn = false;
  let slowMeasurements = 0;
  let aspect = 1;
  let shown = { width: 0, height: 0 };

  function report(framesPerSecond?: number): void {
    onMeasure({ framesPerSecond, isCalm: scene.isCalm, ...shown });
  }

  function applyMotion(): void {
    scene.isCalm = reducedMotion.matches || !hasGraphicsCard;
    report();
  }

  function fit(): void {
    const { clientWidth, clientHeight } = container;
    if (!clientWidth || !clientHeight) return;
    aspect = clientWidth / clientHeight;
    quality.fit(clientHeight, devicePixelRatio);
    if (!hasGraphicsCard) quality.useLeast();
  }

  /**
   * Returns whether the picture has a new size. That clears the canvas, so it
   * has to be drawn at once, or it would flicker while someone pulls the window.
   */
  function applySize(): boolean {
    const { height } = quality;
    const width = Math.round(height * aspect);
    if (width === shown.width && height === shown.height) return false;
    shown = { width, height };
    scene.resize(width, height);
    report();
    return true;
  }

  function draw(now: number): void {
    request = requestAnimationFrame(draw);
    const passedMs = lastFrameAt === undefined ? 0 : now - lastFrameAt;
    lastFrameAt = now;
    const isResized = applySize();
    const hasChanged = scene.advance(
      Math.min(passedMs / 1000, longestStepSeconds),
    );
    if (!hasChanged && !isResized) {
      wasDrawn = false;
      return;
    }
    scene.render();
    if (!isReady) {
      isReady = true;
      turn.show();
      onReady(scene);
    }
    // The measurement may change the size, but it was made with this one.
    const { isLeast } = quality;
    const framesPerSecond = wasDrawn ? quality.addFrame(passedMs) : undefined;
    if (framesPerSecond !== undefined) judge(framesPerSecond, isLeast);
    else if (wasDrawn && passedMs > frozenMs) judge(1000 / passedMs, true);
    wasDrawn = true;
  }

  function judge(framesPerSecond: number, isLeast: boolean): void {
    report(framesPerSecond);
    const isTooSlow = isLeast && framesPerSecond < slowestGame;
    slowMeasurements = isTooSlow ? slowMeasurements + 1 : 0;
    if (isGame && slowMeasurements >= mostSlowMeasurements) onTooSlow();
  }

  /** Pauses while nobody can see the scene. */
  function updateRunning(): void {
    const isVisible = isOnScreen && !document.hidden && turn.mayDraw;
    if (isVisible === (request !== undefined)) return;
    if (isVisible) {
      lastFrameAt = undefined;
      wasDrawn = false;
      request = requestAnimationFrame(draw);
    } else if (request !== undefined) {
      cancelAnimationFrame(request);
      request = undefined;
    }
  }

  const sizeObserver = new ResizeObserver(fit);
  const visibilityObserver = new IntersectionObserver(([entry]) => {
    isOnScreen = entry?.isIntersecting ?? true;
    updateRunning();
  });
  applyMotion();
  fit();
  sizeObserver.observe(container);
  visibilityObserver.observe(container);
  reducedMotion.addEventListener("change", applyMotion);
  document.addEventListener("visibilitychange", updateRunning);
  const stopWatchingOthers = spotlight.subscribe(updateRunning);
  updateRunning();

  return () => {
    // A scene that was never seen says nothing about this computer.
    if (isGame && isReady) usualHeight = quality.usualHeight;
    if (request !== undefined) cancelAnimationFrame(request);
    sizeObserver.disconnect();
    visibilityObserver.disconnect();
    reducedMotion.removeEventListener("change", applyMotion);
    document.removeEventListener("visibilitychange", updateRunning);
    stopWatchingOthers();
  };
}
