// Phones say how large the page is, and then something still covers the edges:
// the bar of the browser, the line to swipe on, a camera, or the app that shows
// the page. So the game stands in a frame that is only as large as what can
// really be seen, and measures everything in it. See `phone.css` for the frame.

/** How much is missing on each side, in pixels. */
export interface Cuts {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

/** In pixels of the page, such as a `DOMRect`. */
export interface Area {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

/** Less than this is an app that is just being opened or closed. */
const leastShare = 0.4;

/**
 * What is missing of the page.
 * @param seen All the areas that somebody calls visible. The smallest counts.
 */
export function findCuts(page: Area, seen: readonly Area[]): Cuts {
  const [width, height] = [page.right - page.left, page.bottom - page.top];
  const cuts = { top: 0, right: 0, bottom: 0, left: 0 };
  for (const area of seen) {
    const isUsable =
      area.right - area.left >= width * leastShare &&
      area.bottom - area.top >= height * leastShare;
    if (!isUsable) continue;
    cuts.top = Math.max(cuts.top, area.top - page.top);
    cuts.left = Math.max(cuts.left, area.left - page.left);
    cuts.right = Math.max(cuts.right, page.right - area.right);
    cuts.bottom = Math.max(cuts.bottom, page.bottom - area.bottom);
  }
  return cuts;
}

/** Somebody has zoomed in on purpose, which is no edge that covers anything. */
const zoomed = 1.01;

/** Has to be called once, before anything is drawn. */
export function startVisibleArea(): void {
  const { style } = document.documentElement;
  // Lies outside of the frame, as large as the browser says the page is.
  const probe = document.createElement("div");
  probe.className = "page-probe";
  document.documentElement.append(probe);
  let clipped: Area | undefined;

  const measure = () => {
    if (!hasFrame()) {
      // With a mouse, the window itself is the frame.
      for (const name of ["--wide", "--high"]) style.removeProperty(name);
      return;
    }
    const page = probe.getBoundingClientRect();
    // Nothing is around a page in full screen, whatever was there before.
    const isAlone = document.fullscreenElement !== null;
    const seen: Area[] = clipped && !isAlone ? [clipped] : [];
    const view = visualViewport;
    if (view && view.scale < zoomed && !isAlone) {
      const { offsetTop: top, offsetLeft: left, width, height } = view;
      seen.push({ top, left, right: left + width, bottom: top + height });
    }
    for (const [side, cut] of Object.entries(findCuts(page, seen))) {
      style.setProperty(`--cut-${side}`, `${cut}px`);
    }
    const { width, height } = document.body.getBoundingClientRect();
    if (width === 0 || height === 0) return;
    style.setProperty("--wide", `${width / 100}px`);
    style.setProperty("--high", `${height / 100}px`);
  };
  measure();
  new ResizeObserver(measure).observe(document.body);
  visualViewport?.addEventListener("resize", measure);
  addEventListener("resize", measure);
  document.addEventListener("fullscreenchange", measure);

  // Only this knows what an app cuts off that shows the page inside of itself.
  const observer = new IntersectionObserver(
    (entries) => {
      const entry = entries.at(-1);
      const isCut = entry?.isIntersecting && entry.intersectionRatio < 1;
      clipped = isCut ? entry.intersectionRect : undefined;
      measure();
    },
    { threshold: Array.from({ length: 101 }, (_, share) => share / 100) },
  );
  observer.observe(probe);

  // It only speaks up if the share changes. A page that could be seen as a whole
  // and gets larger, such as in full screen, can still be seen as a whole. So
  // whatever was measured before is forgotten, and it has to look again.
  new ResizeObserver(() => {
    clipped = undefined;
    observer.unobserve(probe);
    observer.observe(probe);
    measure();
  }).observe(probe);
}

function hasFrame(): boolean {
  return document.documentElement.dataset["input"] === "touch";
}

/** The area that the game fills. */
export function findFrame(): DOMRect {
  return hasFrame()
    ? document.body.getBoundingClientRect()
    : new DOMRect(0, 0, innerWidth, innerHeight);
}
