import { InkRenderer } from "../ink/ink-renderer.ts";
import type { StageScene } from "../stage.ts";
import type { MinigameCamera } from "./minigame-camera.ts";
import { MinigameScene, type MinigameSceneOptions } from "./minigame-scene.ts";

/** What a scene is built for. Only its identity counts. */
export type Occasion = object;

/**
 * Shows the scenes of a minigame one after the other: first the examples, then
 * the game. All of them share one renderer, because its shadows and shaders take
 * more memory than any scenery. The next one is built out of sight.
 */
export class Theater implements StageScene {
  readonly #canvas: HTMLCanvasElement;
  readonly #context: WebGL2RenderingContext;
  readonly #renderer: InkRenderer;
  readonly #findOccasion: () => Occasion;
  readonly #scenes = new Map<Occasion, MinigameScene>();
  #shown: { occasion: Occasion; scene: MinigameScene };
  #size = { width: 0, height: 0 };
  #isCalm = false;

  /**
   * @param findOccasion Is asked for every frame. As long as there is no scene
   * for the answer, the one before stays.
   */
  constructor(
    canvas: HTMLCanvasElement,
    context: WebGL2RenderingContext,
    findOccasion: () => Occasion,
    options: MinigameSceneOptions,
  ) {
    this.#canvas = canvas;
    this.#context = context;
    this.#findOccasion = findOccasion;
    this.#renderer = new InkRenderer(canvas, context);
    const occasion = findOccasion();
    this.#shown = { occasion, scene: this.#create(occasion, options) };
  }

  /** Of the scene that is to be seen right now. */
  get camera(): MinigameCamera {
    return this.#shown.scene.camera;
  }

  get isCalm(): boolean {
    return this.#isCalm;
  }

  set isCalm(isCalm: boolean) {
    this.#isCalm = isCalm;
    for (const scene of this.#scenes.values()) scene.isCalm = isCalm;
  }

  prepare(): Promise<void> {
    return this.#shown.scene.prepare();
  }

  /** Blocks the page for a moment, so something should cover it. */
  async build(
    occasion: Occasion,
    options: MinigameSceneOptions,
  ): Promise<void> {
    if (this.#scenes.has(occasion)) return;
    const scene = this.#create(occasion, options);
    scene.isVisible = false;
    await scene.prepare();
  }

  /** Frees every scene that nobody will see again. */
  keepOnly(occasion: Occasion): void {
    for (const other of [...this.#scenes.keys()]) {
      if (other !== occasion) this.#discard(other);
    }
  }

  resize(width: number, height: number): void {
    this.#size = { width, height };
    this.#shown.scene.resize(width, height);
  }

  advance(seconds: number): boolean {
    const occasion = this.#findOccasion();
    const next = this.#scenes.get(occasion);
    if (next && next !== this.#shown.scene) this.#change(occasion, next);
    return this.#shown.scene.advance(seconds);
  }

  render(): unknown {
    return this.#shown.scene.render();
  }

  dispose(): void {
    for (const occasion of [...this.#scenes.keys()]) this.#discard(occasion);
    this.#renderer.dispose();
  }

  #create(occasion: Occasion, options: MinigameSceneOptions): MinigameScene {
    const scene = new MinigameScene(
      this.#canvas,
      this.#context,
      options,
      this.#renderer,
    );
    scene.isCalm = this.#isCalm;
    this.#scenes.set(occasion, scene);
    return scene;
  }

  #change(occasion: Occasion, scene: MinigameScene): void {
    const { width, height } = this.#size;
    // An example never comes back. The next one is a new one.
    this.#discard(this.#shown.occasion);
    scene.isVisible = true;
    if (width > 0) scene.resize(width, height);
    this.#shown = { occasion, scene };
  }

  #discard(occasion: Occasion): void {
    this.#scenes.get(occasion)?.dispose();
    this.#scenes.delete(occasion);
  }
}
