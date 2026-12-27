import { DistrictScene } from "./district-scene.ts";
import { QualityControl } from "./quality.ts";

/** After a longer break, the scene goes on where it was instead of jumping. */
const longestStepSeconds = 0.05;

export interface Measurement {
  /** Missing until enough frames came together. */
  readonly framesPerSecond?: number;
  /** A calm scene is only drawn when something changes. */
  readonly isCalm: boolean;
  readonly width: number;
  readonly height: number;
}

export interface StageListener {
  /** The first picture is there, and from now on the scene can be used. */
  onReady: (scene: DistrictScene) => void;
  onMeasure: (measurement: Measurement) => void;
}

/** The browser or the computer does not support what the scene needs. */
export class MissingGraphicsError extends Error {}

interface Graphics {
  readonly context: WebGL2RenderingContext;
  /** Without a graphics card, a single frame takes up to seconds. */
  readonly hasGraphicsCard: boolean;
}

function requestGraphics(canvas: HTMLCanvasElement): Graphics {
  // Three.js would write an error into the console if there was no context.
  const context = canvas.getContext("webgl2", {
    // The last step paints the whole canvas, so it needs neither of these.
    antialias: false,
    depth: false,
    powerPreference: "high-performance",
  });
  if (!context) throw new MissingGraphicsError("WebGL 2 is missing");
  return { context, hasGraphicsCard: !isRenderedInSoftware(context) };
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

/**
 * Shows the living district in `container` until the signal ends it.
 * @throws MissingGraphicsError if this browser cannot show it.
 */
export async function runStage(
  container: HTMLElement,
  listener: StageListener,
  signal: AbortSignal,
): Promise<void> {
  // Building the scene blocks the page for a moment, the text comes first.
  await waitForPaint();
  if (signal.aborted) return;
  // Every run has its own canvas, because a freed one never works again. React
  // mounts everything twice during development.
  const canvas = document.createElement("canvas");
  const { context, hasGraphicsCard } = requestGraphics(canvas);
  const scene = new DistrictScene(canvas, context);
  try {
    await scene.prepare();
  } catch (error) {
    scene.dispose();
    throw error;
  }
  if (signal.aborted) return scene.dispose();
  container.append(canvas);
  const stop = play(scene, container, hasGraphicsCard, listener);
  signal.addEventListener("abort", () => {
    stop();
    canvas.remove();
    scene.dispose();
  });
}

/** Draws whenever something changes and somebody can see it. */
function play(
  scene: DistrictScene,
  container: HTMLElement,
  hasGraphicsCard: boolean,
  { onReady, onMeasure }: StageListener,
): () => void {
  const quality = new QualityControl();
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let request: number | undefined;
  let lastFrameAt: number | undefined;
  let isOnScreen = true;
  let isReady = false;
  /** The time between two pictures only says something if both were drawn. */
  let wasDrawn = false;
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
      onReady(scene);
    }
    const framesPerSecond = wasDrawn ? quality.addFrame(passedMs) : undefined;
    if (framesPerSecond !== undefined) report(framesPerSecond);
    wasDrawn = true;
  }

  /** Pauses while nobody can see the scene. */
  function updateRunning(): void {
    const isVisible = isOnScreen && !document.hidden;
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
  updateRunning();

  return () => {
    if (request !== undefined) cancelAnimationFrame(request);
    sizeObserver.disconnect();
    visibilityObserver.disconnect();
    reducedMotion.removeEventListener("change", applyMotion);
    document.removeEventListener("visibilitychange", updateRunning);
  };
}
