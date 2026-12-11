import { afterEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { fakeThreads } from '../../testing/fake-threads.ts';
import { type AppScreen, renderApp } from '../../testing/render-app.tsx';
import { threadListScroller } from '../../testing/thread-list-scroller.ts';

afterEach(async () => {
  vi.unstubAllGlobals();
  await page.viewport(1440, 900);
});

function listRegion(screen: AppScreen) {
  return screen.getByRole('region', { name: 'Liste des mails' });
}

describe('mail view on a phone', () => {
  test('opens a thread over the whole screen, and comes back to the list where it was', async () => {
    fakeThreads(40);
    await page.viewport(390, 844);
    const { screen, router } = await renderApp('/inbox');
    await expect.element(screen.getByText('Sujet thread-0', { exact: true })).toBeVisible();
    threadListScroller(screen).scrollTop = 1200;
    const thread = screen.getByRole('link', { name: /Sujet thread-12\b/ });
    await thread.click();

    await expect.element(screen.getByText('Corps de thread-12')).toBeVisible();
    expect(listRegion(screen).query()).toBeNull();

    await screen.getByRole('button', { name: 'Retour' }).click();

    await expect.poll(() => router.state.location.pathname).toBe('/inbox');
    await expect.element(listRegion(screen)).toBeVisible();
    expect(threadListScroller(screen).scrollTop).toBe(1200);
  });
});

describe('way back from a thread on a phone', () => {
  test('is Escape too, from the keyboard', async () => {
    fakeThreads(3);
    await page.viewport(390, 844);
    const { screen, router } = await renderApp('/inbox');
    await screen.getByRole('link', { name: /Sujet thread-1\b/ }).click();
    await expect.element(screen.getByText('Corps de thread-1')).toBeVisible();

    await userEvent.keyboard('{Escape}');

    await expect.poll(() => router.state.location.pathname).toBe('/inbox');
  });

  test('is not taken by Escape where the list stays beside the thread', async () => {
    fakeThreads(3);
    await page.viewport(844, 390);
    const { screen, router } = await renderApp('/inbox/thread-1');
    await expect.element(screen.getByText('Corps de thread-1')).toBeVisible();

    await userEvent.keyboard('{Escape}');

    expect(router.state.location.pathname).toBe('/inbox/thread-1');
  });
});

describe('list on a phone', () => {
  test.each([
    ['upright', 390, 844],
    ['turned sideways', 844, 390],
  ])('keeps the cards and the search close to the edges, %s', async (_, width, height) => {
    fakeThreads(3);
    await page.viewport(width, height);
    const { screen } = await renderApp('/inbox');
    const card = screen.getByRole('link', { name: /Sujet thread-0\b/ });
    await expect.element(card).toBeVisible();

    const cardLeft = card.element().getBoundingClientRect().left;
    const search = screen.getByRole('searchbox').element().closest('label, div');
    expect(cardLeft).toBe(8);
    expect(search?.getBoundingClientRect().left).toBe(cardLeft);
  });
});

describe('way back from a thread', () => {
  test('goes back to the list of a thread opened from its address alone', async () => {
    fakeThreads(3);
    await page.viewport(390, 844);
    const { screen, router } = await renderApp('/inbox/thread-1');
    await expect.element(screen.getByText('Corps de thread-1')).toBeVisible();

    await screen.getByRole('button', { name: 'Retour' }).click();

    await expect.poll(() => router.state.location.pathname).toBe('/inbox');
    await expect.element(screen.getByText('Sujet thread-1', { exact: true })).toBeVisible();
  });

  test('keeps the way back on a thread that no longer exists', async () => {
    fakeThreads(3);
    await page.viewport(390, 844);
    const { screen, router } = await renderApp('/inbox/thread-gone');
    await expect.element(screen.getByText(/Ce mail n’existe plus/)).toBeVisible();

    await screen.getByRole('button', { name: 'Retour' }).click();

    await expect.poll(() => router.state.location.pathname).toBe('/inbox');
  });

  test('shows no way back where the list stays beside the thread', async () => {
    fakeThreads(3);
    const { screen } = await renderApp('/inbox/thread-1');
    await expect.element(screen.getByText('Corps de thread-1')).toBeVisible();

    expect(screen.getByRole('button', { name: 'Retour' }).query()).toBeNull();
  });
});

describe('mail view on a phone turned sideways', () => {
  test('shows the list beside the thread, without the sidebar or a handle to resize', async () => {
    fakeThreads(3);
    await page.viewport(844, 390);
    const { screen } = await renderApp('/inbox/thread-1');

    await expect.element(screen.getByText('Corps de thread-1')).toBeVisible();
    await expect.element(screen.getByText('Sujet thread-2', { exact: true })).toBeVisible();
    expect(screen.getByRole('navigation').query()).toBeNull();
    expect(screen.getByRole('separator').query()).toBeNull();
  });

  test('keeps the open thread when the phone turns upright, then over the whole screen', async () => {
    fakeThreads(3);
    await page.viewport(844, 390);
    const { screen } = await renderApp('/inbox/thread-1');
    await expect.element(screen.getByText('Corps de thread-1')).toBeVisible();

    await page.viewport(390, 844);

    await expect.element(screen.getByText('Corps de thread-1')).toBeVisible();
    await expect.poll(() => listRegion(screen).query()).toBeNull();
  });
});

describe('turning the phone', () => {
  test('keeps the list where it was scrolled', async () => {
    fakeThreads(40);
    await page.viewport(390, 844);
    const { screen } = await renderApp('/inbox');
    await expect.element(screen.getByText('Sujet thread-0', { exact: true })).toBeVisible();
    const scroller = threadListScroller(screen);
    scroller.scrollTop = 1200;

    await page.viewport(844, 390);

    await expect.element(screen.getByRole('main')).toBeVisible();
    expect(threadListScroller(screen)).toBe(scroller);
    expect(scroller.scrollTop).toBe(1200);
  });

  test('keeps the open thread as it was, without showing it again', async () => {
    fakeThreads(3);
    await page.viewport(390, 844);
    const { screen } = await renderApp('/inbox/thread-1');
    const mail = screen.getByRole('article');
    await expect.element(mail).toBeVisible();
    const shown = mail.element();

    await page.viewport(844, 390);

    await expect.element(screen.getByText('Sujet thread-2', { exact: true })).toBeVisible();
    expect(mail.element()).toBe(shown);
  });
});

describe('new mail across layouts', () => {
  test('keeps what was written when the window changes layout', async () => {
    fakeThreads(3);
    await page.viewport(390, 844);
    const { screen } = await renderApp('/inbox/new');
    await userEvent.type(screen.getByRole('textbox', { name: 'Objet' }), 'Dîner samedi');

    await page.viewport(1440, 900);

    await expect
      .element(screen.getByRole('textbox', { name: 'Objet' }))
      .toHaveValue('Dîner samedi');
  });
});
