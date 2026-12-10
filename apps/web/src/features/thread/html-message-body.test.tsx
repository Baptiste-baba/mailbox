import { MAIL_FRAME_POLICY } from '@mailbox/shared';
import { afterEach, describe, expect, onTestFinished, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import { apiError, fakeApi, testThread } from '../../testing/fake-api.ts';
import { MAIL_TEXT, openMailWith, shownMail, threadOfOneMail } from '../../testing/html-mail.ts';
import { REMOTE_IMAGE_URL, serveRemoteImages } from '../../testing/remote-images.ts';
import { renderApp } from '../../testing/render-app.tsx';

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window, 'mailRan');
});

describe('the HTML of a mail', () => {
  test('shows in a frame, with its markup and the styles of its head', async () => {
    const { screen } = await openMailWith(
      '<html><head><style>p { color: rgb(200, 0, 0); }</style></head><body><p>Bonjour <b>Alex</b></p></body></html>',
    );

    const { page } = await shownMail(screen);

    expect(page.body.querySelector('b')?.textContent).toBe('Alex');
    const paragraph = page.body.querySelector('p');
    expect(paragraph && page.defaultView?.getComputedStyle(paragraph).color).toBe('rgb(200, 0, 0)');
  });

  test('runs nothing the mail carries', async () => {
    const { screen } = await openMailWith(
      '<p onclick="window.parent.mailRan = true">Bonjour</p><script>window.parent.mailRan = true</script><img src="x" onerror="window.parent.mailRan = true"><a href="javascript:window.parent.mailRan = true">lien</a>',
    );

    const { page } = await shownMail(screen);

    expect(page.querySelector('script')).toBeNull();
    expect(page.querySelector('[onclick], [onerror]')).toBeNull();
    expect(page.querySelector('a')?.getAttribute('href')).toBeNull();
    expect(Reflect.get(window, 'mailRan')).toBeUndefined();
  });

  test('opens its links outside the app, telling nothing of where they were clicked', async () => {
    const { screen } = await openMailWith('<a href="https://example.com/offre">Voir l’offre</a>');

    const link = (await shownMail(screen)).page.querySelector('a');

    expect(link?.getAttribute('target')).toBe('_blank');
    expect(link?.getAttribute('rel')).toBe('noopener noreferrer');
  });
});

describe('a key pressed once the mail is clicked', () => {
  // Regression: the frame kept the keys pressed in it, and the shortcuts of the app did nothing.
  test('reaches the shortcuts of the app', async () => {
    const { screen, router } = await openMailWith('<p>Bonjour</p>');
    const { frame } = await shownMail(screen);
    frame.contentWindow?.focus();

    await userEvent.keyboard('j');

    await expect.poll(() => router.state.location.pathname).toBe('/inbox/thread-b');
  });

  test('stays in a field of the mail', async () => {
    const { screen, router } = await openMailWith('<p>Votre avis</p><input>');
    const field = (await shownMail(screen)).page.querySelector('input');
    field?.focus();

    await userEvent.keyboard('j');

    expect(field?.value).toBe('j');
    expect(router.state.location.pathname).toBe('/inbox/thread-a');
  });
});

describe('the HTML of a mail, and what it loads', () => {
  // The development server sends no policy: the page carries the one the api sends with it.
  test('comes in a page that carries the policy of the mail frame', async () => {
    const { screen } = await openMailWith('<p>Bonjour</p>');

    const { page } = await shownMail(screen);

    const policy = page.querySelector('meta[http-equiv="Content-Security-Policy"]');
    expect(policy?.getAttribute('content')).toBe(MAIL_FRAME_POLICY);
  });

  test('shows its images as soon as it opens', async () => {
    onTestFinished(await serveRemoteImages());
    const { screen } = await openMailWith(
      `<p>Bonjour</p><img alt="logo" src="${REMOTE_IMAGE_URL}">`,
    );

    const image = (await shownMail(screen)).page.querySelector('img');

    await expect.poll(() => image?.complete).toBe(true);
    expect(image?.naturalWidth).toBeGreaterThan(0);
  });

  // An image the test server holds over plain http, as a box or a printer of the local network would.
  test('loads no image over plain http, such as one of a device of the local network', async () => {
    const { screen } = await openMailWith(
      `<p>Bonjour</p><img alt="box" src="${window.location.origin}/icon-192.png">`,
    );

    const image = (await shownMail(screen)).page.querySelector('img');

    await expect.poll(() => image?.complete).toBe(true);
    expect(image?.naturalWidth).toBe(0);
  });
});

describe('the body of a mail, without HTML to show', () => {
  test('shows a mail of text alone at once, without asking for its HTML', async () => {
    const fetchMock = fakeApi({
      threadPages: () => ({ threads: [testThread('thread-a', false)], nextCursor: null }),
      thread: () => threadOfOneMail(false),
    });
    const { screen } = await renderApp('/inbox/thread-a');

    await expect.element(screen.getByText(MAIL_TEXT)).toBeVisible();
    expect(fetchMock.mock.calls.some(([url]) => url.includes('/body'))).toBe(false);
  });

  test('shows the text when the HTML cannot be read, with the way to ask again', async () => {
    fakeApi({
      threadPages: () => ({ threads: [testThread('thread-a', false)], nextCursor: null }),
      thread: () => threadOfOneMail(),
      messageBody: apiError(500, 'INTERNAL_ERROR'),
    });
    const { screen } = await renderApp('/inbox/thread-a');

    await expect
      .element(screen.getByText('La mise en forme de ce mail n’a pas pu être chargée.'))
      .toBeVisible();
    await expect.element(screen.getByText(MAIL_TEXT)).toBeVisible();
    await expect.element(screen.getByRole('button', { name: 'Réessayer' })).toBeVisible();
  });
});

describe('a mail whose HTML leaves nothing to show once cleaned', () => {
  // Regression: cleaning such a mail broke the reading of its whole thread, again at each retry.
  test.each([
    ['a mail laid out in frames', '<frameset><frame src="https://example.com/lettre"></frameset>'],
    ['a body of a sign and a comment alone', '<body>&lt;3<!--[if mso]>x<![endif]--></body>'],
  ])('shows its text instead, for %s', async (_, html) => {
    const { screen } = await openMailWith(html);

    await expect.element(screen.getByText(MAIL_TEXT)).toBeVisible();
    expect(screen.getByTitle('Contenu du mail').query()).toBeNull();
  });
});
