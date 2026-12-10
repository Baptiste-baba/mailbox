/**
 * A length given in the height of the window, in any of its units: vh and vb, their small, large
 * and dynamic forms, and vmin and vmax, which take the smaller or larger side of the window. A
 * name that holds one, such as the class `col-10vh` or the image `bg-10vh.png`, is left alone.
 */
const viewportHeightLength =
  /(?<![\w.-])([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)([sld]?)(vh|vb|vmin|vmax)(?![\w-])/gi;

/** The CSS given, its lengths in the height of the window measured against the height given. */
function pinned(css: string, windowHeight: number): string {
  return css.replace(
    viewportHeightLength,
    (_length: string, count: string, variant: string, unit: string) => {
      const hundredth = windowHeight / 100;
      switch (unit.toLowerCase()) {
        case 'vmin':
          return `calc(${Number(count)} * min(1${variant}vw, ${hundredth}px))`;
        case 'vmax':
          return `calc(${Number(count)} * max(1${variant}vw, ${hundredth}px))`;
        default:
          return `${Number(count) * hundredth}px`;
      }
    },
  );
}

/**
 * Gives the lengths of a mail that follow the height of its window the height of the window of
 * the app, the one the mail would have in a browser. In its page, the window of a mail is its
 * frame, which takes the height of the mail: such a length would make the frame grow, and the
 * mail with it, without end.
 */
export function pinViewportHeights(page: Document, windowHeight: number): void {
  for (const sheet of page.querySelectorAll('style')) {
    const css = sheet.textContent ?? '';
    const pinnedCss = pinned(css, windowHeight);
    if (pinnedCss !== css) {
      sheet.textContent = pinnedCss;
    }
  }
  for (const element of page.querySelectorAll('[style]')) {
    const css = element.getAttribute('style') ?? '';
    const pinnedCss = pinned(css, windowHeight);
    if (pinnedCss !== css) {
      element.setAttribute('style', pinnedCss);
    }
  }
}
