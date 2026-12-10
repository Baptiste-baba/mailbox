import { afterEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { fakeApi } from './testing/fake-api.ts';
import { fakeThreads } from './testing/fake-threads.ts';
import { renderApp } from './testing/render-app.tsx';

afterEach(async () => {
  vi.unstubAllGlobals();
  localStorage.clear();
  await page.viewport(1440, 900);
});

describe('shortcuts while a dialog is open', () => {
  test('reach nothing behind it', async () => {
    fakeApi();
    const { screen, router } = await renderApp('/settings');
    await screen.getByRole('button', { name: 'Ajouter une boîte' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Ajouter une boîte Gmail' });
    // On a colour, out of any field: a letter pressed there would otherwise be a shortcut.
    await dialog.getByTitle('Glacier').click();

    await userEvent.keyboard('c');

    await expect.element(dialog).toBeVisible();
    expect(router.state.location.pathname).toBe('/settings');
  });

  test('leave Escape to the menu, the new mail beside it staying open', async () => {
    fakeThreads(3);
    await page.viewport(844, 390);
    const { screen, router } = await renderApp('/inbox/new');
    await expect.element(screen.getByRole('heading', { name: 'Nouveau mail' })).toBeVisible();
    await screen.getByRole('button', { name: 'Ouvrir le menu' }).click();
    await expect.element(screen.getByRole('dialog', { name: 'Menu' })).toBeVisible();

    await userEvent.keyboard('{Escape}');

    await expect.poll(() => screen.getByRole('dialog').query()).toBeNull();
    expect(router.state.location.pathname).toBe('/inbox/new');
  });
});
