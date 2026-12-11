import { afterEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { fakeThreads } from './testing/fake-threads.ts';
import { renderApp } from './testing/render-app.tsx';

// The list, the settings and the new mail fail to render, each in its own part of the screen.
vi.mock('./features/inbox/mail-list.tsx', () => import('./testing/failing-screen-parts.ts'));
vi.mock(
  './features/mailboxes/mailbox-settings.tsx',
  () => import('./testing/failing-screen-parts.ts'),
);
vi.mock(
  './features/compose/compose-message.tsx',
  () => import('./testing/failing-screen-parts.ts'),
);

afterEach(async () => {
  vi.unstubAllGlobals();
  await page.viewport(1440, 900);
});

async function showOnPhone(path: string, crash: string) {
  fakeThreads(3);
  await page.viewport(390, 844);
  const rendered = await renderApp(path);
  await expect.element(rendered.screen.getByText(crash)).toBeVisible();
  return rendered;
}

describe('a screen that fails to render on a phone', () => {
  test('keeps ☰ over the list', async () => {
    const { screen } = await showOnPhone('/inbox', 'La liste n’a pas pu s’afficher.');

    await screen.getByRole('button', { name: 'Ouvrir le menu' }).click();

    await expect.element(screen.getByRole('dialog', { name: 'Menu' })).toBeVisible();
  });

  test('keeps the way back from the settings', async () => {
    const { screen, router } = await showOnPhone(
      '/settings',
      'Les réglages n’ont pas pu s’afficher.',
    );

    await screen.getByRole('button', { name: 'Retour' }).click();

    await expect.poll(() => router.state.location.pathname).toBe('/inbox');
  });

  test('keeps the way to close the new mail', async () => {
    const { screen, router } = await showOnPhone(
      '/inbox/new',
      'Le nouveau mail n’a pas pu s’afficher.',
    );

    await screen.getByRole('button', { name: 'Fermer' }).click();

    await expect.poll(() => router.state.location.pathname).toBe('/inbox');
  });
});

describe('a new mail that fails to render', () => {
  test('closes with Escape, as the new mail does', async () => {
    fakeThreads(3);
    const { screen, router } = await renderApp('/inbox/new');
    await expect.element(screen.getByText('Le nouveau mail n’a pas pu s’afficher.')).toBeVisible();

    await userEvent.keyboard('{Escape}');

    await expect.poll(() => router.state.location.pathname).toBe('/inbox');
  });
});
