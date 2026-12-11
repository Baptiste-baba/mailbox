import { afterEach, describe, expect, test, vi } from 'vitest';
import { page } from 'vitest/browser';
import { fakeApi } from '../testing/fake-api.ts';
import { fakeThreads } from '../testing/fake-threads.ts';
import { type AppScreen, renderApp } from '../testing/render-app.tsx';

/** What iOS leaves to an app installed on the home screen of an iPhone: the blur below its status
 * bar at the top, the home bar at the foot. */
const SCREEN_TOP = 36;
const SCREEN_BOTTOM = 34;

/** What iOS leaves on the side of the camera, an iPhone turned sideways. */
const SCREEN_SIDE = 59;
/** What iPadOS leaves at the top, its status bar and the blur below it, and at the foot. */
const IPAD_TOP = 60;
const IPAD_BOTTOM = 20;
const SCREEN_EDGES = ['--screen-top', '--screen-bottom', '--screen-left', '--screen-right'];

function installOnIphone() {
  document.documentElement.style.setProperty('--screen-top', `${SCREEN_TOP}px`);
  document.documentElement.style.setProperty('--screen-bottom', `${SCREEN_BOTTOM}px`);
}

afterEach(async () => {
  vi.unstubAllGlobals();
  for (const edge of SCREEN_EDGES) {
    document.documentElement.style.removeProperty(edge);
  }
  await page.viewport(1440, 900);
});

function topOf(screen: AppScreen, role: 'button' | 'heading', name: string): number {
  return screen.getByRole(role, { name }).element().getBoundingClientRect().top;
}

async function openOnIphone(path: string): Promise<AppScreen> {
  installOnIphone();
  fakeThreads(3);
  await page.viewport(390, 844);
  const { screen } = await renderApp(path);
  return screen;
}

describe('app installed on an iPhone', () => {
  test('keeps the top of the list clear of the blur below the status bar', async () => {
    const screen = await openOnIphone('/inbox');
    await expect.element(screen.getByRole('button', { name: 'Ouvrir le menu' })).toBeVisible();

    expect(topOf(screen, 'button', 'Ouvrir le menu')).toBeGreaterThanOrEqual(SCREEN_TOP);
  });

  test('sets "Nouveau mail" just above the home bar', async () => {
    const screen = await openOnIphone('/inbox');
    const button = screen.getByRole('button', { name: 'Nouveau mail' });
    await expect.element(button).toBeVisible();

    expect(button.element().getBoundingClientRect().bottom).toBe(844 - SCREEN_BOTTOM);
  });

  test('keeps the way back of a mail clear of the blur below the status bar, its reply above the home bar', async () => {
    const screen = await openOnIphone('/inbox/thread-1');
    await expect.element(screen.getByText('Corps de thread-1')).toBeVisible();

    expect(topOf(screen, 'button', 'Retour')).toBeGreaterThanOrEqual(SCREEN_TOP);
    const send = screen.getByRole('button', { name: 'Envoyer' }).element();
    expect(send.getBoundingClientRect().bottom).toBeLessThanOrEqual(844 - SCREEN_BOTTOM);
  });

  test('keeps the menu clear of the blur below the status bar and the home bar', async () => {
    const screen = await openOnIphone('/inbox');
    await screen.getByRole('button', { name: 'Ouvrir le menu' }).click();
    const settings = screen.getByRole('link', { name: 'Réglages' });
    await expect.element(settings).toBeVisible();

    const brand = screen.getByText('MailBox', { exact: true }).element();
    expect(brand.getBoundingClientRect().top).toBeGreaterThanOrEqual(SCREEN_TOP);
    expect(settings.element().getBoundingClientRect().bottom).toBeLessThanOrEqual(
      844 - SCREEN_BOTTOM,
    );
  });
});

describe('pages of an app installed on an iPhone', () => {
  test('keeps the title of the settings clear of the blur below the status bar', async () => {
    const screen = await openOnIphone('/settings');
    await expect.element(screen.getByRole('heading', { name: 'Réglages' })).toBeVisible();

    expect(topOf(screen, 'heading', 'Réglages')).toBeGreaterThanOrEqual(SCREEN_TOP);
  });

  test('keeps the new mail clear of the blur, its formatting above the home bar', async () => {
    const screen = await openOnIphone('/inbox/new');
    const bar = screen.getByRole('toolbar', { name: 'Mise en forme' });
    await expect.element(bar).toBeVisible();

    expect(topOf(screen, 'button', 'Fermer')).toBeGreaterThanOrEqual(SCREEN_TOP);
    expect(bar.element().getBoundingClientRect().bottom).toBeLessThanOrEqual(844 - SCREEN_BOTTOM);
  });

  test('keeps the logo of the sign-in clear of the blur below the status bar', async () => {
    installOnIphone();
    fakeApi({ authStatus: () => ({ state: 'signedOut' }) });
    await page.viewport(390, 844);
    const { screen } = await renderApp('/login');
    const brand = screen.getByText('MailBox', { exact: true });
    await expect.element(brand).toBeVisible();

    expect(brand.element().getBoundingClientRect().top).toBeGreaterThanOrEqual(SCREEN_TOP);
  });
});

describe('app installed on an iPhone turned sideways', () => {
  test('keeps the list and the mail clear of the camera, on either side', async () => {
    document.documentElement.style.setProperty('--screen-left', `${SCREEN_SIDE}px`);
    document.documentElement.style.setProperty('--screen-right', `${SCREEN_SIDE}px`);
    fakeThreads(3);
    await page.viewport(844, 390);
    const { screen } = await renderApp('/inbox/thread-1');
    await expect.element(screen.getByText('Corps de thread-1')).toBeVisible();

    const list = screen.getByRole('region', { name: 'Liste des mails' }).element();
    expect(list.getBoundingClientRect().left).toBe(SCREEN_SIDE);
    const mail = screen.getByRole('main').element();
    expect(mail.getBoundingClientRect().right).toBe(844 - SCREEN_SIDE);
  });

  test('keeps the menu clear of the camera on its side, at its usual width', async () => {
    document.documentElement.style.setProperty('--screen-left', `${SCREEN_SIDE}px`);
    fakeThreads(3);
    await page.viewport(844, 390);
    const { screen } = await renderApp('/inbox');
    await screen.getByRole('button', { name: 'Ouvrir le menu' }).click();
    const menu = screen.getByRole('navigation', { name: 'Navigation' });
    await expect.element(menu).toBeVisible();
    await Promise.all(document.getAnimations().map((animation) => animation.finished));

    const { left, width } = menu.element().getBoundingClientRect();
    expect(left).toBe(SCREEN_SIDE);
    expect(width).toBe(340);
  });
});

describe('app installed on an iPad', () => {
  test('keeps the sidebar clear of the status bar and the home bar once, as the list', async () => {
    document.documentElement.style.setProperty('--screen-top', `${IPAD_TOP}px`);
    document.documentElement.style.setProperty('--screen-bottom', `${IPAD_BOTTOM}px`);
    fakeThreads(3);
    await page.viewport(820, 1180);
    const { screen } = await renderApp('/inbox');
    const settings = screen.getByRole('link', { name: 'Réglages' });
    await expect.element(settings).toBeVisible();

    const brand = screen.getByText('MailBox', { exact: true }).element();
    expect(brand.getBoundingClientRect().top).toBeGreaterThanOrEqual(IPAD_TOP);
    expect(brand.getBoundingClientRect().top).toBeLessThan(2 * IPAD_TOP);
    expect(topOf(screen, 'heading', 'Réception')).toBeLessThan(2 * IPAD_TOP);
    const settingsBottom = settings.element().getBoundingClientRect().bottom;
    expect(settingsBottom).toBeLessThanOrEqual(1180 - IPAD_BOTTOM);
    expect(settingsBottom).toBeGreaterThan(1180 - 2 * IPAD_BOTTOM);
  });
});

describe('app in a browser tab', () => {
  test('starts the list at its usual place, nothing to keep clear of', async () => {
    fakeThreads(3);
    await page.viewport(390, 844);
    const { screen } = await renderApp('/inbox');
    await expect.element(screen.getByRole('button', { name: 'Ouvrir le menu' })).toBeVisible();

    expect(topOf(screen, 'button', 'Ouvrir le menu')).toBeLessThan(40);
  });
});
