import { afterEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { fakeApi, serverError } from '../../testing/fake-api.ts';
import { fakeThreads } from '../../testing/fake-threads.ts';
import { renderApp } from '../../testing/render-app.tsx';

afterEach(async () => {
  vi.unstubAllGlobals();
  await page.viewport(1440, 900);
});

describe('settings on a phone', () => {
  test('go back to the inbox when opened from their address alone', async () => {
    fakeThreads(3);
    await page.viewport(390, 844);
    const { screen, router } = await renderApp('/settings');
    await expect.element(screen.getByRole('heading', { name: 'Réglages' })).toBeVisible();

    await screen.getByRole('button', { name: 'Retour' }).click();

    await expect.poll(() => router.state.location.pathname).toBe('/inbox');
  });

  test('go back to where the menu opened them from', async () => {
    fakeThreads(3);
    await page.viewport(390, 844);
    const { screen, router } = await renderApp('/all');
    await screen.getByRole('button', { name: 'Ouvrir le menu' }).click();
    await screen.getByRole('link', { name: 'Réglages' }).click();
    await expect.element(screen.getByRole('heading', { name: 'Réglages' })).toBeVisible();

    await screen.getByRole('button', { name: 'Retour' }).click();

    await expect.poll(() => router.state.location.pathname).toBe('/all');
  });

  test('keep a way back on a phone turned sideways, none beside the sidebar', async () => {
    fakeThreads(3);
    await page.viewport(844, 390);
    const { screen } = await renderApp('/settings');
    await expect.element(screen.getByRole('button', { name: 'Retour' })).toBeVisible();

    await page.viewport(1440, 900);

    await expect.poll(() => screen.getByRole('button', { name: 'Retour' }).query()).toBeNull();
  });
});

describe('settings on a phone, from the keyboard', () => {
  test('go back with Escape', async () => {
    fakeThreads(3);
    await page.viewport(390, 844);
    const { screen, router } = await renderApp('/settings');
    await expect.element(screen.getByRole('heading', { name: 'Réglages' })).toBeVisible();

    await userEvent.keyboard('{Escape}');

    await expect.poll(() => router.state.location.pathname).toBe('/inbox');
  });
});

describe('phone screens at 360 px', () => {
  test.each([
    ['the settings', '/settings', () => fakeThreads(3), 'Réglages'],
    ['an empty list', '/inbox', () => fakeApi(), 'Aucun mail ici.'],
    [
      'a list that failed to load',
      '/inbox',
      () => fakeApi({ threadPages: serverError }),
      'Impossible de charger les mails. Vérifie que le serveur est joignable, puis réessaie.',
    ],
  ])('never scroll sideways on %s', async (_, path, fake, shown) => {
    fake();
    await page.viewport(360, 740);
    const { screen } = await renderApp(path);
    await expect.element(screen.getByText(shown, { exact: true }).first()).toBeVisible();

    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
  });
});
