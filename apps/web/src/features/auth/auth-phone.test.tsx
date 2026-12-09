import { afterEach, describe, expect, test, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { apiError, fakeApi, testEnrollment } from '../../testing/fake-api.ts';
import { type AppScreen, renderApp } from '../../testing/render-app.tsx';
import { emulateTouchScreen, smallTouchTargets } from '../../testing/touch-screen.ts';

const PASSWORD = 'plume orage vitrail 42 sous la lune';
const RECOVERY_CODES = Array.from(
  { length: 10 },
  (_, index) => `K7QD-M2XA-PT4${'ABCDEFGHJK'[index]}`,
);

afterEach(async () => {
  vi.unstubAllGlobals();
  await emulateTouchScreen(false);
  await page.viewport(1440, 900);
});

/** Each screen of the setup in turn, as `check` sees it once shown. */
async function walkThroughSetup(check: (step: string) => Promise<void>) {
  fakeApi({
    authStatus: () => ({ state: 'setupRequired' }),
    setupEnrollment: () => testEnrollment,
    setup: () => ({ recoveryCodes: RECOVERY_CODES }),
  });
  const { screen } = await renderApp('/setup');
  await expect.element(screen.getByLabelText('Code d’installation')).toBeVisible();
  await check('the setup code');
  await userEvent.fill(screen.getByLabelText('Code d’installation'), 'k7qd-m2xa-pt4r');
  await userEvent.click(screen.getByRole('button', { name: 'Continuer' }));
  await userEvent.fill(screen.getByLabelText('Nom d’utilisateur'), 'alex');
  await userEvent.fill(screen.getByLabelText('Mot de passe', { exact: true }), PASSWORD);
  await userEvent.fill(screen.getByLabelText('Confirme le mot de passe'), PASSWORD);
  await check('the account');
  await userEvent.click(screen.getByRole('button', { name: 'Continuer' }));
  await expect.element(screen.getByRole('img', { name: /QR code/ })).toBeVisible();
  await check('the authenticator app');
  await userEvent.fill(screen.getByLabelText(/Code à 6 chiffres/), '123456');
  await userEvent.click(screen.getByRole('button', { name: 'Créer le compte' }));
  await expect.element(screen.getByRole('list', { name: 'Tes codes de secours' })).toBeVisible();
  await check('the recovery codes');
}

/** Each screen of signing in in turn, up to the second factor, as `check` sees it once shown. */
async function walkThroughSignIn(check: (step: string) => Promise<void>) {
  fakeApi({
    authStatus: () => ({ state: 'signedOut' }),
    login: apiError(401, 'SECOND_FACTOR_REQUIRED'),
  });
  const { screen } = await renderApp('/login');
  await expect.element(screen.getByLabelText('Nom d’utilisateur')).toBeVisible();
  await check('the password');
  await userEvent.click(screen.getByText('Accès perdu ?'));
  await check('the lost access');
  await userEvent.fill(screen.getByLabelText('Nom d’utilisateur'), 'alex');
  await userEvent.fill(screen.getByLabelText('Mot de passe', { exact: true }), PASSWORD);
  await userEvent.click(screen.getByRole('button', { name: 'Continuer' }));
  await expect.element(screen.getByLabelText(/Code à 6 chiffres/)).toBeVisible();
  await check('the second factor');
}

/** The page that asks for a new authenticator app, once signed in with a recovery code. */
async function openNewAuthenticator(): Promise<AppScreen> {
  fakeApi({
    authStatus: () => ({ state: 'authenticatorReplacementRequired', recoveryCodesLeft: 4 }),
    authenticatorSecret: () => testEnrollment,
  });
  const { screen } = await renderApp('/inbox');
  await expect.element(screen.getByRole('img', { name: /QR code/ })).toBeVisible();
  return screen;
}

function scrollsSideways(): boolean {
  return document.documentElement.scrollWidth > document.documentElement.clientWidth;
}

describe('sign-in and setup at 360 px', () => {
  test('never scroll sideways through the setup', async () => {
    await page.viewport(360, 740);
    const sideways: string[] = [];

    await walkThroughSetup(async (step) => {
      if (scrollsSideways()) {
        sideways.push(step);
      }
    });

    expect(sideways).toEqual([]);
  });

  test('never scroll sideways through signing in', async () => {
    await page.viewport(360, 740);
    const sideways: string[] = [];

    await walkThroughSignIn(async (step) => {
      if (scrollsSideways()) {
        sideways.push(step);
      }
    });

    expect(sideways).toEqual([]);
  });

  test('never scroll sideways on a new authenticator app', async () => {
    await page.viewport(360, 740);
    await openNewAuthenticator();

    expect(scrollsSideways()).toBe(false);
  });

  test('keep each recovery code on one line', async () => {
    await page.viewport(360, 740);
    const lines: number[] = [];

    await walkThroughSetup(async (step) => {
      if (step !== 'the recovery codes') {
        return;
      }
      for (const code of document.querySelectorAll('[aria-label="Tes codes de secours"] li')) {
        const range = document.createRange();
        range.selectNodeContents(code);
        lines.push(range.getClientRects().length);
      }
    });

    expect(lines).toEqual(RECOVERY_CODES.map(() => 1));
  });
});

describe('the authenticator app, from a phone', () => {
  test('opens straight from a link with a finger, since a phone cannot scan its own screen', async () => {
    await emulateTouchScreen(true);
    await page.viewport(390, 844);
    const screen = await openNewAuthenticator();

    await expect
      .element(screen.getByRole('link', { name: 'Ajouter à l’application' }))
      .toHaveAttribute('href', testEnrollment.otpauthUri);
  });

  test('is only scanned or typed in with a mouse', async () => {
    await page.viewport(390, 844);
    const screen = await openNewAuthenticator();

    expect(screen.getByRole('link', { name: 'Ajouter à l’application' }).query()).toBeNull();
  });
});

describe('touch targets of sign-in and setup on a phone', () => {
  test('are 44 px or more through the setup', async () => {
    await emulateTouchScreen(true);
    await page.viewport(390, 844);
    const small: string[] = [];

    await walkThroughSetup(async (step) => {
      small.push(...(await smallTouchTargets()).map((target) => `${step}: ${target}`));
    });

    expect(small).toEqual([]);
  });

  test('are 44 px or more through signing in', async () => {
    await emulateTouchScreen(true);
    await page.viewport(390, 844);
    const small: string[] = [];

    await walkThroughSignIn(async (step) => {
      small.push(...(await smallTouchTargets()).map((target) => `${step}: ${target}`));
    });

    expect(small).toEqual([]);
  });

  test('are 44 px or more on a new authenticator app', async () => {
    await emulateTouchScreen(true);
    await page.viewport(390, 844);
    await openNewAuthenticator();

    expect(await smallTouchTargets()).toEqual([]);
  });
});
