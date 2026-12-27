/** Stages lie on top of each other in this order, the front one comes last. */
const layers = ["DISTRICT", "MINIGAME"] as const;
export type Layer = (typeof layers)[number];

/** The place of one stage in the pile, from when it opens until it closes. */
export interface Turn {
  /**
   * Building a scene blocks the page. So whoever is not visible anyway waits
   * until the stages in front of it are gone.
   */
  readonly mayBuild: boolean;
  /** Whether nothing in front hides this stage. */
  readonly mayDraw: boolean;
  /** Tells that the first picture is there. Only now, stages behind may stop. */
  show(): void;
  leave(): void;
}

/**
 * Makes sure that only one scene draws at a time, without any stage knowing the
 * others. The one behind keeps its last picture and everything it has built, so
 * it goes on at once as soon as the one in front is gone.
 */
export class Spotlight {
  readonly #turns = new Map<Turn, { layer: Layer; isShown: boolean }>();
  readonly #listeners = new Set<() => void>();

  enter(layer: Layer): Turn {
    const turns = this.#turns;
    const place = { layer, isShown: false };
    const isInFront = (other: { layer: Layer }) =>
      layers.indexOf(other.layer) > layers.indexOf(layer);
    const turn: Turn = {
      get mayBuild() {
        return ![...turns.values()].some(isInFront);
      },
      get mayDraw() {
        return ![...turns.values()].some(
          (other) => other.isShown && isInFront(other),
        );
      },
      show: () => {
        if (!turns.has(turn)) return;
        place.isShown = true;
        this.#tell();
      },
      leave: () => {
        if (turns.delete(turn)) this.#tell();
      },
    };
    turns.set(turn, place);
    this.#tell();
    return turn;
  }

  /** Which layer the player sees, if there is a picture at all. */
  get front(): Layer | undefined {
    const shown = [...this.#turns.values()].filter(({ isShown }) => isShown);
    return layers.findLast((layer) =>
      shown.some((place) => place.layer === layer),
    );
  }

  /** Calls `listener` after every change, until the returned function is called. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  #tell(): void {
    for (const listener of [...this.#listeners]) listener();
  }
}

/** There is only one page, so there is only one of these. */
export const spotlight = new Spotlight();
