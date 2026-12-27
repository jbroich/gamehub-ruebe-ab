import type { Page } from "@playwright/test";

declare global {
  interface Window {
    graphics: {
      /** Browsers only allow a few of them, so none may be left behind. */
      countOpenContexts: () => number;
      /** How often something below this selector was drawn so far. */
      countDrawCalls: (selector: string) => number;
    };
  }
}

/**
 * Has to be called before the page is opened. Makes it believe that there is a
 * graphics card, because without one, a district stands still and a minigame
 * shows its flat picture. Then watches what is drawn.
 * @param options.isVisible Without it, draw calls are only counted. Browsers
 * that render in software need up to a second for a frame.
 */
export async function watchGraphics(
  page: Page,
  { isVisible = false } = {},
): Promise<void> {
  await page.addInitScript((draws) => {
    const contexts = new Set<WebGL2RenderingContext>();
    const drawCalls = new Map<unknown, number>();
    const { getContext } = HTMLCanvasElement.prototype;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      ...request: Parameters<typeof getContext>
    ) {
      const context = getContext.apply(this, request);
      if (context instanceof WebGL2RenderingContext) contexts.add(context);
      return context;
    } as typeof getContext;

    const graphics = WebGL2RenderingContext.prototype;
    const { getParameter, drawElements } = graphics;
    const nameOfRenderer = 0x9246;
    graphics.getParameter = function (name: number): unknown {
      if (name === nameOfRenderer) return "Some graphics card";
      return getParameter.call(this, name);
    };
    graphics.drawElements = function (...parameters) {
      drawCalls.set(this.canvas, (drawCalls.get(this.canvas) ?? 0) + 1);
      if (draws) drawElements.apply(this, parameters);
    };
    window.graphics = {
      countOpenContexts: () =>
        [...contexts].filter((context) => !context.isContextLost()).length,
      countDrawCalls: (selector) =>
        [...drawCalls]
          .filter(
            ([canvas]) =>
              canvas instanceof HTMLCanvasElement && canvas.closest(selector),
          )
          .reduce((sum, [, count]) => sum + count, 0),
    };
  }, isVisible);
}
