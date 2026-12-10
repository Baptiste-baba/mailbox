import { MAILBOX_CONNECTION_PATH } from '@mailbox/shared';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { page } from 'vitest/browser';
import { apiError, fakeApi } from '../../testing/fake-api.ts';
import { renderApp } from '../../testing/render-app.tsx';
import { mailboxSection, workMailbox } from '../../testing/test-mailboxes.ts';
import { emulateTouchScreen } from '../../testing/touch-screen.ts';

afterEach(async () => {
  vi.unstubAllGlobals();
  await emulateTouchScreen(false);
  await page.viewport(1440, 900);
});

/** Whether the element shows the whole of its text, none of it cut off. */
function shownInFull(element: Element): boolean {
  return element.scrollWidth <= element.clientWidth;
}

describe('settings of the mailboxes on a phone', () => {
  test('leave the width to the text of a mailbox, its actions under it', async () => {
    fakeApi({
      mailboxes: () => ({ mailboxes: [{ ...workMailbox, status: 'reconnectRequired' }] }),
    });
    await page.viewport(360, 780);
    const { screen } = await renderApp('/settings');
    const row = mailboxSection(screen).getByRole('listitem');
    const address = row.getByText('alex@studio.example');
    await expect.element(address).toBeVisible();

    expect(shownInFull(address.element())).toBe(true);
    const reconnect = row.getByRole('button', { name: 'Reconnecter la boîte « Travail »' });
    expect(reconnect.element().getBoundingClientRect().top).toBeGreaterThan(
      address.element().getBoundingClientRect().bottom,
    );
  });

  test('show the name of the chosen colour in full, under a finger', async () => {
    await emulateTouchScreen(true);
    fakeApi();
    await page.viewport(360, 780);
    const { screen } = await renderApp('/settings');
    await screen.getByRole('button', { name: 'Ajouter une boîte' }).click();
    const dialog = screen.getByRole('dialog', { name: 'Ajouter une boîte Gmail' });
    await dialog.getByTitle('Bleu nuit').click();

    const name = dialog.getByText('Bleu nuit', { exact: true });
    await expect.element(name).toBeVisible();
    expect(shownInFull(name.element())).toBe(true);
  });
});

describe('failed connection of a mailbox on a phone', () => {
  test('keeps what Google said on screen, however long', async () => {
    fakeApi({
      completeMailboxConnection: apiError(400, 'MAILBOX_CONNECTION_FAILED', {
        reason: 'apiDisabled',
        providerDetail:
          'Enable it by visiting https://console.developers.google.com/apis/api/gmail.googleapis.com/overview?project=123456789012 then retry.',
      }),
    });
    await page.viewport(360, 780);
    const { screen } = await renderApp(`${MAILBOX_CONNECTION_PATH}?state=the-state&code=the-code`);
    const failure = screen.getByRole('alert');
    await expect.element(failure).toBeVisible();

    const { left, right } = failure.element().getBoundingClientRect();
    expect(left).toBeGreaterThanOrEqual(0);
    expect(right).toBeLessThanOrEqual(window.innerWidth);
  });
});
