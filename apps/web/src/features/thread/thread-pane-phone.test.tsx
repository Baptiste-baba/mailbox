import { afterEach, describe, expect, test, vi } from 'vitest';
import { page } from 'vitest/browser';
import { fakeThreads } from '../../testing/fake-threads.ts';
import { type AppScreen, renderApp } from '../../testing/render-app.tsx';

afterEach(async () => {
  vi.unstubAllGlobals();
  await page.viewport(1440, 900);
});

async function showThread(width: number, height: number): Promise<AppScreen> {
  fakeThreads(3);
  await page.viewport(width, height);
  const { screen } = await renderApp('/inbox/thread-1');
  await expect.element(screen.getByText('Corps de thread-1')).toBeVisible();
  return screen;
}

/** Where the open mail scrolls: unlike the mail, it takes in the room kept for a scrollbar. */
function mailPane(screen: AppScreen): DOMRect {
  const mail = screen.getByRole('article').element();
  return (mail.parentElement ?? mail).getBoundingClientRect();
}

describe('open mail on a phone', () => {
  test('takes the screen from edge to edge', async () => {
    const screen = await showThread(390, 844);

    const pane = mailPane(screen);
    expect(pane.left).toBe(0);
    expect(pane.right).toBe(window.innerWidth);
  });

  test('starts the text at the left margin, under the sender', async () => {
    const screen = await showThread(390, 844);

    const text = screen.getByText('Corps de thread-1').element().getBoundingClientRect();
    expect(text.left).toBe(16);
  });

  test('keeps every action within reach, "Envoyer" as an icon', async () => {
    const screen = await showThread(390, 844);

    await expect.element(screen.getByRole('button', { name: 'Ranger' })).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Archiver' })).toBeVisible();
    const send = screen.getByRole('button', { name: 'Envoyer' });
    await expect.element(send).toBeVisible();
    expect(send.element().getBoundingClientRect().width).toBe(44);
  });
});

describe('open mail beside the list', () => {
  test('takes its side of a phone turned sideways from edge to edge', async () => {
    const screen = await showThread(844, 390);

    expect(mailPane(screen).right).toBe(window.innerWidth);
  });

  test('leaves translating out on a phone turned sideways, for the rest to fit', async () => {
    const screen = await showThread(844, 390);

    await expect
      .element(screen.getByRole('button', { name: 'Répondre', exact: true }))
      .toBeVisible();
    expect(screen.getByRole('button', { name: 'Traduire' }).query()).toBeNull();
    const reply = screen.getByRole('button', { name: 'Répondre', exact: true }).element();
    expect(reply.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth);
  });

  test('keeps the card and every action on a computer', async () => {
    const screen = await showThread(1440, 900);

    await expect.element(screen.getByRole('button', { name: 'Traduire' })).toBeVisible();
    // The card stands inside a margin of the window.
    expect(mailPane(screen).right).toBeLessThan(window.innerWidth);
  });
});
