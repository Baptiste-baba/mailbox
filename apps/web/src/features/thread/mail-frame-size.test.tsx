import { describe, expect, test } from 'vitest';
import { openMailWith, shownMail } from '../../testing/html-mail.ts';

describe('the frame of a mail', () => {
  // Regression: the frame kept its first height, and a mail longer by then scrolled inside it.
  test('follows the height of the mail as it changes, without scrolling inside', async () => {
    const { screen } = await openMailWith('<p>Bonjour</p>');
    const { page, frame } = await shownMail(screen);
    const fits = () => frame.clientHeight >= page.documentElement.scrollHeight;
    await expect.poll(fits).toBe(true);

    const longer = page.createElement('div');
    longer.style.height = '1200px';
    page.body.append(longer);

    await expect.poll(() => frame.clientHeight).toBeGreaterThanOrEqual(1200);
    expect(fits()).toBe(true);
  });

  // Regression: the frame could grow, but never shrink back.
  test('shrinks back when the mail gets shorter', async () => {
    const { screen } = await openMailWith('<p>Bonjour</p><div id="longer" style="height: 1200px">');
    const { page, frame } = await shownMail(screen);
    await expect.poll(() => frame.clientHeight).toBeGreaterThanOrEqual(1200);

    page.getElementById('longer')?.remove();

    await expect.poll(() => frame.clientHeight).toBeLessThan(200);
  });

  test('shows whole a mail that gives its page the height of the window', async () => {
    const { screen } = await openMailWith(
      '<html><head><style>html, body { height: 100% !important; }</style></head><body><div style="height: 1500px">Bonjour</div></body></html>',
    );
    const { frame } = await shownMail(screen);

    await expect.poll(() => frame.clientHeight).toBeGreaterThanOrEqual(1500);
  });
});

// Regression: where scrollbars take room, a mail shrunk to the pane and about as tall as it got
// narrower once the pane scrolled, so short then that it no longer did, then wider, without end.
describe('a mail long enough for the pane to scroll', () => {
  test('keeps the width it had before', async () => {
    const { screen } = await openMailWith('<p>Bonjour</p>');
    const { page, frame } = await shownMail(screen);
    const width = frame.clientWidth;

    const longer = page.createElement('div');
    longer.style.height = '2000px';
    page.body.append(longer);

    await expect.poll(() => frame.clientHeight).toBeGreaterThanOrEqual(2000);
    expect(frame.clientWidth).toBe(width);
  });
});

/** The right edge of an element of the mail, within the frame, once shrunk. */
const rightEdge = (page: Document, id: string) =>
  page.getElementById(id)?.getBoundingClientRect().right ?? Number.NaN;

describe('a mail wider than the pane', () => {
  test('shows whole, shrunk to the width of the pane, its full-width parts along', async () => {
    const { screen } = await openMailWith(
      '<div id="band">La Lettre</div><table id="wide" style="width: 3000px"><tr><td>Bonjour</td></tr></table>',
    );
    const { page } = await shownMail(screen);
    const frameWidth = page.documentElement.clientWidth;

    await expect.poll(() => rightEdge(page, 'wide')).toBeLessThanOrEqual(frameWidth + 1);
    expect(rightEdge(page, 'wide')).toBeGreaterThan(frameWidth - 1);
    expect(rightEdge(page, 'band')).toBeCloseTo(rightEdge(page, 'wide'), 0);
  });

  test('follows the width of the pane, back to its own size once the pane is wide enough', async () => {
    const { screen } = await openMailWith(
      '<table id="table" style="width: 500px"><tr><td>Bonjour</td></tr></table>',
    );
    const { page, frame } = await shownMail(screen);

    frame.style.width = '250px';
    await expect.poll(() => rightEdge(page, 'table')).toBeLessThanOrEqual(251);

    frame.style.width = '800px';
    await expect.poll(() => rightEdge(page, 'table')).toBeCloseTo(500, 0);
  });

  // Regression: a part wider than the page whatever its width, such as a full-width block with
  // padding, widened the page at each fit, and the mail shrank without end.
  test('settles on a mail whose parts overflow whatever the width', async () => {
    const { screen } = await openMailWith(
      '<div id="padded" style="width: 100%; padding: 0 20px">Bonjour</div><hr id="rule" size="2" width="100%">',
    );
    const { page } = await shownMail(screen);
    const frameWidth = page.documentElement.clientWidth;
    const paddedWidth = () => page.getElementById('padded')?.getBoundingClientRect().width;
    await expect.poll(() => rightEdge(page, 'padded')).toBeLessThanOrEqual(frameWidth + 1);
    const settledWidth = paddedWidth();

    await animationFrames(10);

    expect(paddedWidth()).toBe(settledWidth);
    expect(rightEdge(page, 'rule')).toBeLessThanOrEqual(frameWidth + 1);
  });
});

// Regression: in its frame, the window of such a mail is the frame, which grew with it without end.
describe('a mail sized on the height of the window', () => {
  test.each([
    [
      'a part as tall as the window',
      '<div style="min-height: 100vh">Bonjour</div><p id="end">Fin</p>',
    ],
    [
      'a body as tall as the window, padded',
      '<html><head><style>body { min-height: 100vh; padding: 20px; }</style></head><body><p id="end">Fin</p></body></html>',
    ],
    [
      'a part sized in a media query',
      '<html><head><style>@media screen { .tall { height: calc(100vh - 10px); } }</style></head><body><div class="tall">Bonjour</div><p id="end">Fin</p></body></html>',
    ],
    [
      'a part sized on the larger side of the window',
      '<div style="height: 100vmax">Bonjour</div><p id="end">Fin</p>',
    ],
  ])('settles, whole, as tall as the window of the app, for %s', async (_, html) => {
    const { screen } = await openMailWith(html);
    const { page, frame } = await shownMail(screen);
    const end = () => page.getElementById('end')?.getBoundingClientRect().bottom ?? Number.NaN;
    const shownWhole = () =>
      frame.clientHeight >= window.innerHeight && end() <= frame.clientHeight;
    await expect.poll(shownWhole).toBe(true);
    const settledHeight = frame.clientHeight;

    await animationFrames(10);

    expect(frame.clientHeight).toBe(settledHeight);
  });
});

/** Lets the given number of frames be drawn: enough for a fit that would go on to show it. */
async function animationFrames(count: number): Promise<void> {
  for (let drawn = 0; drawn < count; drawn += 1) {
    await new Promise((resolve) => requestAnimationFrame(resolve));
  }
}

describe('a mail narrower than the pane', () => {
  test('keeps its own size', async () => {
    const { screen } = await openMailWith('<div id="card" style="width: 300px">Bonjour</div>');
    const { page } = await shownMail(screen);

    await expect.poll(() => rightEdge(page, 'card')).toBe(300);
  });
});
