import { type Area, district } from "../../../shared/map.ts";
import type { BoardShow, ScreenPoint } from "./board-show.ts";
import { paymentsIn } from "./payments.ts";
import { countHandedOver } from "./timing.ts";
import { type LabelBox, spreadLabels } from "./spread-labels.ts";

/** Where an area has its name on the map, above everybody who may stand there */
const areaPlaces: Partial<
  Record<Area, readonly [x: number, y: number, z: number]>
> = {
  COLD_STORE: [-18.7, 4.7, -1],
  MARKET: [-1, 6.3, -1],
  PORT: [20.5, 8.2, -1],
  GREENHOUSE: [-18.5, 3.8, 14.6],
  FOOD_ALLEY: [0, 4.2, 15.2],
  SCRAPYARD: [19.5, 3.4, 14.6],
};
/** From here to the whole map, the names of the areas appear. */
const areasFrom = 0.66;

/** Up by twice their own height, because the name is right above the head. */
const paymentLift = -2;
/** In meters above the head */
const paymentHeight = { from: 0.4, to: 1.9 };

/** To the side of the window, in pixels */
const closeMargin = 12;

interface Sign extends LabelBox {
  readonly element: HTMLElement;
  shownPlace: string;
}

/**
 * Moves the labels to where the things in the scene are. Works on the elements
 * directly, because that happens with every frame.
 */
export class SignPainter {
  readonly #layer: HTMLElement;
  readonly #show: BoardShow;
  readonly #signs = new Map<Element, Sign>();
  readonly #names: Sign[] = [];
  readonly #marks: Sign[] = [];
  readonly #areas: Sign[] = [];
  readonly #payments: Sign[] = [];
  /** Everything that must not hide each other. The first ones stay in place. */
  #spread: Sign[] = [];
  readonly #sizes: ResizeObserver;
  readonly #changes: MutationObserver;
  #width = 0;
  #height = 0;
  /** What the server had said when the layer last got its standings. */
  #toldRevision: number | undefined;

  constructor(layer: HTMLElement, show: BoardShow) {
    this.#layer = layer;
    this.#show = show;
    // Asking for a size during a frame would make the browser lay out the page.
    this.#sizes = new ResizeObserver((entries) => {
      for (const { target } of entries) this.#measure(target as HTMLElement);
    });
    this.#sizes.observe(layer);
    this.#changes = new MutationObserver(() => this.#collect());
    this.#changes.observe(layer, { childList: true });
    this.#collect();
  }

  close(): void {
    this.#sizes.disconnect();
    this.#changes.disconnect();
  }

  #measure(element: HTMLElement): void {
    const { offsetWidth, offsetHeight } = element;
    if (element === this.#layer) {
      this.#width = offsetWidth;
      this.#height = offsetHeight;
      return;
    }
    const sign = this.#signs.get(element);
    if (!sign) return;
    sign.width = offsetWidth;
    sign.height = offsetHeight;
  }

  /** Options come and go, everything else stays. */
  #collect(): void {
    const collect = (signs: Sign[], selector: string, direction: -1 | 1) => {
      signs.length = 0;
      for (const element of this.#layer.querySelectorAll(selector)) {
        if (element instanceof HTMLElement) {
          signs.push(this.#signOf(element, direction));
        }
      }
    };
    collect(this.#names, "[data-name]", -1);
    collect(this.#marks, "[data-mark]", 1);
    collect(this.#areas, "[data-area]", -1);
    collect(this.#payments, "[data-payment]", -1);
    this.#spread = [...this.#areas, ...this.#marks, ...this.#names];
    for (const [element] of this.#signs) {
      if (element.isConnected) continue;
      this.#sizes.unobserve(element);
      this.#signs.delete(element);
    }
  }

  #signOf(element: HTMLElement, direction: -1 | 1): Sign {
    const known = this.#signs.get(element);
    if (known) return known;
    const sign = {
      element,
      direction,
      shownPlace: "",
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      isVisible: false,
    };
    this.#signs.set(element, sign);
    this.#sizes.observe(element);
    return sign;
  }

  /** Call it for every frame, once the camera has moved. */
  paint(): void {
    const show = this.#show;
    const { overview } = show;
    for (const [figure, sign] of this.#names.entries()) {
      this.#place(sign, show.projectHead(figure), -1);
      const steps = show.stepsLeftOf(figure);
      const counter = sign.element.lastElementChild;
      const text = steps > 0 ? `noch ${steps}` : "";
      if (counter && counter.textContent !== text) counter.textContent = text;
    }
    for (const sign of this.#marks) this.#placeMark(sign);
    for (const sign of this.#areas) {
      const place = areaPlaces[sign.element.dataset["area"] as Area];
      const isShown = place && overview > areasFrom;
      this.#place(sign, isShown ? show.project(...place) : undefined, -1);
    }
    spreadLabels(this.#spread);
    for (const sign of this.#spread) this.#move(sign);
    this.#paintPayments();
    this.#tellStandings();
  }

  #placeMark(sign: Sign): void {
    const pad = district[Number(sign.element.dataset["mark"])];
    if (!pad) return;
    const point = this.#show.project(pad.x, pad.y, pad.z + 1);
    this.#place(sign, point, 0);
  }

  /** @param lift How many of its heights the label moves down, or up if below 0. */
  #place(sign: Sign, point: ScreenPoint | undefined, lift: number): void {
    const isInside =
      point && point.x > 0 && point.x < 1 && point.y > 0 && point.y < 1;
    sign.isVisible = isInside === true;
    if (!isInside) return;
    sign.x = point.x * this.#width;
    sign.y = point.y * this.#height + lift * sign.height;
  }

  #move(sign: Sign): void {
    const { element, isVisible, x, y, width } = sign;
    const place = isVisible
      ? `translate(${Math.round(x - width / 2)}px, ${Math.round(y)}px)`
      : "";
    if (place === sign.shownPlace) return;
    sign.shownPlace = place;
    element.style.visibility = isVisible ? "visible" : "hidden";
    if (isVisible) element.style.transform = place;
  }

  /** The amounts rise from the heads of those who win or lose something. */
  #paintPayments(): void {
    let used = 0;
    for (const cue of this.#show.running) {
      const closeUp = this.#show.closeUp;
      const isClose = closeUp?.cue === cue;
      for (const payment of paymentsIn(cue.event)) {
        const { figure } = payment;
        if (isClose && figure !== closeUp.figure) continue;
        // It grows with every bundle that is gone or there.
        const amount =
          isClose && cue.event.type !== "TURF_TAKEN_OVER"
            ? Math.sign(payment.amount) *
              countHandedOver(
                Math.abs(payment.amount),
                closeUp.isGiving,
                this.#show.ageOf(cue),
              )
            : payment.amount;
        if (amount === 0) continue;
        const sign = this.#payments[used];
        if (!sign) return;
        used++;
        const progress = this.#show.progressOf(cue);
        const { from, to } = paymentHeight;
        const height = from + (to - from) * progress;
        const side = this.#show.projectSide(figure);
        const point = side ?? this.#show.projectHead(figure, height);
        this.#place(sign, point, side ? 0 : paymentLift);
        sign.element.classList.toggle("close", side !== undefined);
        const text = amount > 0 ? `+${amount}` : `−${-amount}`;
        if (sign.element.textContent !== text) {
          sign.element.textContent = text;
          sign.element.classList.toggle("loss", amount < 0);
        }
        // Small windows cut it off otherwise.
        if (side && sign.isVisible) {
          const least = sign.width / 2 + closeMargin;
          sign.x = Math.max(least, Math.min(this.#width - least, sign.x));
        }
        const opacity = side ? 1 : Math.min(1, (1 - progress) * 4);
        sign.element.style.opacity = String(opacity);
        this.#move(sign);
      }
    }
    for (const sign of this.#payments.slice(used)) {
      sign.isVisible = false;
      this.#move(sign);
    }
  }

  /** Tells tests on which pads the figures in the scene really stand. */
  #tellStandings(): void {
    const { isAtRest, revision } = this.#show;
    const told = isAtRest ? revision : undefined;
    if (told === this.#toldRevision) return;
    this.#toldRevision = told;
    const standings = this.#show.findStandings();
    this.#layer.dataset["standings"] = standings?.join(" ") ?? "";
  }
}
