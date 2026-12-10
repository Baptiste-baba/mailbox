import { afterEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { fakeApi } from '../testing/fake-api.ts';
import { fakeThreads } from '../testing/fake-threads.ts';
import { type AppScreen, renderApp } from '../testing/render-app.tsx';
import { personalMailbox } from '../testing/test-mailboxes.ts';
import { threadListScroller } from '../testing/thread-list-scroller.ts';
import { emulateTouchScreen, smallTouchTargets } from '../testing/touch-screen.ts';

afterEach(async () => {
  vi.unstubAllGlobals();
  localStorage.clear();
  await emulateTouchScreen(false);
  await page.viewport(1440, 900);
});

const PHONE = [390, 844] as const;
const SIDEWAYS = [844, 390] as const;

async function openWithFinger(path: string, [width, height]: readonly [number, number]) {
  await emulateTouchScreen(true);
  fakeThreads(40);
  await page.viewport(width, height);
  const { screen } = await renderApp(path);
  return screen;
}

/** Waits for what stands on the screen at `path` once it has loaded. */
function loaded(screen: AppScreen, path: string) {
  if (path === '/settings') {
    return screen.getByRole('heading', { name: 'Réglages' });
  }
  if (path.endsWith('/new')) {
    return screen.getByRole('textbox', { name: 'Objet' });
  }
  return path === '/inbox'
    ? screen.getByText('Sujet thread-0', { exact: true })
    : screen.getByText('Corps de thread-1');
}

function visibleShortcuts(): Element[] {
  return [...document.querySelectorAll('kbd')].filter((key) => key.checkVisibility());
}

describe('touch targets on a phone', () => {
  test.each(['/inbox', '/inbox/thread-1', '/inbox/new', '/settings'])(
    'are 44 px or more on %s',
    async (path) => {
      const screen = await openWithFinger(path, PHONE);
      await expect.element(loaded(screen, path)).toBeVisible();

      expect(await smallTouchTargets()).toEqual([]);
    },
  );

  test('are 44 px or more on the bubbles of a scrolled list', async () => {
    const screen = await openWithFinger('/inbox', PHONE);
    await expect.element(loaded(screen, '/inbox')).toBeVisible();
    threadListScroller(screen).scrollTo({ top: 600 });
    const backToTop = screen.getByRole('button', { name: 'Revenir en haut de la liste' });

    await expect.poll(() => backToTop.element().closest('[inert]')).toBeNull();
    expect(await smallTouchTargets()).toEqual([]);
  });

  test('are 44 px or more on a new mail with a recipient, and its link', async () => {
    const screen = await openWithFinger('/inbox/new', PHONE);
    await screen.getByRole('textbox', { name: 'À' }).click();
    await userEvent.keyboard('camille@exemple.fr{Enter}');
    await expect.element(screen.getByText('camille@exemple.fr')).toBeVisible();
    expect(await smallTouchTargets()).toEqual([]);

    await screen.getByRole('button', { name: 'Lien' }).click();
    await expect.element(screen.getByRole('textbox', { name: 'Adresse' })).toBeVisible();
    expect(await smallTouchTargets()).toEqual([]);
  });
});

describe('touch targets in the menu of a phone', () => {
  test('are 44 px or more in the menu', async () => {
    const screen = await openWithFinger('/inbox', PHONE);
    await screen.getByRole('button', { name: 'Ouvrir le menu' }).click();
    await expect.element(screen.getByRole('button', { name: 'Gérer' })).toBeVisible();

    expect(await smallTouchTargets()).toEqual([]);
  });

  test('are 44 px or more in the menu, on a mailbox to reconnect', async () => {
    await emulateTouchScreen(true);
    fakeApi({
      mailboxes: () => ({ mailboxes: [{ ...personalMailbox, status: 'reconnectRequired' }] }),
    });
    await page.viewport(...PHONE);
    const { screen } = await renderApp('/inbox');
    await screen.getByRole('button', { name: 'Ouvrir le menu' }).click();
    await expect
      .element(screen.getByRole('link', { name: 'Reconnecter la boîte « Perso »' }))
      .toBeVisible();

    expect(await smallTouchTargets()).toEqual([]);
  });
});

describe('touch targets on a phone turned sideways', () => {
  test('are 44 px or more on the list beside the mail', async () => {
    const screen = await openWithFinger('/inbox/thread-1', SIDEWAYS);
    await expect.element(loaded(screen, '/inbox/thread-1')).toBeVisible();

    expect(await smallTouchTargets()).toEqual([]);
  });

  test('are 44 px or more on a new mail and in the menus of its text, kept on screen', async () => {
    const screen = await openWithFinger('/inbox/new', SIDEWAYS);
    await expect.element(loaded(screen, '/inbox/new')).toBeVisible();
    expect(await smallTouchTargets()).toEqual([]);
    await screen.getByRole('button', { name: 'Plus de mise en forme' }).click();

    for (const name of ['Police', 'Couleur du texte']) {
      await screen.getByRole('button', { name }).click();
      const menu = screen.getByRole('menu', { name });
      await expect.element(menu).toBeVisible();
      expect(await smallTouchTargets()).toEqual([]);
      const { top, bottom } = menu.element().getBoundingClientRect();
      expect(top).toBeGreaterThanOrEqual(0);
      expect(bottom).toBeLessThanOrEqual(SIDEWAYS[1]);
    }
  });
});

describe('keyboard on a touch screen', () => {
  test('mentions no shortcut in the list nor in the menu', async () => {
    const screen = await openWithFinger('/inbox', PHONE);
    await expect.element(loaded(screen, '/inbox')).toBeVisible();
    await screen.getByRole('button', { name: 'Ouvrir le menu' }).click();
    await expect.element(screen.getByRole('link', { name: 'Réglages' })).toBeVisible();

    expect(visibleShortcuts()).toEqual([]);
  });

  test('mentions the shortcuts again with a mouse, at the same size', async () => {
    fakeThreads(3);
    await page.viewport(...PHONE);
    const { screen } = await renderApp('/inbox');
    await expect.element(screen.getByRole('searchbox')).toBeVisible();

    expect(visibleShortcuts()).not.toEqual([]);
  });

  test.each([
    ['a finger', true, 'Choisis un mail dans la liste.'],
    ['a mouse', false, 'Choisis un mail dans la liste, ou parcours-la avec J et K.'],
  ])('asks to choose a mail, in the words of %s', async (_, finger, words) => {
    await emulateTouchScreen(finger);
    fakeThreads(3);
    await page.viewport(...SIDEWAYS);
    const { screen } = await renderApp('/inbox');

    await expect.element(screen.getByText(words, { exact: true })).toBeVisible();
  });
});
