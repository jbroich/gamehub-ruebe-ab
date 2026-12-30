import { useSyncExternalStore } from "react";
import { FullScreen, type Display } from "./full-screen.ts";
import { isTouch } from "./use-touch.ts";

/** Older Safari still has its own names for it. */
interface OldRoot {
  webkitRequestFullscreen?: () => Promise<void> | undefined;
}
interface OldDocument {
  webkitExitFullscreen?: () => Promise<void> | undefined;
  webkitFullscreenElement?: Element | null;
}
/** TypeScript leaves it out, because Safari does not have it. */
interface TurnableOrientation {
  lock?: (orientation: "landscape") => Promise<void>;
}

const storageKey = "auf-die-kresse.full-screen";

function openDisplay(): Display {
  const root: HTMLElement & OldRoot = document.documentElement;
  const page: Document & OldDocument = document;
  // Typed as always there, but iPhones do not have it.
  const modern = root.requestFullscreen as
    HTMLElement["requestFullscreen"] | undefined;
  const old = root.webkitRequestFullscreen;
  // From the home screen of an iPhone, everything is in full screen anyway.
  const isFromHome = "standalone" in navigator && navigator.standalone === true;
  const enter = modern
    ? () => modern.call(root, { navigationUI: "hide" })
    : old && (async () => old.call(root));
  return {
    enter: isFromHome ? undefined : enter,
    async leave() {
      await (page.exitFullscreen?.() ?? page.webkitExitFullscreen?.());
    },
    isFull: () =>
      Boolean(page.fullscreenElement ?? page.webkitFullscreenElement),
    isTouch,
    isHidden: () => page.hidden,
    async lockSideways() {
      const orientation: TurnableOrientation | undefined = screen.orientation;
      await orientation?.lock?.("landscape");
    },
    read() {
      try {
        return localStorage.getItem(storageKey);
      } catch {
        return null;
      }
    },
    write(value) {
      try {
        localStorage.setItem(storageKey, value);
      } catch {
        // Without a memory, it counts for this visit.
      }
    },
  };
}

let shared: FullScreen | undefined;

/** The one of this page. The browser is not asked before somebody needs it. */
function findFullScreen(): FullScreen {
  shared ??= new FullScreen(openDisplay());
  return shared;
}

/** Has to be called once. From then on, the first tap leads to full screen. */
export function startFullScreen(): void {
  const fullScreen = findFullScreen();
  document.addEventListener(
    "click",
    ({ target }) => {
      // The own button says itself what it wants, and a text field would lose
      // its keyboard.
      const isOwn = target instanceof Element && target.closest(exceptions);
      if (!isOwn) fullScreen.tap();
    },
    true,
  );
  for (const type of ["fullscreenchange", "webkitfullscreenchange"]) {
    document.addEventListener(type, () => fullScreen.notice());
  }
}
const exceptions = "input:not([type=range], [type=radio]), [data-full-screen]";

export function useFullScreen(): {
  readonly isPossible: boolean;
  readonly isFull: boolean;
  readonly toggle: () => void;
} {
  const fullScreen = findFullScreen();
  const isFull = useSyncExternalStore(
    fullScreen.subscribe,
    () => fullScreen.isFull,
    () => false,
  );
  const { isPossible } = fullScreen;
  return { isPossible, isFull, toggle: () => fullScreen.toggle() };
}
