import { afterEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { fakeThreads } from '../../testing/fake-threads.ts';
import { type AppScreen, renderApp } from '../../testing/render-app.tsx';
import { threadListScroller } from '../../testing/thread-list-scroller.ts';

afterEach(async () => {
  vi.unstubAllGlobals();
  await page.viewport(1440, 900);
});

async function showLongList() {
  fakeThreads(40);
  await page.viewport(390, 844);
  const rendered = await renderApp('/inbox');
  await expect.element(rendered.screen.getByText('Sujet thread-0', { exact: true })).toBeVisible();
  return rendered;
}

function backToTop(screen: AppScreen) {
  return screen.getByRole('button', { name: 'Revenir en haut de la liste' });
}

/** Whether touch and keyboard can reach the element: neither it nor a parent is inert. */
function isUsable(element: Element): boolean {
  return element.closest('[inert]') === null;
}

/** The choices between every thread and unread ones that can be used now. */
function usableFilters(screen: AppScreen) {
  return screen
    .getByRole('radiogroup', { name: 'Afficher' })
    .all()
    .filter((group) => isUsable(group.element()));
}

/** The one choice between every thread and unread ones that can be used now. */
function usableFilter(screen: AppScreen) {
  const [filter, ...others] = usableFilters(screen);
  if (filter === undefined || others.length > 0) {
    throw new Error('Not exactly one filter can be used.');
  }
  return filter;
}

/** Shows a list that can scroll `range` pixels only, the screen made as tall as it takes. */
async function showListScrolling(range: number) {
  fakeThreads(6);
  await page.viewport(390, 844);
  const rendered = await renderApp('/inbox');
  await expect.element(rendered.screen.getByText('Sujet thread-5', { exact: true })).toBeVisible();
  const scroller = threadListScroller(rendered.screen);
  await page.viewport(390, 844 + scroller.scrollHeight - scroller.clientHeight - range);
  await expect.poll(() => scroller.scrollHeight - scroller.clientHeight).toBe(range);
  return { ...rendered, scroller };
}

describe('list header on a phone', () => {
  test('shows the title, the tabs and the search at rest, no bubble', async () => {
    const { screen } = await showLongList();

    await expect.element(screen.getByRole('heading', { name: 'Réception' })).toBeVisible();
    await expect.element(screen.getByRole('searchbox')).toBeVisible();
    expect(isUsable(backToTop(screen).element())).toBe(false);
    expect(usableFilters(screen)).toHaveLength(1);
  });

  test('runs the list from the very top of the screen, under the bubbles', async () => {
    const { screen } = await showLongList();

    expect(threadListScroller(screen).getBoundingClientRect().top).toBe(0);
  });

  test('turns into bubbles once the list scrolls, and brings the list back to its top', async () => {
    const { screen } = await showLongList();
    const scroller = threadListScroller(screen);
    scroller.scrollTop = 600;

    await expect.poll(() => isUsable(backToTop(screen).element())).toBe(true);
    expect(usableFilters(screen)).toHaveLength(1);
    await backToTop(screen).click();

    await expect.poll(() => scroller.scrollTop).toBe(0);
    await expect.poll(() => isUsable(backToTop(screen).element())).toBe(false);
  });

  test('filters the list from the bubble once scrolled', async () => {
    const { screen, router } = await showLongList();
    threadListScroller(screen).scrollTop = 600;
    await expect.poll(() => isUsable(backToTop(screen).element())).toBe(true);
    const [bubble] = usableFilters(screen);

    await bubble?.getByText('Non lus').click();

    await expect.poll(() => router.state.location.search).toEqual({ unread: true });
  });
});

describe('list header across views on a phone', () => {
  test('comes back at rest on another view', async () => {
    const { screen, router } = await showLongList();
    const scroller = threadListScroller(screen);
    scroller.scrollTop = 600;
    await expect.poll(() => isUsable(backToTop(screen).element())).toBe(true);

    await router.navigate({ to: '/$view', params: { view: 'all' } });

    await expect.element(screen.getByRole('heading', { name: 'Toutes les boîtes' })).toBeVisible();
    await expect.poll(() => threadListScroller(screen).scrollTop).toBe(0);
    expect(isUsable(backToTop(screen).element())).toBe(false);
  });
});

describe('list on a phone, from the keyboard', () => {
  test('reaches ☰ first, before the tabs and the threads', async () => {
    const { screen } = await showLongList();

    await userEvent.tab();

    await expect.element(screen.getByRole('button', { name: 'Ouvrir le menu' })).toHaveFocus();
  });

  test('keeps the focus on the tabs as they change the list', async () => {
    const { screen, router } = await showLongList();
    const tabs = usableFilter(screen);
    await tabs.getByText('Tous').click();

    await userEvent.keyboard('{ArrowRight}');

    await expect.poll(() => router.state.location.search).toEqual({ unread: true });
    expect(document.activeElement).toBe(tabs.getByRole('radio', { name: 'Non lus' }).element());
  });

  test('stays in bubbles as the bubble changes the list, the focus on it', async () => {
    const { screen, router } = await showLongList();
    threadListScroller(screen).scrollTop = 600;
    await expect.poll(() => isUsable(backToTop(screen).element())).toBe(true);
    const bubble = usableFilter(screen);
    await bubble.getByText('Tous').click();

    await userEvent.keyboard('{ArrowRight}');

    await expect.poll(() => router.state.location.search).toEqual({ unread: true });
    const first = screen.getByRole('link', { name: /Sujet thread-0\b/ });
    await expect.poll(() => first.element().getBoundingClientRect().top).toBeGreaterThan(0);
    expect(isUsable(backToTop(screen).element())).toBe(true);
    expect(document.activeElement).toBe(bubble.getByRole('radio', { name: 'Non lus' }).element());
  });
});

describe('list header settling on a phone', () => {
  test.each([
    ['back at rest, scrolled less than half way', 30, 0],
    ['into bubbles, scrolled more than half way', 70, 96],
  ])('goes on %s', async (_, scrolled, settled) => {
    const { screen } = await showLongList();
    const scroller = threadListScroller(screen);

    scroller.scrollTop = scrolled;

    await expect.poll(() => scroller.scrollTop).toBe(settled);
  });

  test.each([
    ['into bubbles, scrolled more than half of what it can', 60, 42, 60],
    ['into bubbles, on a list that scrolls very little', 30, 21, 30],
    ['back at rest, scrolled less than half of what it can', 60, 20, 0],
  ])('goes all the way %s', async (_, range, scrolled, settled) => {
    const { screen, scroller } = await showListScrolling(range);

    scroller.scrollTop = scrolled;

    await expect.poll(() => scroller.scrollTop).toBe(settled);
    const bubbleShown = settled === range ? '1' : '0';
    await expect.poll(() => backToTop(screen).element().style.opacity).toBe(bubbleShown);
  });
});

describe('list header on a computer', () => {
  test('stays above the threads, without bubbles', async () => {
    fakeThreads(40);
    const { screen } = await renderApp('/inbox');
    await expect.element(screen.getByText('Sujet thread-0', { exact: true })).toBeVisible();

    threadListScroller(screen).scrollTop = 600;

    await expect.element(screen.getByRole('heading', { name: 'Réception' })).toBeVisible();
    expect(backToTop(screen).query()).toBeNull();
    expect(threadListScroller(screen).getBoundingClientRect().top).toBeGreaterThan(100);
  });
});
